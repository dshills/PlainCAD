// @vitest-environment node
import { bindCommand, type JsonValue } from "../commands/registry";
import { AI_LIMITS } from "../ai/plan";
import { expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { importProjectText } from "../persistence/projectCodec";
import { createEmptyDocument } from "../cad/document/CadDocument";
import { generateCommandAgentProposal, validateCommandAgentRequest } from "../../server/commandAgentProvider";
import { sharedCommandWarnings, validateCommandAgentContext, validateCommandAgentProposal } from "../ai/commandAgentPlan";
import { prepareCommandAgentRequest, captureCommandAgentContext } from "../ai/commandAgentClient";
const document = createEmptyDocument("Agent project");
const context = { session: 1, document, activeComponentId: document.rootComponentId, selection: [], native: false, bodies: [], diagnostics: [] };
const proposal = { kind: "plan", label: "Rectangle part", summary: "Create an explicitly sized part.", warnings: [], steps: [
  { command: "cad.sketch.create", arguments: { name: "Outline", plane: "XY", as: "outline" } },
  { command: "cad.sketch.rectangle", arguments: { sketchId: "$outline", width: "40mm", height: "30mm" } },
  { command: "cad.feature.extrude", arguments: { sketchId: "$outline", distance: "5mm", operation: "newBody" } },
] };
function reply(provider: "anthropic" | "openai" | "google", value: unknown) {
  const text = JSON.stringify(value);
  return provider === "anthropic" ? { stop_reason: "end_turn", content: [{ type: "text", text }] } : provider === "openai" ? { status: "completed", output: [{ content: [{ type: "output_text", text }] }] } : { candidates: [{ finishReason: "STOP", content: { parts: [{ text }] } }] };
}
it.each(["anthropic", "openai", "google"] as const)("uses protected %s structured command planning with the same safe schemas", async provider => {
  const input = validateCommandAgentRequest({ provider, model: "test-model", prompt: "Create a 40 by 30 by 5 mm XY rectangle part", history: [], commandContext: context });
  const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify(reply(provider, { ...proposal, steps: proposal.steps.map(step => JSON.stringify(step)) }))));
  const env = { ANTHROPIC_API_KEY: "test-a", OPENAI_API_KEY: "test-o", GOOGLE_API_KEY: "test-g" };
  expect(await generateCommandAgentProposal(input, env, new AbortController().signal, fetcher)).toEqual(proposal);
  const payload = JSON.stringify(JSON.parse(fetcher.mock.calls[0][1].body));
  expect(payload).toContain("cad.feature.extrude"); expect(payload).toContain(document.id);
  expect(payload).not.toMatch(/test-a|test-o|test-g/); expect(fetcher.mock.calls[0][1].redirect).toBe("error");
});
it("preserves explicit clarification and rejects unsafe, oversized or executable proposals", () => {
  expect(validateCommandAgentProposal({ kind: "clarification", label: "Choose dimensions", summary: "What width and height?", warnings: [], steps: [] }).steps).toEqual([]);
  for (const command of ["document.import", "file.exportSTL", "history.undo", "ui.fake", "live.connect"])
    expect(() => validateCommandAgentProposal({ ...proposal, steps: [{ command, arguments: {} }] })).toThrow(/safe modeling/);
  expect(() => validateCommandAgentProposal({ ...proposal, steps: [{ command: "cad.feature.extrude", arguments: { sketchId: "$outline", distance: "5mm", script: "run()" } }] })).toThrow(/unsupported/);
  expect(() => validateCommandAgentProposal({ ...proposal, steps: Array(13).fill(proposal.steps[0]) })).toThrow(/limits/);
  expect(() => validateCommandAgentProposal({ ...proposal, kind: "clarification" })).toThrow(/no edits/);
  expect(() => validateCommandAgentContext({ ...context, meshes: [] })).toThrow(/unknown/);
  expect(() => validateCommandAgentContext({ ...context, document: { ...document, metadata: { notes: "x".repeat(22000) } } })).toThrow(/20 kB context budget/);
  expect(() => validateCommandAgentProposal(undefined)).toThrow(/no command proposal/);
  expect(() => validateCommandAgentRequest({ provider: "anthropic", model: "test", prompt: "Create", history: [], commandContext: context, credentials: "forbidden" })).toThrow(/unsupported/);
});
it("rejects ambiguous termination forms before a provider proposal can reach modeling", () => {
  const extrude = (args: Record<string, unknown>) => ({ command: "cad.feature.extrude", arguments: { sketchId: "outline", ...args } });
  const pocket = (args: Record<string, unknown>) => ({ command: "cad.feature.pocket", arguments: { sketchId: "outline", targetBodyId: "body:plate", ...args } });
  for (const step of [extrude({}), extrude({ distance: "2mm", termination: { type: "throughAll" } }),
    extrude({ termination: { type: "toFace", featureId: "plate" } }), extrude({ termination: { type: "throughAll", featureId: "plate" } }),
    pocket({}), pocket({ distance: "2mm", throughAll: true })])
    expect(() => validateCommandAgentProposal({ ...proposal, steps: [step] })).toThrow(/exclusively|To Face/);
  const steps = [extrude({ termination: { type: "toFace", featureId: "plate", stableFaceId: "extrude:plate:endCap" } }), pocket({ throughAll: true })];
  expect(validateCommandAgentProposal({ ...proposal, steps }).steps).toEqual(steps);
});
it("bounds conversation payloads without truncating a current project or half a turn", () => {
  const messages = Array.from({ length: 6 }, (_, index) => ({ role: (index % 2 ? "assistant" : "user") as "assistant" | "user", content: `Turn ${index} ` + "x".repeat(8000) }));
  const request = prepareCommandAgentRequest("openai", "test", "Create a part", messages, context);
  expect(request.history).toEqual(messages.slice(-2));
  expect(request.history.length).toBeGreaterThan(0);
  expect(request.history.length).toBeLessThan(messages.length);
  expect(request.history.length % 2).toBe(0); expect(new TextEncoder().encode(JSON.stringify(request)).byteLength).toBeLessThanOrEqual(AI_LIMITS.requestBytes);
  expect(request.commandContext.document).toEqual(document);
});
it("keeps embedded STEP sources out of client and gateway provider context", () => {
  const imported = importProjectText(readFileSync("src/persistence/fixtures/schema-v21.pcaddoc", "utf8"));
  const commandContext = { ...context, document: imported, activeComponentId: imported.rootComponentId };
  expect(() => prepareCommandAgentRequest("anthropic", "test", "Create", [], commandContext)).toThrow(/cannot share projects with embedded STEP/);
  expect(() => validateCommandAgentRequest({ provider: "anthropic", model: "test", prompt: "Create", history: [], commandContext })).toThrow(/cannot share projects with embedded STEP/);
});
it("does not forward provider error bodies or accept malformed returned commands", async () => {
  const input = validateCommandAgentRequest({ provider: "anthropic", model: "test", prompt: "Create a part", history: [], commandContext: context });
  const fetcher = vi.fn().mockResolvedValue(new Response("sensitive-provider-payload", { status: 401 }));
  const failure = await generateCommandAgentProposal(input, { ANTHROPIC_API_KEY: "test-secret" }, new AbortController().signal, fetcher).catch(error => error as Error);
  expect(failure).toBeInstanceOf(Error);
  if (!(failure instanceof Error)) throw new Error("Expected a provider diagnostic.");
  expect(failure.message).toMatch(/HTTP 401/); expect(failure.message).not.toContain("sensitive-provider-payload"); expect(failure.message).not.toContain("test-secret");
  fetcher.mockResolvedValue(new Response(JSON.stringify(reply("anthropic", { ...proposal, steps: ['{"command":"document.import","arguments":{}}'] }))));
  await expect(generateCommandAgentProposal(input, { ANTHROPIC_API_KEY: "test-secret" }, new AbortController().signal, fetcher)).rejects.toThrow(/invalid or unsupported/);
});

it("diagnoses malformed registry snapshots instead of throwing opaque property errors", async () => {
  let snapshot: unknown;
  const remove = bindCommand({ id: "runtime.snapshot", label: "Snapshot", kind: "system", input: {} }, { id: "domain", label: () => "Snapshot", available: () => undefined, invoke: () => snapshot as JsonValue });
  try {
    for (const value of [null, { session: 1, document, activeComponentId: document.rootComponentId },
      { session: 1, document, activeComponentId: document.rootComponentId, selection: { selectedIds: [] }, rebuild: { native: true, errors: [], bodies: [{ id: "body", assertions: null }] } }]) {
      snapshot = value;
      await expect(captureCommandAgentContext()).rejects.toThrow(/incomplete project snapshot/);
    }
    snapshot = { session: 1, document, activeComponentId: document.rootComponentId, selection: { selectedIds: [] }, rebuild: { native: false, errors: [], bodies: [] } };
    expect((await captureCommandAgentContext()).document.id).toBe(document.id);
  } finally { remove(); }
});

it("sends only selected model context, including dependencies and outside-use counts, from a large project", async () => {
  const large = importProjectText(readFileSync("docs/examples/34-cooling-manifold.pcaddoc", "utf8"));
  const feature = large.features.find(feature => feature.name === "Heat transfer fin 1")!;
  const focusedId = feature.componentId!;
  const second = large.features.find(feature => feature.name === "Heat transfer fin 2")!;
  const body = (id: string) => ({ id: `body:${id}`, assertions: { valid: true, volume: 300, solidCount: 1, surfaceArea: 40 }, bounds: { min: [0, 0, 0], max: [10, 10, 3] } });
  let selectedIds: JsonValue[] = [feature, second].map(selected => ({ kind: "body", id: `body:${selected.id}`, documentId: large.id }));
  const remove = bindCommand({ id: "runtime.snapshot", label: "Snapshot", kind: "system", input: {} }, {
    id: "domain", label: () => "Snapshot", available: () => undefined,
    invoke: () => ({ session: 12, document: { ...large, metadata: { notes: "PRIVATE" } }, activeComponentId: focusedId,
      selection: { selectedIds }, rebuild: { native: true, errors: [], bodies: large.features.map(feature => body(feature.id)) } }),
  });
  try {
    const focused = await captureCommandAgentContext("focused");
    expect(focused.focus).toMatchObject({ componentIds: [focusedId, second.componentId], sharedParameterUses: [
      { parameterId: large.parameters.fin_height.id, outsideScope: 38 },
    ] });
    expect(Object.keys(focused.document.parameters)).toContain("fin_height");
    expect(focused.document.features.map(item => item.id)).toEqual([feature.id, second.id]);
    expect(focused.bodies.map(item => item.id)).toEqual([`body:${feature.id}`, `body:${second.id}`]);
    expect(focused.bodies[0].bounds).toEqual(body(feature.id).bounds);
    const request = prepareCommandAgentRequest("anthropic", "test-model", "Make the selected fins 24 mm tall", [], focused);
    const checked = validateCommandAgentRequest(request);
    expect(checked.commandContext).toEqual(focused);
    expect(JSON.stringify(checked)).not.toMatch(/PRIVATE|Cold plate foundation|Heat transfer fin 12/);
    expect(sharedCommandWarnings(checked.commandContext, validateCommandAgentProposal({ ...proposal, steps: [{
      command: "cad.parameter.update", arguments: { parameterId: large.parameters.fin_height.id, expression: "24mm" },
    }] }))).toEqual(["Changing fin_height can affect 38 sketches or features outside the shared context."]);
    expect(sharedCommandWarnings(checked.commandContext, validateCommandAgentProposal({ ...proposal, steps: [{
      command: "cad.feature.update", arguments: { featureId: feature.id, distance: "24mm" },
    }] }))).toEqual([]);
    expect(() => validateCommandAgentRequest({ ...request, commandContext: { ...focused, bodies: [...focused.bodies, {
      ...focused.bodies[0], id: `body:${large.features[0].id}`,
    }] } })).toThrow(/outside the focus/);
    await expect(captureCommandAgentContext("project")).rejects.toThrow(/body context exceeds|20 kB/);
    selectedIds = [];
    const active = await captureCommandAgentContext("focused");
    expect(active.document.features.map(item => item.id)).toEqual([feature.id]);
    expect(active.focus?.componentIds).toEqual([focusedId]);
  } finally { remove(); }
});
