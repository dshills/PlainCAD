import { expect, type Page, type TestInfo } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { createEmptyDocument, upsertFeature, upsertParameter } from "../src/cad/document/CadDocument";
import { addComponent } from "../src/cad/document/components";
import { stableBodyIdForFeature } from "../src/cad/document/ids";
import type { CadDocument } from "../src/cad/document/schema";
import type { JsonValue } from "../src/commands/registry";
import { createBoxTemplate } from "../src/templates/templates";
import { importProjectText } from "../src/persistence/projectCodec";
import { expectedVolume, machinedReferenceFixture } from "../src/tests/fixtures/machinedReferences";
import { stableExtrudeEdgeId } from "../src/cad/features/topologyRefs";
import { stlSignedVolume } from "./aiAcceptanceHelpers";
import { stepCommand, stepFixture } from "./stepImportAcceptance";

interface Body {
  id: string;
  assertions: { valid: true; solidCount: number; volume: number };
  bounds: { min: number[]; max: number[] };
}
interface Snapshot {
  document: CadDocument;
  session: number;
  activeComponentId: string;
  history: { undo: number };
  rebuild: { native: boolean; bodies: Body[] };
}
async function command<T>(page: Page, command: string, args: JsonValue = {}) {
  const response = await stepCommand(page, { command, arguments: args });
  if (!response.ok) throw new Error(response.error.message);
  return response.value as T;
}
async function native(page: Page) { return command<Snapshot>(page, "runtime.awaitNative"); }
async function apply(page: Page) {
  const button = page.getByRole("button", { name: "Apply command plan", exact: true });
  await expect(button).toBeEnabled();
  await button.click();
  return native(page);
}
function assertBody(state: Snapshot, bodyId: string, volume: number, min: number[], max: number[]) {
  expect(state.rebuild.native).toBe(true);
  const body = state.rebuild.bodies.find(item => item.id === bodyId);
  expect(body?.assertions).toMatchObject({ valid: true, solidCount: 1 });
  expect(body!.assertions.volume).toBeCloseTo(volume, 5);
  for (const side of ["min", "max"] as const)
    body!.bounds[side].forEach((value, i) => expect(value).toBeCloseTo((side === "min" ? min : max)[i], 5));
}
async function selectCommand(page: Page, label: string) {
  await page.keyboard.press("ControlOrMeta+k");
  const palette = page.getByRole("dialog", { name: "Command Palette", exact: true });
  await palette.getByLabel("Filter commands").fill(label);
  await palette.getByRole("button", { name: new RegExp(`^${label}`) }).click();
}
async function assertBom(page: Page, sourceBodyId: string, quantities: number[], info: TestInfo) {
  await command(page, "drawing.open");
  const dialog = page.getByRole("dialog", { name: "Shop drawing", exact: true });
  await expect(dialog.getByRole("status")).toHaveText("Native drawing ready", { timeout: 60_000 });
  await expect(dialog.locator(".drawing-preview svg")).toContainText(`Qty ${quantities[0]}`);
  const downloading = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Download parts list CSV" }).click();
  const path = info.outputPath(`parts-${quantities.join("-")}.csv`);
  await (await downloading).saveAs(path);
  const rows = (await readFile(path, "utf8")).trim().split("\r\n").slice(1);
  expect(rows.map(row => Number(row.split(",")[2]))).toEqual(quantities);
  expect(rows[0].split(",").at(-1)).toBe(`"${sourceBodyId}"`);
  await dialog.getByRole("button", { name: "Close shop drawing" }).click();
}

export async function assertLinkedPartWorkflow(page: Page, info: TestInfo) {
  const box = createBoxTemplate();
  const model = upsertParameter(upsertParameter(upsertParameter(box,
    { id: "instance-gauge", name: "gauge", expression: "10mm", value: 10, unit: "mm" }),
    { ...box.parameters.depth, expression: "2 * gauge" }),
    { id: "instance-unrelated", name: "unrelated", expression: "3mm", value: 3, unit: "mm" });
  const sourceId = stableBodyIdForFeature(model.features[0].id);
  await page.goto("/");
  await page.waitForFunction(() => Boolean(window.plaincadCommands));
  await command(page, "document.import", { text: JSON.stringify(model) });
  const original = await native(page);
  assertBody(original, sourceId, 80000, [-40, -25, 0], [40, 25, 20]);

  await selectCommand(page, "Create linked instance");
  expect((await command<Snapshot>(page, "runtime.snapshot")).document).toEqual(original.document);
  const first = await apply(page);
  expect(first.history.undo).toBe(original.history.undo + 1);
  const a = first.document.features.at(-1)!;
  expect(a).toMatchObject({ type: "linkedPart", sourceFeatureId: model.features[0].id });
  const aId = stableBodyIdForFeature(a.id);
  assertBody(first, aId, 80000, [45, -25, 0], [125, 25, 20]);

  await command(page, "plan.preview", { label: "Position second instance", steps: [{ command: "cad.component.instantiate",
    arguments: { componentId: model.rootComponentId, name: "Turned box instance", translation: [225, 32, 9], rotation: [0, 0, Math.PI / 2] } }] });
  const second = await apply(page);
  const b = second.document.features.at(-1)!;
  const bId = stableBodyIdForFeature(b.id);
  expect(new Set([sourceId, aId, bId]).size).toBe(3);
  assertBody(second, bId, 80000, [200, -8, 9], [250, 72, 29]);

  await command(page, "cad.component.place", { componentId: a.componentId!, translation: [100, 10, 3], rotation: [0, 0, 0] });
  const moved = await native(page);
  assertBody(moved, aId, 80000, [60, -15, 3], [140, 35, 23]);
  assertBody(moved, bId, 80000, [200, -8, 9], [250, 72, 29]);
  await command(page, "cad.parameter.update", { parameterId: model.parameters.gauge.id, expression: "12mm" });
  const edited = await native(page);
  assertBody(edited, sourceId, 96000, [-40, -25, 0], [40, 25, 24]);
  assertBody(edited, aId, 96000, [60, -15, 3], [140, 35, 27]);
  assertBody(edited, bId, 96000, [200, -8, 9], [250, 72, 33]);
  await assertBom(page, sourceId, [3], info);

  await page.getByRole("button", { name: "Activate component Turned box instance", exact: true }).click();
  await selectCommand(page, "Make independent");
  expect((await command<Snapshot>(page, "runtime.snapshot")).document).toEqual(edited.document);
  const detached = await apply(page);
  expect(detached.history.undo).toBe(edited.history.undo + 1);
  expect(detached.document.features.find(feature => feature.id === b.id)).toMatchObject({ type: "extrude", componentId: b.componentId });
  expect(detached.document.parameters.gauge_2).toMatchObject({ expression: "12mm" });
  expect(detached.document.parameters.depth_2.expression).toBe("2 * gauge_2");
  expect(detached.document.parameters.unrelated_2).toBeUndefined();
  assertBody(detached, bId, 96000, [200, -8, 9], [250, 72, 33]);

  await command(page, "history.undo");
  expect((await native(page)).document).toEqual(edited.document);
  await command(page, "history.redo");
  await native(page);
  await command(page, "cad.parameter.update", { parameterId: model.parameters.gauge.id, expression: "15mm" });
  const final = await native(page);
  assertBody(final, sourceId, 120000, [-40, -25, 0], [40, 25, 30]);
  assertBody(final, aId, 120000, [60, -15, 3], [140, 35, 33]);
  assertBody(final, bId, 96000, [200, -8, 9], [250, 72, 33]);
  await assertBom(page, sourceId, [2, 1], info);

  const saving = page.waitForEvent("download");
  await command(page, "file.saveProject");
  const path = info.outputPath("linked-parts.pcaddoc");
  await (await saving).saveAs(path);
  const text = await readFile(path, "utf8");
  expect(text).not.toMatch(/kernelHandle|geometryAssertions/);
  await command(page, "file.openProject", { file: { name: "linked-parts.pcaddoc", text } });
  const reopened = await native(page);
  expect(reopened.session).toBeGreaterThan(final.session);
  expect(reopened.document.features.find(feature => feature.id === a.id)).toMatchObject({ type: "linkedPart", sourceFeatureId: model.features[0].id });
  assertBody(reopened, aId, 120000, [60, -15, 3], [140, 35, 33]);
  assertBody(reopened, bId, 96000, [200, -8, 9], [250, 72, 33]);
  await command(page, "file.exportStl");
  const dialog = page.getByRole("dialog", { name: "STL export options" });
  await dialog.getByLabel("Output files").selectOption("shells");
  const downloading = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Generate STL", exact: true }).click();
  const meshPath = info.outputPath("linked-parts.stl");
  await (await downloading).saveAs(meshPath);
  const stl = await readFile(meshPath);
  expect(stlSignedVolume(stl)).toBeCloseTo(336000, 3);
  const coordinates = [[], [], []] as number[][];
  for (let offset = 84; offset < stl.length; offset += 50)
    for (let vertex = 0; vertex < 3; vertex++)
      coordinates.forEach((axis, index) => axis.push(stl.readFloatLE(offset + 12 + 12 * vertex + 4 * index)));
  expect(coordinates.map(values => Math.min(...values))).toEqual([-40, -25, 0]);
  expect(coordinates.map(values => Math.max(...values))).toEqual([250, 72, 33]);
}

export async function assertLinkedStepInstance(page: Page) {
  const doc = createEmptyDocument("Imported source");
  const { document, component } = addComponent(doc, "STEP source");
  const feature = { type: "stepImport" as const, operation: "newBody" as const, id: "linked-step", name: "STEP source",
    componentId: component.id, stepSource: (await stepFixture()).buffer.toString("utf8") };
  const sourceBody = stableBodyIdForFeature(feature.id), volume = 2000 - 40 * Math.PI;
  await page.goto("/");
  await page.waitForFunction(() => Boolean(window.plaincadCommands));
  await command(page, "document.import", { text: JSON.stringify(upsertFeature(document, feature)) });
  await native(page);
  const args = { componentId: component.id, translation: [45, 0, 0] };
  expect(await stepCommand(page, { command: "cad.component.instantiate", arguments: args }))
    .toMatchObject({ ok: false, error: { message: expect.stringContaining("plan.preview") } });
  await command(page, "plan.preview", { steps: [{ command: "cad.component.instantiate", arguments: args }] });
  const linked = await apply(page);
  const instance = linked.document.features.at(-1)!;
  const bodyId = stableBodyIdForFeature(instance.id);
  assertBody(linked, sourceBody, volume, [26, -17, 9], [36, 3, 19]);
  assertBody(linked, bodyId, volume, [71, -17, 9], [81, 3, 19]);
  await command(page, "plan.preview", { steps: [{ command: "cad.component.makeIndependent", arguments: { componentId: instance.componentId! } }] });
  const independent = await apply(page);
  expect(independent.document.features.at(-1)).toMatchObject({ type: "stepImport", id: instance.id, stepSource: feature.stepSource });
  assertBody(independent, bodyId, volume, [71, -17, 9], [81, 3, 19]);
}

export async function assertLinkedMachinedPart(page: Page, info: TestInfo, mode: "bore" | "fillet") {
  const boring = mode === "bore";
  const fixture = boring ? machinedReferenceFixture(false).document :
    importProjectText(await readFile("src/persistence/fixtures/schema-v30.pcaddoc", "utf8"));
  const parameter = boring ? fixture.parameters.pocketDepth :
    { id: "linked-floor-radius", name: "floorRadius", expression: "0.5mm", value: 0.5, unit: "mm" as const };
  const model = boring ? fixture : upsertParameter({
    ...fixture,
    features: fixture.features.map(feature => feature.type === "fillet"
      ? { ...feature, radius: { expression: parameter.name, unit: "mm" } } : feature),
  }, parameter);
  const sourceBodyId = stableBodyIdForFeature(model.features[0].id);
  const volume = (value: number) => boring ? expectedVolume(value) : 11800 + 10 * (1 - Math.PI / 4) * value ** 2;
  const stockBounds = boring ? [60, 40, 20] : [40, 30, 10];
  const pose = { translation: [120, 10, 7], rotation: [0, 0, Math.PI / 2] };
  const copyBounds = { min: [pose.translation[0] - stockBounds[1], pose.translation[1], pose.translation[2]],
    max: [pose.translation[0], pose.translation[1] + stockBounds[0], pose.translation[2] + stockBounds[2]] };
  const initial = boring ? 6 : 0.5, changed = boring ? 8 : 0.75, copyEdit = boring ? 4 : 0.25;
  await page.goto("/");
  await page.waitForFunction(() => Boolean(window.plaincadCommands));
  await command(page, "document.import", { text: JSON.stringify(model) });
  assertBody(await native(page), sourceBodyId, volume(initial), [0, 0, 0], stockBounds);

  await selectCommand(page, "Create linked instance");
  const linked = await apply(page);
  const instance = linked.document.features.at(-1)!;
  expect(instance).toMatchObject({ type: "linkedPart", sourceFeatureId: model.features[0].id });
  const id = stableBodyIdForFeature(instance.id), componentId = instance.componentId!;
  await command(page, "cad.component.place", { componentId, ...pose });
  assertBody(await native(page), id, volume(initial), copyBounds.min, copyBounds.max);
  await command(page, "cad.parameter.update", { parameterId: parameter.id, expression: `${changed}mm` });
  const propagated = await native(page);
  assertBody(propagated, sourceBodyId, volume(changed), [0, 0, 0], stockBounds);
  assertBody(propagated, id, volume(changed), copyBounds.min, copyBounds.max);

  await command(page, "plan.preview", { steps: [{ command: "cad.component.makeIndependent", arguments: { componentId } }] });
  expect((await command<Snapshot>(page, "runtime.snapshot")).document).toEqual(propagated.document);
  const detached = await apply(page);
  expect(detached.history.undo).toBe(propagated.history.undo + 1);
  expect(detached.document.components[componentId].placement).toEqual(pose);
  assertBody(detached, id, volume(changed), copyBounds.min, copyBounds.max);
  const [stock, pocket, finish] = detached.document.features.filter(feature => feature.componentId === componentId);
  expect(stock).toMatchObject({ type: "extrude", id: instance.id });
  expect(pocket).toMatchObject({ type: "extrude", operation: "cut", targetBodyIds: [id] });
  if (boring) expect(finish).toMatchObject({ type: "hole", targetBodyIds: [id] });
  else {
    expect(finish).toMatchObject({ type: "fillet", radius: { expression: "floorRadius_2" } });
    if (pocket.type !== "extrude" || finish.type !== "fillet") throw new Error("Missing copied pocket edge treatment.");
    const edge = finish.targetEdgeRefs[0], stableId = stableExtrudeEdgeId(pocket.id, "pocketFloorEdge", edge.sourceEntityId);
    expect(edge).toMatchObject({ featureId: pocket.id, role: "pocketFloorEdge", targetBodyId: id, transientId: stableId, stableHint: stableId });
    expect(detached.document.sketches[pocket.sketchId].entities[edge.sourceEntityId!].type).toBe("line");
  }

  await command(page, "history.undo");
  expect((await native(page)).document).toEqual(propagated.document);
  await command(page, "history.redo");
  await native(page);
  const copyParameter = detached.document.parameters[`${parameter.name}_2`];
  await command(page, "cad.parameter.update", { parameterId: copyParameter.id, expression: `${copyEdit}mm` });
  const editedCopy = await native(page);
  assertBody(editedCopy, sourceBodyId, volume(changed), [0, 0, 0], stockBounds);
  assertBody(editedCopy, id, volume(copyEdit), copyBounds.min, copyBounds.max);

  const saving = page.waitForEvent("download");
  await command(page, "file.saveProject");
  const path = info.outputPath(`linked-${mode}.pcaddoc`);
  await (await saving).saveAs(path);
  const file = { name: `linked-${mode}.pcaddoc`, text: await readFile(path, "utf8") };
  await command(page, "file.openProject", { file });
  const reopened = await native(page);
  expect(reopened.session).toBeGreaterThan(editedCopy.session);
  assertBody(reopened, sourceBodyId, volume(changed), [0, 0, 0], stockBounds);
  assertBody(reopened, id, volume(copyEdit), copyBounds.min, copyBounds.max);
  await command(page, "file.exportStl");
  const dialog = page.getByRole("dialog", { name: "STL export options" });
  await dialog.getByLabel("Output files").selectOption("shells");
  const exporting = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Generate STL", exact: true }).click();
  const meshPath = info.outputPath(`linked-${mode}.stl`);
  await (await exporting).saveAs(meshPath);
  const actual = stlSignedVolume(await readFile(meshPath));
  expect(Math.abs(actual / (volume(changed) + volume(copyEdit)) - 1)).toBeLessThan(0.002);
}
