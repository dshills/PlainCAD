import { requestJson } from "./client";
import { AI_LIMITS, type AiProvider } from "./plan";
import { validateAiHistory, type AiMessage } from "./conversation";
import { validateCommandAgentContext, validateCommandAgentProposal, type CommandAgentContext, type CommandAgentFace, type CommandContextScope } from "./commandAgentPlan";
import { executeCommand } from "../commands/registry";
import type { CadDocument, SelectionRef } from "../cad/document/schema";
import { focusedCommandContext } from "./focusedCommandContext";

export async function captureCommandAgentContext(scope: CommandContextScope = "project") {
  const response = await executeCommand({ command: "runtime.snapshot" });
  if (!response.ok) throw new Error(response.error.message);
  const record = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === "object" && !Array.isArray(value));
  const value = response.value;
  if (!record(value) || !Number.isSafeInteger(value.session) || !record(value.document) || typeof value.activeComponentId !== "string" ||
      !record(value.selection) || !Array.isArray(value.selection.selectedIds) || !record(value.rebuild) || typeof value.rebuild.native !== "boolean" ||
      !Array.isArray(value.rebuild.errors) || value.rebuild.errors.some(error => !record(error) || typeof error.message !== "string") ||
      !Array.isArray(value.rebuild.bodies) || (value.rebuild.native && value.rebuild.bodies.some(body => !record(body) || typeof body.id !== "string" || !record(body.assertions) || typeof body.assertions.volume !== "number" || typeof body.assertions.solidCount !== "number" || typeof body.assertions.valid !== "boolean")))
    throw new Error("The command registry returned an incomplete project snapshot. Refresh the project before asking the agent.");
  const snapshot = value as unknown as {
    session: number;
    document: CadDocument;
    activeComponentId: string;
    selection: { selectedIds: SelectionRef[] };
    rebuild: {
      native: boolean;
      errors: Array<{ sourceId?: string; message: string }>;
      bodies: Array<{ id: string; bounds?: CommandAgentContext["bodies"][number]["bounds"]; assertions: { volume: number; solidCount: number; valid: boolean } }>;
    };
  };
  const faceRecords = value.rebuild.faces;
  const faces = value.rebuild.native && Array.isArray(faceRecords) ? faceRecords.flatMap(face => {
    if (!record(face) || typeof face.id !== "string" || typeof face.featureId !== "string" ||
        typeof face.bodyId !== "string" || typeof face.componentId !== "string" || typeof face.label !== "string") return [];
    const { id, featureId, bodyId, componentId, label } = face;
    return [{ id, featureId, bodyId, componentId, label: label.slice(0, 300) }] satisfies CommandAgentFace[];
  }) : [];
  const { rebuild, session, document, activeComponentId } = snapshot;
  const selection = snapshot.selection.selectedIds;
  const bodies = (rebuild.native ? rebuild.bodies : []).map(({ id, bounds, assertions: { volume, solidCount, valid } }) => ({ id, volume, solidCount, valid, bounds }));
  const base = { session, document, activeComponentId, selection, native: rebuild.native, bodies };
  const diagnostics = rebuild.errors.map(error => ({ sourceId: error.sourceId, message: error.message.slice(0, 500) }));
  if (scope === "focused") {
    if (selection.length > 32) throw new Error("Choose at most 32 items to share focused context.");
    return validateCommandAgentContext(focusedCommandContext({ ...base, faces, diagnostics }));
  }
  return validateCommandAgentContext({ ...base, faces: faces.filter(face => face.componentId === activeComponentId).slice(0, 32),
    diagnostics: diagnostics.map(issue => issue.message).slice(0, 32) });
}
export function prepareCommandAgentRequest(provider: AiProvider, model: string, prompt: string, messages: AiMessage[], commandContext: CommandAgentContext) {
  if (!prompt.trim() || prompt.length > AI_LIMITS.promptCharacters) throw new Error(`Describe the requested edits in 1–${AI_LIMITS.promptCharacters} characters.`);
  let history = validateAiHistory(messages, AI_LIMITS.transcriptMessages).slice(-AI_LIMITS.history);
  const context = validateCommandAgentContext(commandContext);
  const payload = () => ({ provider, model, prompt: prompt.trim(), history, commandContext: context });
  while (history.length > 0 && new TextEncoder().encode(JSON.stringify(payload())).byteLength > AI_LIMITS.requestBytes) history = history.slice(2);
  if (new TextEncoder().encode(JSON.stringify(payload())).byteLength > AI_LIMITS.requestBytes) throw new Error("This conversation exceeds the request budget. Start a new conversation or shorten the request.");
  return payload();
}
export async function requestCommandAgentProposal(provider: AiProvider, model: string, prompt: string, messages: AiMessage[], context: CommandAgentContext, signal: AbortSignal) {
  const body = prepareCommandAgentRequest(provider, model, prompt, messages, context);
  const response = await requestJson("/api/ai/commands", signal, body);
  return validateCommandAgentProposal(response.proposal);
}
