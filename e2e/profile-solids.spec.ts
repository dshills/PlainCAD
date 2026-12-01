import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import type { CadCommandArguments } from "../src/commands/cadCommandTypes";
import type { JsonValue } from "../src/commands/registry";
import { stlSignedVolume } from "./aiAcceptanceHelpers";
import { expectedGeometrySource } from "./expectedGeometrySource";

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
  const cad = <C extends keyof CadCommandArguments>(command: C, args: CadCommandArguments[C]) => run<{ id: string; entityIds: string[] }>(command, args as JsonValue);
  const plan = (command: "cad.feature.sweep" | "cad.feature.loft", args: JsonValue) =>
    run<{ planId: string; results: { bodyId: string }[] }>("plan.preview", { steps: [{ command, arguments: args }] });
  return { run, cad, plan };
}

interface NativeSnapshot {
  history: { undo: number };
  rebuild: { native: boolean; bodies: Array<{ id: string; bounds: { min: number[]; max: number[] }; assertions: { valid: boolean; solidCount: number; volume: number } }> };
}

function assertBody(snapshot: NativeSnapshot, volume: number, min: number[], max: number[]) {
  expect(snapshot.rebuild.native).toBe(true);
  expect(snapshot.rebuild.bodies).toHaveLength(1);
  const body = snapshot.rebuild.bodies[0];
  expect(body.assertions).toMatchObject({ valid: true, solidCount: 1 });
  expect(body.assertions.volume).toBeCloseTo(volume, 6);
  // These bounds come from display vertices. OpenCascade's curved mesh does
  // not always have a vertex at each analytic extremum.
  const tolerance = expectedGeometrySource === "opencascade" ? 0.005 : 0.00001;
  min.forEach((value, index) => expect(Math.abs(body.bounds.min[index] - value)).toBeLessThan(tolerance));
  max.forEach((value, index) => expect(Math.abs(body.bounds.max[index] - value)).toBeLessThan(tolerance));
  return body.id;
}

for (const arc of [false, true]) {
  test(`${arc ? "Circular arc" : "Line"} sweep creates a native, editable solid on its authored path`, async ({ page }) => {
    const { run, cad, plan } = commands(page);
    await page.goto("/");
    await page.waitForFunction(() => Boolean(window.plaincadCommands));
    const radius = await cad("cad.parameter.add", { name: "section_radius", expression: "2mm" });
    const start = await cad("cad.sketch.create", { name: "Circular section", plane: arc ? "XZ" : "XY" });
    await cad("cad.sketch.circle", { sketchId: start.id, center: { x: arc ? "10mm" : "0mm", y: "0mm" }, radius: "section_radius" });
    const path = await cad("cad.sketch.create", { name: "Path", plane: arc ? "XY" : "XZ" });
    const edge = arc ? await cad("cad.sketch.arc", { sketchId: path.id, center: { x: "0mm", y: "0mm" },
      start: { x: "10mm", y: "0mm" }, end: { x: "0mm", y: "10mm" } }) :
      await cad("cad.sketch.line", { sketchId: path.id, start: { x: "0mm", y: "0mm" }, end: { x: "0mm", y: "-20mm" } });
    const args = { sketchId: start.id, pathSketchId: path.id, pathEntityId: edge.entityIds[0] };
    await expect(page.locator(".rebuild-pill")).toHaveText("succeeded");
    const preview = await plan("cad.feature.sweep", args);
    await run("plan.apply", { planId: preview.planId });
    const initialVolume = arc ? 20 * Math.PI ** 2 : 80 * Math.PI;
    const initial = await run<NativeSnapshot>("runtime.awaitNative");
    const id = assertBody(initial, initialVolume, arc ? [0, 0, -2] : [-2, -2, -20], arc ? [12, 12, 2] : [2, 2, 0]);
    expect(id).toBe(preview.results[0].bodyId);
    if (arc) {
      await expect(run("plan.preview", { steps: [{ command: "cad.parameter.update", arguments: { parameterId: radius.id, expression: "12mm" } }] }))
        .rejects.toThrow(/sweep circle radius must be smaller than the path bend radius/i);
      expect((await run<NativeSnapshot>("runtime.awaitNative")).rebuild.bodies).toEqual(initial.rebuild.bodies);
      await run("plan.cancel");
    }
    await cad("cad.parameter.update", { parameterId: radius.id, expression: "3mm" });
    const changed = await run<NativeSnapshot>("runtime.awaitNative");
    expect(assertBody(changed, initialVolume * 9 / 4, arc ? [0, 0, -3] : [-3, -3, -20], arc ? [13, 13, 3] : [3, 3, 0])).toBe(id);
    await run("history.undo");
    expect((await run<NativeSnapshot>("runtime.awaitNative")).rebuild.bodies).toEqual(initial.rebuild.bodies);
  });
}

test("selection details previews a native rectangular loft and preserves it through save, reopen and STL", async ({ page }, info) => {
  const { run, cad, plan } = commands(page);
  await page.goto("/");
  await page.waitForFunction(() => Boolean(window.plaincadCommands));
  const width = await cad("cad.parameter.add", { name: "upper_width", expression: "8mm" });
  const base = await cad("cad.sketch.create", { name: "Base rectangle", plane: "XY" });
  await cad("cad.sketch.rectangle", { sketchId: base.id, width: "20mm", height: "10mm" });
  const upper = await cad("cad.sketch.create", { name: "Upper rectangle", plane: "XY", offset: "12mm" });
  await cad("cad.sketch.rectangle", { sketchId: upper.id, origin: { x: "2mm", y: "3mm" }, width: "upper_width", height: "4mm" });
  await expect(page.locator(".rebuild-pill")).toHaveText("succeeded");
  await run("selection.set", { kind: "sketch", id: base.id });
  const details = page.getByText("Sweep and loft", { exact: true });
  await details.click();
  await page.getByLabel("Solid operation").selectOption("loft");
  if (expectedGeometrySource === "opencascade") {
    await expect(page.getByRole("button", { name: "Preview Loft", exact: true })).toBeDisabled();
    await expect(plan("cad.feature.loft", { sketchId: base.id, endSketchId: upper.id })).rejects.toThrow(/Loft requires the PlainSolid geometry worker/);
    return;
  }
  await page.getByRole("button", { name: "Preview Loft", exact: true }).click();
  await page.getByRole("button", { name: "Apply command plan", exact: true }).click();
  const initial = await run<NativeSnapshot>("runtime.awaitNative");
  const id = assertBody(initial, 1248, [0, 0, 0], [20, 10, 12]);
  await cad("cad.parameter.update", { parameterId: width.id, expression: "10mm" });
  expect(assertBody(await run<NativeSnapshot>("runtime.awaitNative"), 1320, [0, 0, 0], [20, 10, 12])).toBe(id);
  const saved = await run<{ text: string }>("document.serialize");
  await run("document.import", { text: saved.text });
  expect(assertBody(await run<NativeSnapshot>("runtime.awaitNative"), 1320, [0, 0, 0], [20, 10, 12])).toBe(id);
  const download = page.waitForEvent("download");
  await run("file.exportStl");
  const path = info.outputPath("loft.stl");
  await (await download).saveAs(path);
  expect(stlSignedVolume(await readFile(path))).toBeCloseTo(1320, 3);
});

test("follows a tangent line–arc–line path in the Inspector and preserves the solid through edits, reopen and STL", async ({ page }, info) => {
  test.skip(expectedGeometrySource !== "plainsolid", "Connected Sweep requires PlainSolid");
  const { run, cad } = commands(page);
  const fixture = JSON.parse(await readFile("src/persistence/fixtures/schema-v32.pcaddoc", "utf8"));
  const modeled = fixture.features[0];
  await page.goto("/");
  await page.waitForFunction(() => Boolean(window.plaincadCommands));
  await run("document.import", { text: JSON.stringify({ ...fixture, features: [], timelineCursor: 2 }) });
  await expect(page.locator(".rebuild-pill")).toHaveText("succeeded");
  await run("selection.set", { kind: "sketch", id: modeled.sketchId });
  await page.getByText("Sweep and loft", { exact: true }).click();
  const segment = page.getByRole("combobox", { name: "Path line or arc", exact: true });
  const followPath = page.getByRole("checkbox", { name: "Follow connected path", exact: true });
  const preview = page.getByRole("button", { name: "Preview Sweep", exact: true });
  await segment.selectOption("route-inlet");
  await followPath.check();
  await cad("cad.sketch.deleteEntities", { sketchId: modeled.pathSketchId, entityIds: modeled.pathEntityIds.slice(1) });
  await expect(page.getByText("Clear Follow connected path to sweep a single segment.")).toBeVisible();
  await expect(followPath).toBeChecked();
  await expect(preview).toBeDisabled();
  await followPath.click();
  await expect(followPath).toHaveCount(0);
  await expect(preview).toBeEnabled();
  await run("history.undo");
  await expect(page.locator(".rebuild-pill")).toHaveText("succeeded");
  await segment.selectOption("route-inlet");
  await followPath.check();
  await preview.click();
  await page.getByRole("button", { name: "Apply command plan", exact: true }).click();
  const volume = (bend: number, section: number) => Math.PI * section ** 2 * (40 + bend * Math.PI / 2);
  const first = await run<NativeSnapshot>("runtime.awaitNative");
  const bodyId = assertBody(first, volume(20, 3), [-20, -20, -3], [23, 23, 3]);
  const savedRoute = JSON.parse((await run<{ text: string }>("document.serialize")).text).features[0];
  expect(savedRoute.pathEntityIds).toEqual(modeled.pathEntityIds);

  await cad("cad.parameter.update", { parameterId: fixture.parameters.bend_radius.id, expression: "24mm" });
  await cad("cad.parameter.update", { parameterId: fixture.parameters.section_radius.id, expression: "4mm" });
  const edited = await run<NativeSnapshot>("runtime.awaitNative");
  expect(assertBody(edited, volume(24, 4), [-20, -20, -4], [28, 28, 4])).toBe(bodyId);
  const saved = await run<{ text: string }>("document.serialize");
  await run("document.import", { text: saved.text });
  expect((await run<NativeSnapshot>("runtime.awaitNative")).rebuild.bodies).toEqual(edited.rebuild.bodies);

  const exporting = page.waitForEvent("download");
  await run("file.exportStl");
  const path = info.outputPath("connected-sweep.stl");
  await (await exporting).saveAs(path);
  expect(Math.abs(stlSignedVolume(await readFile(path)) / volume(24, 4) - 1)).toBeLessThan(0.01);
});

test("previews and edits an open-ended hollow Sweep, then reopens and exports it", async ({ page }, info) => {
  test.skip(expectedGeometrySource !== "plainsolid", "Hollow Sweep requires PlainSolid");
  const { run, cad, plan } = commands(page);
  const fixture = JSON.parse(await readFile("src/persistence/fixtures/schema-v32.pcaddoc", "utf8"));
  const modeled = fixture.features[0];
  await page.goto("/");
  await page.waitForFunction(() => Boolean(window.plaincadCommands));
  await run("document.import", { text: JSON.stringify({ ...fixture, features: [], timelineCursor: 2 }) });
  const wall = await cad("cad.parameter.add", { name: "tube_wall", expression: "1mm" });
  await expect(page.locator(".rebuild-pill")).toHaveText("succeeded");
  const args = { sketchId: modeled.sketchId, pathSketchId: modeled.pathSketchId, pathEntityIds: modeled.pathEntityIds };
  await expect(plan("cad.feature.sweep", { ...args, wallThickness: "3mm" })).rejects.toThrow(/leaving an open bore/);
  await run("plan.cancel");
  await run("selection.set", { kind: "sketch", id: modeled.sketchId });
  await page.getByText("Sweep and loft", { exact: true }).click();
  await page.getByRole("combobox", { name: "Path line or arc", exact: true }).selectOption("route-inlet");
  await page.getByRole("checkbox", { name: "Follow connected path", exact: true }).check();
  await page.getByRole("checkbox", { name: "Hollow tube", exact: true }).check();
  await page.getByRole("textbox", { name: "Wall thickness", exact: true }).fill("tube_wall");
  await page.getByRole("button", { name: "Preview Sweep", exact: true }).click();
  await page.getByRole("button", { name: "Apply command plan", exact: true }).click();
  const volume = (radius: number, thickness: number) => Math.PI * thickness * (2 * radius - thickness) * (40 + 10 * Math.PI);
  const snapshot = await run<NativeSnapshot>("runtime.awaitNative");
  const bodyId = assertBody(snapshot, volume(3, 1), [-20, -20, -3], [23, 23, 3]);
  const feature = JSON.parse((await run<{ text: string }>("document.serialize")).text).features[0];
  expect(feature.wallThickness.expression).toBe("tube_wall");
  expect(feature.pathEntityIds).toEqual(modeled.pathEntityIds);
  await expect(cad("cad.feature.update", { featureId: feature.id, wallThickness: "2mm" })).rejects.toThrow(/plan.preview/);

  await cad("cad.parameter.update", { parameterId: wall.id, name: "wall_size", expression: "1.5mm" });
  await cad("cad.parameter.update", { parameterId: fixture.parameters.section_radius.id, expression: "4mm" });
  const edited = await run<NativeSnapshot>("runtime.awaitNative");
  expect(assertBody(edited, volume(4, 1.5), [-20, -20, -4], [24, 24, 4])).toBe(bodyId);

  await run("selection.set", { kind: "feature", id: feature.id });
  await run("feature.suppress");
  await cad("cad.parameter.update", { parameterId: wall.id, expression: "6mm" });
  await expect(page.locator(".rebuild-pill")).toHaveText("succeeded");
  await expect(run("feature.suppress")).rejects.toThrow(/leaving an open bore/);
  expect(JSON.parse((await run<{ text: string }>("document.serialize")).text).features[0].suppressed).toBe(true);
  await run("plan.cancel");
  await cad("cad.parameter.update", { parameterId: wall.id, expression: "1.5mm" });
  await expect(page.locator(".rebuild-pill")).toHaveText("succeeded");
  await run("feature.suppress");
  expect(JSON.parse((await run<{ text: string }>("document.serialize")).text).features[0].suppressed).toBe(true);
  await page.getByRole("button", { name: "Apply command plan", exact: true }).click();
  expect((await run<NativeSnapshot>("runtime.awaitNative")).rebuild.bodies).toEqual(edited.rebuild.bodies);
  const input = page.getByRole("textbox", { name: "Wall thickness", exact: true });
  await expect(input).toHaveValue("wall_size");
  await input.fill("2mm");
  await page.getByRole("button", { name: "Preview wall change", exact: true }).click();
  await page.getByRole("button", { name: "Apply command plan", exact: true }).click();
  const changed = await run<NativeSnapshot>("runtime.awaitNative");
  expect(assertBody(changed, volume(4, 2), [-20, -20, -4], [24, 24, 4])).toBe(bodyId);
  await run("history.undo");
  expect((await run<NativeSnapshot>("runtime.awaitNative")).rebuild.bodies).toEqual(edited.rebuild.bodies);
  await run("history.redo");
  const saved = await run<{ text: string }>("document.serialize");
  await run("document.import", { text: saved.text });
  expect((await run<NativeSnapshot>("runtime.awaitNative")).rebuild.bodies).toEqual(changed.rebuild.bodies);
  const exporting = page.waitForEvent("download");
  await run("file.exportStl");
  const path = info.outputPath("hollow-sweep.stl");
  await (await exporting).saveAs(path);
  expect(Math.abs(stlSignedVolume(await readFile(path)) / volume(4, 2) - 1)).toBeLessThan(0.01);
});

test("lofts three circular sections into one native reducer and rebuilds after changing the middle radius", async ({ page }, info) => {
  test.skip(expectedGeometrySource !== "plainsolid", "Circular Loft requires PlainSolid");
  const { run, cad, plan } = commands(page);
  await page.goto("/");
  await page.waitForFunction(() => Boolean(window.plaincadCommands));
  const radius = await cad("cad.parameter.add", { name: "middle_radius", expression: "8mm" });
  const circle = async (name: string, radius: string, offset?: string, x = "4mm") => {
    const sketch = await cad("cad.sketch.create", { name, plane: "XY", ...(offset ? { offset } : {}) });
    await cad("cad.sketch.circle", { sketchId: sketch.id, center: { x, y: "6mm" }, radius });
    return sketch.id;
  };
  const start = await circle("Wide inlet", "15mm");
  const mid = await circle("Intermediate diameter", "middle_radius", "12mm");
  const end = await circle("Narrow outlet", "3mm", "24mm");
  const offAxis = await circle("Off-axis section", "6mm", "6mm", "5mm");
  await expect(page.locator(".rebuild-pill")).toHaveText("succeeded");
  const args = { sketchId: start, endSketchId: end, intermediateSections: [{ sketchId: offAxis }] };
  await expect(plan("cad.feature.loft", args)).rejects.toThrow(/common axis/);
  await run("plan.cancel");
  await expect(plan("cad.feature.loft", { ...args, endSketchId: mid, intermediateSections: [{ sketchId: end }] }))
    .rejects.toThrow(/order loft sections/i);
  await run("plan.cancel");
  await run("selection.set", { kind: "sketch", id: start });
  await page.getByText("Sweep and loft", { exact: true }).click();
  await page.getByLabel("Solid operation").selectOption("circleLoft");
  await page.getByRole("combobox", { name: "Ending sketch", exact: true }).selectOption(end);
  await page.getByRole("button", { name: "Add intermediate section", exact: true }).click();
  await page.getByRole("combobox", { name: "Intermediate sketch 1", exact: true }).selectOption(mid);
  const before = await run<NativeSnapshot>("runtime.snapshot");
  await page.getByRole("button", { name: "Preview Loft", exact: true }).click();
  const apply = page.getByRole("button", { name: "Apply command plan", exact: true });
  await expect(apply).toBeEnabled();
  expect((await run<NativeSnapshot>("runtime.snapshot")).history.undo).toBe(before.history.undo);
  await apply.click();
  const volume = (middle: number) => 4 * Math.PI * (15 ** 2 + 15 * middle + 2 * middle ** 2 + middle * 3 + 3 ** 2);
  const initial = await run<NativeSnapshot>("runtime.awaitNative");
  const id = assertBody(initial, volume(8), [-11, -9, 0], [19, 21, 24]);
  expect(initial.history.undo).toBe(before.history.undo + 1);
  await cad("cad.parameter.update", { parameterId: radius.id, expression: "9mm" });
  expect(assertBody(await run<NativeSnapshot>("runtime.awaitNative"), volume(9), [-11, -9, 0], [19, 21, 24])).toBe(id);
  await cad("cad.parameter.update", { parameterId: radius.id, expression: "10mm" });
  const assertChanged = async () => expect(assertBody(await run<NativeSnapshot>("runtime.awaitNative"),
    volume(10), [-11, -9, 0], [19, 21, 24])).toBe(id);
  await assertChanged();
  await run("history.undo");
  expect(assertBody(await run<NativeSnapshot>("runtime.awaitNative"), volume(9), [-11, -9, 0], [19, 21, 24])).toBe(id);
  await run("history.redo");
  const saved = await run<{ text: string }>("document.serialize");
  expect(JSON.parse(saved.text).features.at(-1).intermediateSections).toMatchObject([{ sketchId: mid }]);
  await run("document.import", { text: saved.text });
  await assertChanged();
  const downloading = page.waitForEvent("download");
  await run("file.exportStl");
  const path = info.outputPath("three-section-reducer.stl");
  await (await downloading).saveAs(path);
  expect(Math.abs(stlSignedVolume(await readFile(path)) / volume(10) - 1)).toBeLessThan(0.01);
});
