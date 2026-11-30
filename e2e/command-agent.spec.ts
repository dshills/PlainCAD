import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { commandAgentAcceptance } from "./commandAgentAcceptance";
import type { JsonValue } from "../src/commands/registry";

test("built-in command agent clarifies, previews and applies from the main task panel with AI Undo and Redo", async ({ page }) => {
  test.setTimeout(180000);
  await commandAgentAcceptance(page);
});

test("focused command agent edits one part of a large gallery assembly without sharing unrelated parts", async ({ page }) => {
  test.setTimeout(180000);
  const feature = "34-cooling-manifold-feature-42", body = `body:${feature}`;
  const neighbor = "body:34-cooling-manifold-feature-57";
  let sent = 0;
  await page.route("**/api/ai/status", route => route.fulfill({ json: { providers: [
    { id: "anthropic", label: "Anthropic", available: true, model: "test-model" },
    { id: "openai", label: "OpenAI", available: false, model: "test-model" },
    { id: "google", label: "Google", available: false, model: "test-model" },
  ] } }));
  await page.route("**/api/ai/commands", route => {
    const request = route.request().postDataJSON();
    expect(request.commandContext.selection).toEqual([expect.objectContaining({ kind: "body", id: body })]);
    expect(request.commandContext.document.features.map((item: { id: string }) => item.id)).toEqual([feature]);
    expect(request.commandContext.bodies).toEqual([expect.objectContaining({ id: body, solidCount: 1, valid: true })]);
    const finHeight = request.commandContext.focus.sharedParameterUses.find((item: { parameterId: string }) => item.parameterId === "34-cooling-manifold-parameter-2");
    expect(finHeight?.outsideScope).toBeGreaterThanOrEqual(11);
    expect(JSON.stringify(request)).not.toMatch(/Cold plate foundation|Heat transfer fin 2/);
    sent++;
    return route.fulfill({ json: { proposal: { kind: "plan", label: "Lower selected fin", summary: "Set just this fin's extrusion height to 24 mm.", warnings: [],
      steps: [{ command: "cad.feature.update", arguments: { featureId: feature, distance: "24mm" } }],
    } } });
  });
  await page.goto("/");
  await page.waitForFunction(() => Boolean(window.plaincadCommands));
  const call = (command: string, args: JsonValue = {}) => page.evaluate(async (request): Promise<unknown> => {
    const { command, args } = JSON.parse(request) as { command: string; args: JsonValue };
    const current = await window.plaincadCommands.execute({ command: "runtime.snapshot" });
    if (!current.ok) throw new Error(current.error.message);
    const { session } = current.value as { session: number };
    const response = await window.plaincadCommands.execute({ command, session, arguments: args });
    if (!response.ok) throw new Error(response.error.message);
    return response.value;
  }, JSON.stringify({ command, args }));
  await call("document.import", { text: await readFile("docs/examples/34-cooling-manifold.pcaddoc", "utf8") });
  const nativeVolumes = async () => {
    const value = await call("runtime.awaitNative") as unknown as {
      rebuild: { bodies: Array<{ id: string; assertions: { volume: number; solidCount: number; valid: boolean } }> };
      history: { undo: number };
    };
    expect(value.rebuild.bodies.length).toBeGreaterThan(32);
    const geometry = new Map(value.rebuild.bodies.map(item => [item.id, item.assertions]));
    for (const item of [body, neighbor]) expect(geometry.get(item)).toMatchObject({ valid: true, solidCount: 1 });
    return { undo: value.history.undo, volume: geometry.get(body)!.volume, neighbor: geometry.get(neighbor)!.volume };
  };
  const before = await nativeVolumes();
  await call("selection.set", { kind: "body", id: body });
  await call("ai.toggle");
  await page.getByRole("button", { name: "Command agent", exact: true }).click();
  const panel = page.getByLabel("AI command agent", { exact: true });
  await expect(panel.getByLabel("Command agent model")).toHaveValue("test-model");
  await expect(panel.getByLabel("Project context")).toHaveValue("focused");
  await panel.getByLabel("Describe command agent changes").fill("Change only the selected fin's height to 24 mm.");
  const generate = panel.getByRole("button", { name: "Generate command preview" });
  await expect(generate).toBeDisabled();
  expect(sent).toBe(0);
  await panel.getByRole("checkbox").check();
  await generate.click();
  const apply = page.getByLabel("Command plan preview", { exact: true }).getByRole("button", { name: "Apply command plan", exact: true });
  await expect(apply).toBeVisible({ timeout: 90000 });
  expect(sent).toBe(1);
  expect(await nativeVolumes()).toEqual(before);
  await apply.click();
  const after = await nativeVolumes();
  expect(after.volume).toBeCloseTo(before.volume * (24 / 30), 6);
  expect(after.neighbor).toBeCloseTo(before.neighbor, 6);
  expect(after.undo).toBe(1);
  await page.getByRole("button", { name: "Undo latest AI change", exact: true }).click();
  expect(await nativeVolumes()).toEqual(before);
});
