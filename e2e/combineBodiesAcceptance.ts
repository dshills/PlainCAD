import { expect, type Page, type TestInfo } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { createEmptyDocument, createExtrudeFeature, upsertFeature, upsertSketch } from "../src/cad/document/CadDocument";
import { withComponentPlacement } from "../src/cad/document/componentPlacement";
import { addComponent } from "../src/cad/document/components";
import type { CadDocument } from "../src/cad/document/schema";
import { addCornerRectangle, createSketchOnPlane } from "../src/cad/sketch/SketchModel";
import { solveSketch } from "../src/cad/sketch/SketchSolver";
import { detectProfiles } from "../src/cad/sketch/profileDetection";
import type { JsonValue } from "../src/commands/registry";
import { stepCommand, stepFixture } from "./stepImportAcceptance";

interface NativeBody {
  id: string;
  assertions: { valid: boolean; solidCount: number; volume: number };
  bounds: { min: number[]; max: number[] };
}
interface Snapshot {
  session: number;
  history: { undo: number };
  document: CadDocument;
  rebuild: { native: boolean; bodies: NativeBody[] };
}
async function command<T>(page: Page, command: string, args: JsonValue = {}) {
  const result = await stepCommand(page, { command, arguments: args });
  if (!result.ok) throw new Error(result.error.message);
  return result.value as T;
}
async function openDocument(page: Page, document: CadDocument) {
  await page.waitForFunction(() => Boolean(window.plaincadCommands));
  await command(page, "document.import", { text: JSON.stringify(document) });
  return command<Snapshot>(page, "runtime.awaitNative");
}
function box(document: CadDocument, name: string, width: number, height: number, depth: number, componentId: string) {
  const sketch = { ...addCornerRectangle(createSketchOnPlane(name, "XY"), `${width}mm`, `${height}mm`), componentId };
  const profile = detectProfiles(solveSketch(sketch, {})).profiles[0];
  const feature = { ...createExtrudeFeature({ name, sketchId: sketch.id, profileId: profile.id, operation: "newBody", direction: "positive",
    distance: { expression: `${depth}mm`, unit: "mm" } }), componentId };
  return { document: upsertFeature(upsertSketch(document, sketch), feature), bodyId: `body:${feature.id}` };
}
function assertBody(state: Snapshot, bodyId: string, volume: number, min: number[], max: number[]) {
  expect(state.rebuild.native).toBe(true);
  const body = state.rebuild.bodies.find(item => item.id === bodyId);
  expect(body?.assertions).toMatchObject({ valid: true, solidCount: 1 });
  expect(body!.assertions.volume).toBeCloseTo(volume, 5);
  body!.bounds.min.forEach((value, i) => expect(value).toBeCloseTo(min[i], 5));
  body!.bounds.max.forEach((value, i) => expect(value).toBeCloseTo(max[i], 5));
}
async function applyCombine(page: Page) {
  await expect(page.getByRole("button", { name: "Apply command plan", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "Apply command plan", exact: true }).click();
  return command<Snapshot>(page, "runtime.awaitNative");
}
async function viewportClick(page: Page, point: [number, number, number]) {
  const projected = await page.evaluate(async (point) => {
    const path = "/src/viewer/viewerDiagnostics.ts";
    return (await import(path)).projectViewerPoint(point);
  }, point);
  const canvas = await page.locator("canvas.viewer-canvas").boundingBox();
  if (!projected || !canvas) throw new Error("No viewport projection for the requested body.");
  await page.mouse.click(canvas.x + projected.x, canvas.y + projected.y);
}

export async function assertCombineCut(page: Page, info: TestInfo, viewport = false) {
  await page.goto("/");
  const base = createEmptyDocument("Placed solids");
  const target = box(withComponentPlacement(base, base.rootComponentId, { translation: [50, 20, 10], rotation: [0, 0, Math.PI / 2] }),
    "Target plate", 30, 20, 8, base.rootComponentId);
  const part = addComponent(target.document, "Cutting solid");
  const tool = box(withComponentPlacement(part.document, part.component.id, { translation: [40, 35, 14], rotation: [0, 0, 0] }),
    "Cutting blank", 10, 10, 9, part.component.id);
  const before = await openDocument(page, tool.document);
  assertBody(before, target.bodyId, 4800, [30, 20, 10], [50, 50, 18]);
  assertBody(before, tool.bodyId, 900, [40, 35, 14], [50, 45, 23]);
  await page.getByRole("button", { name: "Combine solids", exact: true }).click();
  const panel = page.getByRole("region", { name: "Combine solids", exact: true });
  const preview = panel.getByRole("button", { name: "Preview Combine" });
  await expect(preview).toBeDisabled();
  if (viewport) {
    await command(page, "view.top");
    await page.getByRole("button", { name: "Fit model in viewport" }).click();
    await viewportClick(page, [35, 25, 18]);
    await expect(panel.getByLabel("Target body")).toHaveValue(target.bodyId);
    await viewportClick(page, [45, 40, 23]);
  } else {
    await panel.getByLabel("Target body").selectOption(target.bodyId);
    await panel.getByRole("combobox", { name: "Tool body", exact: true }).selectOption(tool.bodyId);
  }
  await expect(panel.getByRole("combobox", { name: "Tool body", exact: true })).toHaveValue(tool.bodyId);
  await expect(panel.getByLabel("Keep tool body")).toBeChecked();
  await preview.click();
  const proposal = page.getByRole("region", { name: "Command plan preview" });
  await expect(proposal).toContainText("4400.00 mm³");
  const staged = await command<Snapshot>(page, "runtime.snapshot");
  expect(staged.document).toEqual(before.document);
  expect(staged.history.undo).toBe(before.history.undo);
  const accepted = await applyCombine(page);
  expect(accepted.history.undo).toBe(before.history.undo + 1);
  expect(accepted.document.features.at(-1)).toMatchObject({ type: "combine", operation: "cut", targetBodyId: target.bodyId, toolBodyId: tool.bodyId, keepTool: true });
  assertBody(accepted, target.bodyId, 4400, [30, 20, 10], [50, 50, 18]);
  assertBody(accepted, tool.bodyId, 900, [40, 35, 14], [50, 45, 23]);

  await command(page, "history.undo");
  const undone = await command<Snapshot>(page, "runtime.awaitNative");
  expect(undone.document).toEqual(before.document);
  assertBody(undone, target.bodyId, 4800, [30, 20, 10], [50, 50, 18]);
  await command(page, "history.redo");
  await command(page, "runtime.awaitNative");
  const download = page.waitForEvent("download");
  await command(page, "file.saveProject");
  const path = info.outputPath("combined.pcaddoc");
  await (await download).saveAs(path);
  const text = await readFile(path, "utf8");
  expect(text).not.toMatch(/kernelHandle|geometryAssertions/);
  await command(page, "file.openProject", { file: { name: "combined.pcaddoc", text } });
  const reopened = await command<Snapshot>(page, "runtime.awaitNative");
  expect(reopened.session).toBeGreaterThan(before.session);
  assertBody(reopened, target.bodyId, 4400, [30, 20, 10], [50, 50, 18]);
  assertBody(reopened, tool.bodyId, 900, [40, 35, 14], [50, 45, 23]);

  // Editing the upstream tool's position rebuilds the saved relationship and invalidates any cached Combine.
  await page.getByRole("button", { name: "Activate component Cutting solid", exact: true }).click();
  await command(page, "component.move");
  const move = page.getByRole("dialog", { name: "Move or rotate component", exact: true });
  await move.getByText("Details · exact placement", { exact: true }).click();
  const x = move.getByLabel("Position X (mm)", { exact: true });
  await x.fill("42");
  await x.press("Enter");
  await expect(move.getByRole("status", { name: "Placement status" })).toContainText("Native placement is valid");
  await move.getByRole("button", { name: "Apply component placement", exact: true }).click();
  assertBody(await command<Snapshot>(page, "runtime.awaitNative"), target.bodyId, 4480, [30, 20, 10], [50, 50, 18]);

  const featureId = accepted.document.features.at(-1)!.id;
  await command(page, "selection.set", { kind: "feature", id: featureId });
  await command(page, "feature.suppress");
  const suppressed = await command<Snapshot>(page, "runtime.awaitNative");
  assertBody(suppressed, target.bodyId, 4800, [30, 20, 10], [50, 50, 18]);
  await command(page, "feature.suppress");
  expect((await command<Snapshot>(page, "runtime.snapshot")).document).toEqual(suppressed.document);
  assertBody(await applyCombine(page), target.bodyId, 4480, [30, 20, 10], [50, 50, 18]);

  if (viewport) {
    // Change joint eligibility within the same worker session, after warming
    // the native cache, while leaving both authored component poses untouched.
    await page.evaluate(async ({ parent, child }) => {
      const storePath = "/src/state/useCadStore.ts";
      const { useCadStore } = await import(storePath) as typeof import("../src/state/useCadStore");
      useCadStore.getState().updateDocument(document => ({
        ...document,
        assemblyJoints: [{
          id: "combine-tool-joint", name: "Tool slide", type: "slider",
          parentComponentId: parent, childComponentId: child,
          sourceFaceId: "tool-face", targetFaceId: "target-face",
          parentRest: document.components[parent].placement!,
          childRest: document.components[child].placement!,
          gap: 0, opposite: false, value: 1, minimum: 0, maximum: 10,
        }],
      }));
    }, { parent: base.rootComponentId, child: part.component.id });
    await expect(page.locator(".rebuild-pill")).toHaveText("failed");
    await expect(page.getByText(/Combine across components requires fixed or directly placed bodies/).first()).toBeVisible();
  }
}

export async function assertCombineJoin(page: Page) {
  await page.goto("/");
  const base = createEmptyDocument("Joining imported solid");
  const plate = box(withComponentPlacement(base, base.rootComponentId, { translation: [34, -17, 9], rotation: [0, 0, 0] }),
    "Join target", 6, 20, 10, base.rootComponentId);
  const imported = addComponent(plate.document, "STEP tool");
  const feature = { id: "combine-step-tool", name: "STEP tool", componentId: imported.component.id, type: "stepImport" as const,
    operation: "newBody" as const, stepSource: (await stepFixture()).buffer.toString("utf8") };
  const toolId = `body:${feature.id}`;
  const model = upsertFeature(imported.document, feature);
  const disconnected = withComponentPlacement(model, imported.component.id, { translation: [-20, 0, 0], rotation: [0, 0, 0] });
  const untouched = await openDocument(page, disconnected);
  const argumentsForJoin = { targetBodyId: plate.bodyId, toolBodyId: toolId, operation: "join", keepTool: false };
  expect(await stepCommand(page, { command: "cad.feature.combine", arguments: argumentsForJoin })).toMatchObject({ ok: false, error: { message: expect.stringContaining("plan.preview") } });
  await page.getByRole("button", { name: "Combine solids", exact: true }).click();
  const panel = page.getByRole("region", { name: "Combine solids", exact: true });
  await panel.getByRole("combobox", { name: "Target body", exact: true }).selectOption(plate.bodyId);
  await panel.getByRole("combobox", { name: "Tool body", exact: true }).selectOption(toolId);
  await panel.getByRole("button", { name: "Preview Combine" }).click();
  await expect(panel.getByRole("alert")).toContainText(/removed no volume|disjoint|overlap/i);
  await expect(page.getByRole("region", { name: "Command plan preview" })).toBeHidden();
  await panel.getByRole("button", { name: "Cancel", exact: true }).click();
  expect(await stepCommand(page, { command: "plan.preview", arguments: { steps: [{ command: "cad.feature.combine", arguments: argumentsForJoin }] } }))
    .toMatchObject({ ok: false, error: { message: expect.stringMatching(/connect|disjoint|overlap/i) } });
  expect((await command<Snapshot>(page, "runtime.snapshot")).document).toEqual(untouched.document);
  await command(page, "plan.cancel");
  const before = await openDocument(page, model);
  assertBody(before, toolId, 2000 - 40 * Math.PI, [26, -17, 9], [36, 3, 19]);
  const plan = await command<{ nativeProof: { bodyId: string; volume: number }[] }>(page, "plan.preview", {
    label: "Join imported tool", steps: [{ command: "cad.feature.combine", arguments: argumentsForJoin }],
  });
  expect(plan.nativeProof).toHaveLength(1);
  expect(plan.nativeProof[0].bodyId).toBe(plate.bodyId);
  expect(plan.nativeProof[0].volume).toBeCloseTo(2800 - 40 * Math.PI, 5);
  const accepted = await applyCombine(page);
  expect(accepted.history.undo).toBe(before.history.undo + 1);
  expect(accepted.rebuild.bodies).toHaveLength(1);
  assertBody(accepted, plate.bodyId, 2800 - 40 * Math.PI, [26, -17, 9], [40, 3, 19]);
  await command(page, "history.undo");
  const undone = await command<Snapshot>(page, "runtime.awaitNative");
  expect(undone.rebuild.bodies).toHaveLength(2);
  assertBody(undone, toolId, 2000 - 40 * Math.PI, [26, -17, 9], [36, 3, 19]);
}
