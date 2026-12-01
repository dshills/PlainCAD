import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { stlSignedVolume } from "./aiAcceptanceHelpers";
import { stepCommand } from "./stepImportAcceptance";
import { createEmptyDocument } from "../src/cad/document/CadDocument";
import type { CadDocument } from "../src/cad/document/schema";
import type { JsonValue } from "../src/commands/registry";

interface Body {
  id: string;
  assertions: { valid: boolean; solidCount: number; volume: number };
  bounds: { min: number[]; max: number[] };
}
interface Snapshot { document: CadDocument; session: number; history: { undo: number }; rebuild: { native: boolean; bodies: Body[] } }

async function command<T>(page: Page, name: string, args: JsonValue = {}) {
  const result = await stepCommand(page, { command: name, arguments: args });
  if (!result.ok) throw new Error(result.error.message);
  return result.value as T;
}
const native = (page: Page) => command<Snapshot>(page, "runtime.awaitNative");
async function box(page: Page) {
  await page.goto("/");
  await page.waitForFunction(() => Boolean(window.plaincadCommands));
  const empty = createEmptyDocument("Stock for planar splitting");
  await command(page, "document.import", { text: JSON.stringify(empty) });
  const sketch = await command<{ id: string }>(page, "cad.sketch.create", { name: "Stock section", plane: "XY" });
  await command(page, "cad.sketch.rectangle", { sketchId: sketch.id, width: "20mm", height: "10mm",
    origin: { x: "-10mm", y: "-5mm" } });
  const feature = await command<{ id: string; bodyId: string }>(page, "cad.feature.extrude",
    { name: "Stock", sketchId: sketch.id, distance: "8mm" });
  await native(page);
  return { target: feature.bodyId, componentId: empty.rootComponentId };
}

function assertBody(state: Snapshot, id: string, volume: number, minZ: number, maxZ: number) {
  expect(state.rebuild.native).toBe(true);
  const body = state.rebuild.bodies.find(item => item.id === id);
  expect(body?.assertions).toMatchObject({ valid: true, solidCount: 1 });
  expect(body!.assertions.volume).toBeCloseTo(volume, 7);
  expect(body!.bounds.min[2]).toBeCloseTo(minZ, 7);
  expect(body!.bounds.max[2]).toBeCloseTo(maxZ, 7);
}

async function clickWorld(page: Page, point: [number, number, number]) {
  const pixel = await page.evaluate(async point => {
    const diagnostics = "/src/viewer/viewerDiagnostics.ts";
    return (await import(diagnostics)).projectViewerPoint(point);
  }, point);
  const canvas = await page.locator("canvas.viewer-canvas").boundingBox();
  if (!pixel || !canvas) throw new Error("No projection for split viewport pick.");
  await page.mouse.click(canvas.x + pixel.x, canvas.y + pixel.y);
}

test("picks body and plane in the viewport, previews both native halves and keeps only the chosen side or both", async ({ page }, info) => {
  const { target, componentId } = await box(page);
  await command(page, "cad.component.place", { componentId, translation: [40, 30, 10], rotation: [0, 0, Math.PI / 2] });
  const offset = await command<{ id: string }>(page, "cad.parameter.add", { name: "cutHeight", expression: "3mm" });
  const original = await native(page);
  assertBody(original, target, 1600, 10, 18);
  await command(page, "view.top");
  await page.getByRole("button", { name: "Fit model in viewport" }).click();
  await page.getByRole("button", { name: "Split Body", exact: true }).click();
  const panel = page.getByRole("region", { name: "Split Body", exact: true });
  await clickWorld(page, [40, 30, 18]);
  await expect(panel.getByLabel("Split target")).toHaveValue(target);
  await clickWorld(page, [41, 35, 10]);
  await expect(panel.getByLabel("Split plane")).toHaveValue("XY");
  await panel.getByRole("button", { name: "Preview both halves" }).click();
  await expect(panel.getByRole("alert")).toContainText(/positive volume|move the plane|split/i);
  expect((await command<Snapshot>(page, "runtime.snapshot")).history.undo).toEqual(original.history.undo);
  await panel.getByLabel("Origin plane offset").fill("cutHeight");
  await panel.getByRole("button", { name: "Preview both halves" }).click();
  const plan = page.getByRole("region", { name: "Command plan preview" });
  await expect(plan).toContainText("Negative side · 1 solid · 600.00 mm³");
  await expect(plan).toContainText("Positive side · 1 solid · 1000.00 mm³");
  await plan.getByLabel("Keep split sides").selectOption("positive");
  await expect(plan).not.toContainText("Negative side");
  await expect(plan).toContainText("Positive side · 1 solid · 1000.00 mm³");
  await plan.getByLabel("Keep split sides").selectOption("both");
  await expect(plan).toContainText("Negative side · 1 solid · 600.00 mm³");
  await plan.getByRole("button", { name: "Apply command plan" }).click();
  const accepted = await native(page);
  const feature = accepted.document.features.at(-1)!;
  const second = `body:${feature.id}`;
  expect(accepted.history.undo).toBe(original.history.undo + 1);
  expect(feature).toMatchObject({ type: "split", keep: "both", targetBodyId: target });
  assertBody(accepted, target, 600, 10, 13);
  assertBody(accepted, second, 1000, 13, 18);
  await command(page, "history.undo");
  expect((await native(page)).document).toEqual(original.document);
  await command(page, "history.redo");
  await native(page);
  await command(page, "cad.parameter.update", { parameterId: offset.id, expression: "4mm" });
  const updated = await native(page);
  assertBody(updated, target, 800, 10, 14);
  assertBody(updated, second, 800, 14, 18);
  const serialized = await command<{ text: string }>(page, "document.serialize");
  await command(page, "file.openProject", { file: { name: "split.pcaddoc", text: serialized.text } });
  const reopened = await native(page);
  expect(reopened.session).toBeGreaterThan(updated.session);
  assertBody(reopened, target, 800, 10, 14);
  assertBody(reopened, second, 800, 14, 18);
  for (const [file, excluded] of [["negative.stl", "Split Body"], ["positive.stl", "Stock"]]) {
    await command(page, "file.exportStl");
    const dialog = page.getByRole("dialog", { name: "STL export options" });
    await dialog.getByRole("checkbox", { name: `Export body ${excluded}`, exact: true }).uncheck();
    const download = page.waitForEvent("download");
    await dialog.getByRole("button", { name: "Generate STL", exact: true }).click();
    const path = info.outputPath(file);
    await (await download).saveAs(path);
    expect(stlSignedVolume(await readFile(path))).toBeCloseTo(800, 5);
  }
  const tool = await command<{ id: string }>(page, "cad.sketch.create", { name: "Cut on positive half", plane: "XY" });
  await command(page, "cad.sketch.rectangle", { sketchId: tool.id, width: "4mm", height: "2mm",
    origin: { x: "-2mm", y: "-1mm" } });
  await command(page, "cad.feature.extrude", { sketchId: tool.id, operation: "cut", distance: "8mm", targetBodyIds: [second] });
  const machined = await native(page);
  assertBody(machined, target, 800, 10, 14);
  assertBody(machined, second, 768, 14, 18);
});

test("keeps one side of an upstream sketch plane through the plan registry and retains the original body ID", async ({ page }) => {
  const { target } = await box(page);
  const plane = await command<{ id: string }>(page, "cad.sketch.create", { name: "Panel split plane", plane: "XY", offset: "5mm" });
  const before = await native(page);
  const input = { targetBodyId: target, plane: { type: "sketch", sketchId: plane.id }, keep: "negative" };
  expect(await stepCommand(page, { command: "cad.feature.split", arguments: input }))
    .toMatchObject({ ok: false, error: { message: expect.stringContaining("plan.preview") } });
  const preview = await command<{ planId: string }>(page, "plan.preview", { steps: [{ command: "cad.feature.split", arguments: input }] });
  expect((await command<Snapshot>(page, "runtime.snapshot")).document).toEqual(before.document);
  await command(page, "plan.apply", { planId: preview.planId });
  const accepted = await native(page);
  expect(accepted.rebuild.bodies.map(body => body.id)).toEqual([target]);
  assertBody(accepted, target, 1000, 0, 5);
});
