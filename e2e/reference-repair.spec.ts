import { expect, test, type Page } from "@playwright/test";
import type { CadDocument } from "../src/cad/document/schema";
import type { JsonValue } from "../src/commands/registry";
import type { RebuildResult } from "../src/cad/worker/workerProtocol";
import { expectedGeometrySource } from "./expectedGeometrySource";

function command(page: Page, name: string, arguments_: JsonValue = {}) {
  return page.evaluate(async input => {
    const { name, arguments_ } = JSON.parse(input) as { name: string; arguments_: JsonValue };
    const discovery = await window.plaincadCommands.list();
    if (!discovery.ok) throw new Error(discovery.error.message);
    return window.plaincadCommands.execute({ command: name, session: (discovery.value as { session: number }).session, arguments: arguments_ });
  }, JSON.stringify({ name, arguments_ }));
}

async function run<T = { id: string; bodyId: string }>(page: Page, name: string, args: JsonValue = {}): Promise<T> {
  const result = await command(page, name, args);
  if (!result.ok) throw new Error(result.error.message);
  return result.value as T;
}

async function snapshot(page: Page): Promise<{ document: CadDocument; result: RebuildResult; undo: number }> {
  return page.evaluate(async () => {
    const path = "/src/state/useCadStore.ts";
    const { useCadStore } = await import(path);
    const { history, rebuild } = useCadStore.getState();
    return { document: history.present, result: rebuild.result, undo: history.past.length };
  });
}

async function stock(page: Page, name: string, offset = "0mm", width = "20mm", height = "10mm", depth = "8mm") {
  const sketch = await run(page, "cad.sketch.create", { name: `${name} sketch`, plane: "XY", offset });
  await run(page, "cad.sketch.rectangle", { sketchId: sketch.id, width, height });
  const feature = await run(page, "cad.feature.extrude", { sketchId: sketch.id, name, distance: depth });
  await expect(page.locator(".rebuild-pill")).toHaveText("succeeded");
  return feature;
}

async function nativeBody(page: Page, id: string, volume: number, bottom?: number) {
  await expect(async () => {
    await expect(page.locator(".rebuild-pill")).toHaveText("succeeded", { timeout: 5000 });
    const mesh = (await snapshot(page)).result.meshes.find(item => item.bodyId === id);
    expect(mesh?.geometrySource).toBe(expectedGeometrySource);
    expect(mesh?.geometryAssertions).toMatchObject({ valid: true, solidCount: 1 });
    expect(mesh!.geometryAssertions!.volume).toBeCloseTo(volume, 5);
    if (bottom !== undefined) expect(mesh!.bounds.min[2]).toBeCloseTo(bottom, 6);
  }).toPass({ timeout: 30000 });
}

test("repairs a lost sketch face at its History step and previews all dependent solids", async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => Boolean(window.plaincadCommands));
  const original = await stock(page, "Original stock");
  const spare = await stock(page, "Spare support", "20mm", "20mm", "10mm", "4mm");
  const sketch = await run(page, "cad.sketch.createOnFace", {
    name: "Supported outline", featureId: original.id, stableFaceId: `extrude:${original.id}:endCap`,
  });
  await run(page, "cad.sketch.rectangle", { sketchId: sketch.id, width: "4mm", height: "3mm" });
  const pad = await run(page, "cad.feature.extrude", { name: "Supported pad", sketchId: sketch.id, distance: "2mm" });
  await nativeBody(page, pad.bodyId, 24, 8);
  const later = await run(page, "cad.sketch.createOnConstructionPlane", {
    name: "Later outline", plane: {
      type: "midplane",
      firstFace: { featureId: pad.id, stableFaceId: `extrude:${pad.id}:endCap` },
      secondFace: { featureId: spare.id, stableFaceId: `extrude:${spare.id}:startCap` },
    },
  });
  await run(page, "cad.sketch.rectangle", { sketchId: later.id, width: "2mm", height: "1mm" });
  const laterPad = await run(page, "cad.feature.extrude", { name: "Later pad", sketchId: later.id, distance: "3mm" });
  await nativeBody(page, laterPad.bodyId, 6, 15);
  const after = await stock(page, "Future stock", "40mm");
  await run(page, "cad.feature.update", { featureId: original.id, suppressed: true });
  await expect(page.locator(".rebuild-pill")).toHaveText("failed");
  const failed = await snapshot(page);
  await run(page, "selection.set", { kind: "sketch", id: sketch.id });
  await page.getByRole("button", { name: "Repair sketch reference" }).click();
  const dialog = page.getByRole("dialog", { name: "Repair model reference" });
  await expect(dialog.getByText(/Original reference locations are highlighted/i)).toBeVisible();
  const select = dialog.getByLabel("Support face");
  await expect(select.locator(`option[value="extrude:${after.id}:endCap"]`)).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Apply reference repair" })).toBeDisabled();
  expect(await command(page, "referenceRepair.preview", { ids: [`extrude:${after.id}:endCap`] })).toMatchObject({
    ok: false, error: { message: expect.stringContaining("not verified at this History step") },
  });
  const side = await select.locator("option").evaluateAll((options, prefix) => options
    .map(option => (option as HTMLOptionElement).value).find(id => id.startsWith(prefix)), `extrude:${spare.id}:side:`);
  expect(side).toBeDefined();
  await select.selectOption(side!);
  await dialog.getByRole("button", { name: "Preview repair and downstream geometry" }).click();
  await expect(dialog.getByRole("alert")).toContainText(/parallel/i);
  await expect(dialog.getByRole("button", { name: "Apply reference repair" })).toBeDisabled();
  expect((await snapshot(page)).document).toEqual(failed.document);
  await select.selectOption(`extrude:${spare.id}:endCap`);
  await dialog.getByRole("button", { name: "Preview repair and downstream geometry" }).click();
  await expect(dialog.getByRole("status")).toContainText("Native repair preview ready", { timeout: 30000 });
  expect((await snapshot(page)).document).toEqual(failed.document);
  const preview = await run<{ nativeBodies: { id: string; assertions: { volume: number } }[] }>(page, "referenceRepair.status");
  expect(preview.nativeBodies.find(body => body.id === laterPad.bodyId)?.assertions.volume).toBeCloseTo(6, 5);
  await select.selectOption(`extrude:${spare.id}:startCap`);
  expect(await command(page, "referenceRepair.apply")).toMatchObject({ ok: false });
  expect((await snapshot(page)).document).toEqual(failed.document);
  await select.selectOption(`extrude:${spare.id}:endCap`);
  await dialog.getByRole("button", { name: "Preview repair and downstream geometry" }).click();
  await expect(dialog.getByRole("status")).toContainText("Native repair preview ready", { timeout: 30000 });
  await dialog.getByRole("button", { name: "Apply reference repair" }).click();
  await nativeBody(page, pad.bodyId, 24, 24);
  await nativeBody(page, laterPad.bodyId, 6, 23);
  const repaired = await snapshot(page);
  expect(repaired.undo).toBe(failed.undo + 1);
  expect(repaired.document.sketches[sketch.id].entities).toEqual(failed.document.sketches[sketch.id].entities);
  expect(repaired.document.sketches[sketch.id].timelineStep).toBe(failed.document.sketches[sketch.id].timelineStep);
  expect(repaired.document.sketches[sketch.id].plane).toMatchObject({ type: "face", featureId: spare.id });
  await run(page, "history.undo");
  await expect(page.locator(".rebuild-pill")).toHaveText("failed");
  await run(page, "history.redo");
  await nativeBody(page, laterPad.bodyId, 6, 23);
  const saved = await run<{ text: string }>(page, "document.serialize");
  await run(page, "document.import", { text: saved.text });
  await nativeBody(page, laterPad.bodyId, 6, 23);
});

test("repairs a lost edge treatment with a verified surviving cap and one undo step", async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => Boolean(window.plaincadCommands));
  const original = await stock(page, "Original stock");
  const spare = await stock(page, "New stock", "20mm", "18mm");
  const initialVolume = 18 * 10 * 8;
  const fillet = await run(page, "cad.feature.fillet", {
    name: "Repaired fillet", radius: "1mm", edges: [{ featureId: original.id, role: "endCapPerimeter" }],
  });
  await expect(page.locator(".rebuild-pill")).toHaveText("succeeded");
  const full = await snapshot(page);
  const removed = 1600 - full.result.meshes.find(mesh => mesh.bodyId === original.bodyId)!.geometryAssertions!.volume;
  expect(removed).toBeGreaterThan(0);
  await run(page, "cad.feature.update", { featureId: original.id, suppressed: true });
  await expect(page.locator(".rebuild-pill")).toHaveText("failed");
  const failed = await snapshot(page);
  await run(page, "selection.set", { kind: "feature", id: fillet.id });
  await page.getByRole("button", { name: "Repair edge reference" }).click();
  const dialog = page.getByRole("dialog", { name: "Repair model reference" });
  await expect(dialog.getByText(/Original reference locations are highlighted/i)).toBeVisible();
  const edge = dialog.getByLabel("Treatment edge");
  await edge.selectOption({ label: "New stock — end cap, entire perimeter" });
  await dialog.getByRole("button", { name: "Preview repair and downstream geometry" }).click();
  await expect(dialog.getByRole("status")).toContainText("Native repair preview ready", { timeout: 30000 });
  expect((await snapshot(page)).document).toEqual(failed.document);
  await dialog.getByRole("button", { name: "Apply reference repair" }).click();
  await expect(page.locator(".rebuild-pill")).toHaveText("succeeded");
  const repaired = await snapshot(page), body = repaired.result.meshes.find(mesh => mesh.bodyId === spare.bodyId);
  expect(body?.geometrySource).toBe(expectedGeometrySource);
  expect(body?.geometryAssertions).toMatchObject({ valid: true, solidCount: 1 });
  expect(body!.geometryAssertions!.volume).toBeLessThan(initialVolume);
  expect(body!.geometryAssertions!.volume).toBeGreaterThan(initialVolume - removed);
  expect(repaired.undo).toBe(failed.undo + 1);
  expect(repaired.document.features.find(feature => feature.id === fillet.id)).toMatchObject({
    type: "fillet", radius: { expression: "1mm" }, targetEdgeRefs: [{ featureId: spare.id, role: "endCapPerimeter" }],
  });
});
