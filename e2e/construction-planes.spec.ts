import { expect, test, type Page } from "@playwright/test";
import type { CadDocument } from "../src/cad/document/schema";
import type { RebuildResult } from "../src/cad/worker/workerProtocol";
import type { CadCommandArguments } from "../src/commands/cadCommandTypes";
import type { JsonValue } from "../src/commands/registry";

function commands(page: Page) {
  const run = async <T,>(command: string, args: JsonValue = {}): Promise<T> => {
    const response = await page.evaluate(async input => {
      const { command, args } = JSON.parse(input) as { command: string; args: JsonValue };
      const found = await window.plaincadCommands.list();
      if (!found.ok) throw new Error(found.error.message);
      return window.plaincadCommands.execute({ command, session: (found.value as { session: number }).session, arguments: args });
    }, JSON.stringify({ command, args }));
    if (!response.ok) throw new Error(response.error.message);
    return response.value as T;
  };
  return {
    run,
    cad: <C extends keyof CadCommandArguments>(command: C, args: CadCommandArguments[C]) =>
      run<{ id: string; bodyId: string; entityIds: string[] }>(command, args as JsonValue),
  };
}
async function snapshot(page: Page): Promise<{ document: CadDocument; result: RebuildResult }> {
  return page.evaluate(async () => {
    const path = "/src/state/useCadStore.ts";
    const { useCadStore } = await import(path);
    const { history, rebuild } = useCadStore.getState();
    return { document: history.present, result: rebuild.result };
  });
}
async function ready(page: Page) {
  await expect(page.locator(".rebuild-pill")).toHaveText("succeeded");
}
function nativeBody(result: RebuildResult, id: string, volume: number) {
  const body = result.meshes.find(mesh => mesh.bodyId === id);
  expect(body?.geometryAssertions).toMatchObject({ valid: true, solidCount: 1 });
  expect(body!.geometryAssertions!.volume).toBeCloseTo(volume, 6);
  return body!;
}

test("an angled sketch follows its native edge and parameter through editing and reopen", async ({ page }) => {
  const { run, cad } = commands(page);
  await page.goto("/");
  await page.waitForFunction(() => Boolean(window.plaincadCommands));
  const angle = await cad("cad.parameter.add", { name: "tilt", expression: "45deg" });
  const source = await cad("cad.sketch.create", { name: "Stock rectangle", plane: "XY" });
  const rectangle = await cad("cad.sketch.rectangle", { sketchId: source.id, width: "20mm", height: "10mm" });
  const stock = await cad("cad.feature.extrude", { name: "Stock", sketchId: source.id, distance: "8mm" });
  await ready(page);

  await page.getByRole("button", { name: "Create Sketch", exact: true }).click();
  const picker = page.getByRole("region", { name: "Create Sketch" });
  await picker.getByRole("button", { name: "Use construction plane", exact: true }).click();
  await picker.getByLabel("Straight cap edge").selectOption({ label: "Stock — end cap, line 1" });
  await picker.getByLabel("Plane angle").fill("tilt");
  await picker.getByRole("button", { name: "Sketch on construction plane" }).click();
  await expect(page.getByRole("region", { name: "Sketch canvas", exact: true })).toBeVisible();
  const sketch = Object.values((await snapshot(page)).document.sketches).find(sketch => sketch.plane.type === "angle")!;
  expect(sketch.plane).toMatchObject({ type: "angle", edge: { featureId: stock.id, sourceEntityId: rectangle.entityIds[0], role: "endCapPerimeter" } });
  await page.getByRole("button", { name: "Finish Sketch", exact: true }).click();
  await cad("cad.sketch.rectangle", { sketchId: sketch.id, origin: { x: "2mm", y: "-10mm" }, width: "4mm", height: "3mm" });
  const raised = await cad("cad.feature.extrude", { sketchId: sketch.id, distance: "2mm" });
  const verify = async (radians: number, height: number) => {
    await ready(page);
    const { result } = await snapshot(page);
    const plane = result.sketchPlanes?.[sketch.id];
    expect(plane?.origin).toEqual({ x: 0, y: 0, z: height });
    expect(plane?.normal.y).toBeCloseTo(-Math.sin(radians), 8);
    expect(plane?.normal.z).toBeCloseTo(Math.cos(radians), 8);
    const body = nativeBody(result, raised.bodyId, 24);
    expect(body.bounds.min[1]).toBeCloseTo(-10 * Math.cos(radians) - 2 * Math.sin(radians), 5);
    expect(body.bounds.max[2]).toBeCloseTo(height - 7 * Math.sin(radians) + 2 * Math.cos(radians), 5);
  };
  await verify(Math.PI / 4, 8);
  await cad("cad.parameter.update", { parameterId: angle.id, expression: "30deg" });
  await cad("cad.feature.update", { featureId: stock.id, distance: "12mm" });
  await verify(Math.PI / 6, 12);
  const notch = await cad("cad.sketch.create", { name: "Later notch", plane: "XY" });
  await cad("cad.sketch.rectangle", { sketchId: notch.id, origin: { x: "10mm", y: "-2mm" }, width: "2mm", height: "5mm" });
  await cad("cad.feature.extrude", { sketchId: notch.id, operation: "cut", targetBodyIds: [stock.bodyId], distance: "14mm" });
  await verify(Math.PI / 6, 12);
  const { result } = await snapshot(page);
  expect(result.availableEdges?.some(edge => edge.featureId === stock.id && edge.role === "endCapPerimeter" &&
    edge.sourceEntityId === rectangle.entityIds[0])).toBe(false);
  expect(result.constructionPlaneProofs?.[sketch.id]?.edge).toMatchObject({ featureId: stock.id, sourceEntityId: rectangle.entityIds[0] });
  await run("selection.set", { kind: "sketch", id: sketch.id });
  const angleInput = page.getByLabel("Plane angle", { exact: true });
  await angleInput.fill("60deg");
  await page.getByRole("button", { name: "Apply construction plane" }).click();
  await verify(Math.PI / 3, 12);
  await run("history.undo");
  await verify(Math.PI / 6, 12);
  await expect(angleInput).toHaveValue("tilt");
  await run("history.redo");
  await verify(Math.PI / 3, 12);
  await expect(angleInput).toHaveValue("60deg");
  const saved = await run<{ text: string }>("document.serialize");
  await run("document.import", { text: saved.text });
  await verify(Math.PI / 3, 12);
});

test("a midplane bisects non-coplanar caps and can be repaired after suppression", async ({ page }) => {
  const { cad, run } = commands(page);
  await page.goto("/");
  await page.waitForFunction(() => Boolean(window.plaincadCommands));
  const source = await cad("cad.sketch.create", { name: "Stock rectangle", plane: "XY" });
  await cad("cad.sketch.rectangle", { sketchId: source.id, width: "20mm", height: "10mm" });
  const stock = await cad("cad.feature.extrude", { name: "Stock", sketchId: source.id, distance: "8mm" });
  await ready(page);
  const spare = await cad("cad.feature.extrude", { name: "Spare", sketchId: source.id, distance: "18mm" });
  await ready(page);
  const faces = (featureId: string) => ({
    type: "midplane" as const,
    firstFace: { featureId, stableFaceId: `extrude:${featureId}:endCap` },
    secondFace: { featureId, stableFaceId: `extrude:${featureId}:startCap` },
  });
  const mid = await cad("cad.sketch.createOnConstructionPlane", { name: "Midplane sketch", plane: faces(stock.id) });
  await cad("cad.sketch.rectangle", { sketchId: mid.id, origin: { x: "25mm", y: "0mm" }, width: "5mm", height: "3mm" });
  const solid = await cad("cad.feature.extrude", { sketchId: mid.id, distance: "2mm" });
  const verify = async (height: number) => {
    await ready(page);
    const body = nativeBody((await snapshot(page)).result, solid.bodyId, 30);
    expect(body.bounds.min[2]).toBeCloseTo(height, 7);
    expect(body.bounds.max[2]).toBeCloseTo(height + 2, 7);
  };
  await verify(4);
  await cad("cad.feature.update", { featureId: stock.id, suppressed: true });
  await expect(page.locator(".rebuild-pill")).toHaveText("failed");
  const failed = await snapshot(page);
  expect(failed.result.errors).toEqual(expect.arrayContaining([expect.objectContaining({ sourceId: mid.id, message: expect.stringMatching(/suppressed/) })]));
  nativeBody(failed.result, spare.bodyId, 3600);
  expect(failed.result.meshes.some(mesh => mesh.bodyId === solid.bodyId)).toBe(false);
  const references = await run<{ faces: { id: string }[] }>("runtime.constructionPlaneReferences", { sketchId: mid.id });
  expect(references.faces.some(face => face.id === faces(spare.id).firstFace.stableFaceId)).toBe(true);
  expect(references.faces.some(face => face.id === faces(stock.id).firstFace.stableFaceId)).toBe(false);
  await run("selection.set", { kind: "sketch", id: mid.id });
  await page.getByLabel("First planar face").selectOption({ label: "Spare — end cap" });
  await page.getByLabel("Second planar face").selectOption({ label: "Spare — start cap" });
  await page.getByRole("button", { name: "Apply construction plane" }).click();
  await verify(9);
  const repaired = await snapshot(page);
  expect(repaired.document.sketches[mid.id].entities).toEqual(failed.document.sketches[mid.id].entities);
});

test("a path-normal plane tracks an authored arc and drives native sweep geometry", async ({ page }) => {
  const { run, cad } = commands(page);
  await page.goto("/");
  await page.waitForFunction(() => Boolean(window.plaincadCommands));
  const radius = await cad("cad.parameter.add", { name: "path_radius", expression: "10mm" });
  const source = await cad("cad.sketch.create", { name: "Bend path", plane: "XY" });
  const arc = await cad("cad.sketch.arc", {
    sketchId: source.id,
    center: { x: "0mm", y: "0mm" },
    start: { x: "path_radius", y: "0mm" },
    end: { x: "0mm", y: "path_radius" },
  });
  const section = await cad("cad.sketch.createOnConstructionPlane", { name: "Normal section", plane: { type: "pathNormal", pathSketchId: source.id, pathEntityId: arc.id } });
  await cad("cad.sketch.circle", { sketchId: section.id, center: { x: "0mm", y: "0mm" }, radius: "2mm" });
  await ready(page);
  const preview = await run<{ planId: string; results: { bodyId: string }[] }>("plan.preview", { steps: [{
    command: "cad.feature.sweep", arguments: { sketchId: section.id, pathSketchId: source.id, pathEntityId: arc.id },
  }] });
  await run("plan.apply", { planId: preview.planId });
  const verify = async (r: number) => {
    await ready(page);
    const { result } = await snapshot(page);
    expect(result.sketchPlanes?.[section.id]).toMatchObject({ origin: { x: r, y: 0, z: 0 }, normal: { x: 0, y: 1, z: 0 } });
    nativeBody(result, preview.results[0].bodyId, 2 * Math.PI ** 2 * r);
  };
  await verify(10);
  await cad("cad.parameter.update", { parameterId: radius.id, expression: "14mm" });
  await verify(14);
});
