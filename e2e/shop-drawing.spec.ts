import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { aiSnapshot } from "./aiAcceptanceHelpers";
import { loadStepFixture, expectedStepProofs } from "./stepExportHelpers";
async function openDrawing(page: Page) { await page.keyboard.press("ControlOrMeta+k"); const palette = page.getByRole("dialog", { name: "Command Palette", exact: true }); await palette.getByLabel("Filter commands").fill("Shop drawing"); await palette.getByRole("button", { name: /^Shop drawing/ }).click(); return page.getByRole("dialog", { name: "Shop drawing", exact: true }); }
test("native drawing dimensions, inward bores, section and BOM regenerate on edits and save/open", async ({ page }, info) => {
  await page.goto("/"); await page.locator('input[type="file"]').first().setInputFiles("src/persistence/fixtures/schema-v13.pcaddoc"); await expect.poll(async () => (await aiSnapshot(page)).status).toBe("succeeded"); const before = await aiSnapshot(page);
  let dialog = await openDrawing(page); await expect(dialog.getByRole("status")).toHaveText("Native drawing ready", { timeout: 60000 });
  const sheet = dialog.locator(".drawing-preview svg"); await expect(sheet).toContainText("X 20.000 mm"); await expect(sheet).toContainText("Y 10.000 mm"); await expect(sheet).toContainText("Z 5.000 mm"); await expect(sheet).toContainText("Ø2.000 mm"); await expect(sheet).toContainText("Cylindrical wall length 5.000 mm");
  for (const name of ["TOP · XY · from +Z", "FRONT · XZ · from −Y", "RIGHT · YZ · from +X"]) await expect(sheet.locator(`g[aria-label="${name}"] path[stroke="#172f39"]`)).toHaveAttribute("d", /M.+L/);
  await expect(sheet.locator('path[fill-rule="evenodd"]')).toHaveAttribute("d", /M.+Z.*M.+Z/);
  const area = await dialog.getByText(/^Section area:/).textContent(), match = /Section area: ([\d.]+)/.exec(area ?? "");
  expect(match, "The drawing must show a numeric section area").not.toBeNull(); expect(Number(match?.[1])).toBeCloseTo(200 - Math.PI, 1);
  expect((await aiSnapshot(page)).document).toEqual(before.document); await page.screenshot({ path: info.outputPath("shop-drawing.png"), fullPage: true });
  const downloading = page.waitForEvent("download"); await dialog.getByRole("button", { name: "Download drawing SVG" }).click(); const svgPath = info.outputPath("part.svg"); await (await downloading).saveAs(svgPath); expect(await readFile(svgPath, "utf8")).toContain("Ø2.000 mm");
  const parts = page.waitForEvent("download"); await dialog.getByRole("button", { name: "Download parts list CSV" }).click(); const csvPath = info.outputPath("parts.csv"); await (await parts).saveAs(csvPath); const csv = await readFile(csvPath, "utf8"); expect(csv).toContain('"body:base"'); expect(csv.trim().split("\r\n")).toHaveLength(2); expect(Number(csv.trim().split("\r\n")[1].split(",")[3])).toBeCloseTo(1000 - 5 * Math.PI, 3);
  await page.evaluate(async () => { const path = "/src/state/useCadStore.ts", { useCadStore } = await import(path); useCadStore.getState().updateDocument((document: import("../src/cad/document/schema").CadDocument) => ({ ...document, parameters: { ...document.parameters, thickness: { ...document.parameters.thickness, expression: "8mm" } }, features: document.features.map(feature => feature.type === "hole" ? { ...feature, diameter: { expression: "4mm", unit: "mm" } } : feature) })); });
  await expect(dialog.getByRole("status")).toHaveText("Native drawing ready", { timeout: 60000 }); await expect(sheet).toContainText("Z 8.000 mm"); await expect(sheet).toContainText("Ø4.000 mm"); await expect(sheet).toContainText("Cylindrical wall length 8.000 mm");
  await dialog.getByLabel("Section height (world Z, mm)").fill("100"); await expect(dialog.getByRole("alert")).toContainText("strictly between"); await expect(dialog.getByRole("button", { name: "Download drawing SVG" })).toBeDisabled(); await dialog.getByLabel("Section height (world Z, mm)").fill(""); await expect(dialog.getByRole("status")).toHaveText("Native drawing ready");
  await dialog.getByRole("button", { name: "Close shop drawing" }).click(); const saving = page.waitForEvent("download"); await page.getByRole("button", { name: "Save project", exact: true }).click(); const saved = info.outputPath("drawn.pcaddoc"); await (await saving).saveAs(saved); const session = (await aiSnapshot(page)).session;
  await page.locator('input[type="file"]').first().setInputFiles(saved); await expect.poll(async () => (await aiSnapshot(page)).session).toBeGreaterThan(session); await expect.poll(async () => (await aiSnapshot(page)).status).toBe("succeeded"); dialog = await openDrawing(page); await expect(dialog.getByRole("status")).toHaveText("Native drawing ready"); await expect(dialog.locator(".drawing-preview svg")).toContainText("Ø4.000 mm");
});
test("placed assembly drawings use native world bounds, bore axes and the actual two-body BOM", async ({ page }, info) => {
  const model = await loadStepFixture(page);
  const dialog = await openDrawing(page);
  await dialog.getByRole("combobox", { name: "Drawing part", exact: true }).selectOption(model.plateId);
  await expect(dialog.getByRole("status")).toHaveText("Native drawing ready", { timeout: 60000 });
  const sheet = dialog.locator(".drawing-preview svg");
  for (const label of ["X 10.000 mm", "Y 8.000 mm", "Z 20.000 mm", "Ø4.000 mm", "Cylindrical wall length 8.000 mm", "Axis 0.000, -1.000, 0.000"]) await expect(sheet).toContainText(label);
  await expect(dialog.getByText(/2 current bodies in the parts list/)).toBeVisible();
  const downloading = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Download parts list CSV" }).click();
  const path = info.outputPath("assembly.csv"); await (await downloading).saveAs(path);
  const lines = (await readFile(path, "utf8")).trim().split("\r\n"); expect(lines).toHaveLength(3);
  expectedStepProofs().forEach((proof, index) => expect(Number(lines[index + 1].split(",")[3])).toBeCloseTo(proof.volume, 3));
});
test("drawing workers terminate on cancel and same-ID replacement invalidates pending and prepared exports", async ({ page }) => {
  await page.goto("/"); await page.locator('input[type="file"]').first().setInputFiles("src/persistence/fixtures/schema-v13.pcaddoc");
  await expect.poll(async () => (await aiSnapshot(page)).status).toBe("succeeded");
  const downloads: string[] = []; page.on("download", value => downloads.push(value.suggestedFilename()));
  let creation = page.waitForEvent("worker", { predicate: worker => worker.url().includes("drawingWorker") });
  let dialog = await openDrawing(page), worker = await creation, closed = worker.waitForEvent("close");
  await expect(dialog.getByRole("button", { name: "Download drawing SVG" })).toBeDisabled();
  await dialog.getByRole("button", { name: "Close shop drawing" }).click(); await closed; await expect(dialog).toBeHidden();
  creation = page.waitForEvent("worker", { predicate: next => next.url().includes("drawingWorker") });
  dialog = await openDrawing(page); worker = await creation; closed = worker.waitForEvent("close");
  await page.evaluate(async () => { const path = "/src/state/useCadStore.ts", { useCadStore } = await import(path); useCadStore.getState().setDocument({ ...useCadStore.getState().history.present }); });
  await closed; await expect(dialog.getByRole("status")).toContainText("Project replaced");
  await expect(dialog.getByRole("button", { name: "Download drawing SVG" })).toBeDisabled();
  await dialog.getByRole("button", { name: "Close shop drawing" }).click();
  await expect.poll(async () => (await aiSnapshot(page)).status).toBe("succeeded");
  dialog = await openDrawing(page); await expect(dialog.getByRole("status")).toHaveText("Native drawing ready", { timeout: 60000 });
  await page.evaluate(async () => { const path = "/src/state/useCadStore.ts", { useCadStore } = await import(path); useCadStore.getState().setDocument({ ...useCadStore.getState().history.present }); });
  await expect(dialog.locator(".drawing-preview svg")).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Download drawing SVG" })).toBeDisabled();
  await expect(dialog.getByRole("button", { name: "Download parts list CSV" })).toBeDisabled(); expect(downloads).toEqual([]);
});

test("places a toleranced native dimension, exports the detailed sheet and restores layout on reopen", async ({ page }, info) => {
  await page.goto("/");
  await page.locator('input[type="file"]').first().setInputFiles("src/persistence/fixtures/schema-v13.pcaddoc");
  await expect.poll(async () => (await aiSnapshot(page)).status).toBe("succeeded");
  const before = await aiSnapshot(page);
  let dialog = await openDrawing(page);
  await expect(dialog.getByRole("status")).toHaveText("Native drawing ready", { timeout: 60_000 });
  await dialog.getByText("Drawing layout", { exact: true }).click();
  const sheet = () => dialog.locator(".drawing-preview svg");
  const top = () => sheet().locator('g[aria-label^="TOP"]');
  const horizontalLine = () => top().locator('[data-layer="DIMENSION"]').first();
  const original = await horizontalLine().getAttribute("d");
  await dialog.getByLabel("Horizontal placement").fill("75");
  await dialog.getByLabel("Horizontal lower tolerance (mm)").fill("0.05");
  await dialog.getByLabel("Horizontal upper tolerance (mm)").fill("0.1");
  await dialog.getByLabel("Show detail view").check();
  await expect(top()).toContainText("X 20.000 +0.1/−0.05 mm");
  await expect(horizontalLine()).not.toHaveAttribute("d", original!);
  await expect(top().locator('[data-layer="CENTER"]')).toHaveAttribute("d", /M.+L/);
  await expect(sheet().locator('g[aria-label^="DETAIL B"] [data-layer="OUTLINE"]')).toHaveAttribute("d", /M.+L/);
  expect((await aiSnapshot(page)).document).toEqual(before.document);
  for (const format of ["pdf", "dxf"]) {
    const download = page.waitForEvent("download");
    await dialog.getByRole("button", { name: `Download drawing ${format.toUpperCase()}` }).click();
    const path = info.outputPath(`annotated.${format}`);
    await (await download).saveAs(path);
    const content = await readFile(path, "utf8");
    expect(content).toContain("DETAIL B");
    expect(content).toContain("X 20.000 +0.1/");
    if (format === "pdf") expect(content).toMatch(/^%PDF-1\.4/);
    else expect(content).toContain("0\r\nLINE\r\n100\r\nAcDbEntity\r\n8\r\nOUTLINE");
  }

  await dialog.getByRole("button", { name: "Save drawing layout" }).click();
  await expect.poll(async () => (await aiSnapshot(page)).past).toBe(before.past + 1);
  await expect(dialog.getByRole("button", { name: "Save drawing layout" })).toBeDisabled();
  await dialog.getByRole("button", { name: "Close shop drawing" }).click();
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save project", exact: true }).click();
  const path = info.outputPath("finished-drawing.pcaddoc");
  await (await downloading).saveAs(path);
  await page.locator('input[type="file"]').first().setInputFiles(path);
  await expect.poll(async () => (await aiSnapshot(page)).session).toBeGreaterThan(before.session);
  await expect.poll(async () => (await aiSnapshot(page)).status).toBe("succeeded");
  dialog = await openDrawing(page);
  await expect(top()).toContainText("X 20.000 +0.1/−0.05 mm", { timeout: 60_000 });
  await expect(sheet().locator('g[aria-label^="DETAIL B"]')).toBeVisible();
  expect((await aiSnapshot(page)).result?.meshes[0].geometryAssertions?.volume)
    .toBe(before.result?.meshes[0].geometryAssertions?.volume);
});

test("clicks native hole and pocket geometry for associative drawing dimensions, and repairs lost sources", async ({ page }, info) => {
  const fixture = JSON.parse(await readFile("src/persistence/fixtures/schema-v31.pcaddoc", "utf8"));
  await page.goto("/");
  await page.locator('input[type="file"]').first().setInputFiles({
    name: "undimensioned-part.pcaddoc", mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ ...fixture, shopDrawingLayouts: undefined })),
  });
  await expect(page.getByRole("banner").getByText(fixture.name, { exact: true })).toBeVisible();
  await expect.poll(async () => (await aiSnapshot(page)).status).toBe("succeeded");
  const before = await aiSnapshot(page);
  expect(before.result!.meshes[0].geometryAssertions?.volume).toBeCloseTo(1000 - 48 - 10 * Math.PI, 5);

  let dialog = await openDrawing(page);
  const sheet = () => dialog.locator(".drawing-paper > div > svg");
  const adding = async (kind: string, view = "top") => {
    await dialog.getByRole("button", { name: "Add feature dimension", exact: true }).click();
    await dialog.getByLabel("Feature dimension type").selectOption(kind);
    await dialog.getByLabel("Feature dimension view").selectOption(view);
  };
  await adding("hole-location");
  await dialog.getByRole("button", { name: "Select Datum bores center 1", exact: true }).click();
  await expect(sheet()).toContainText("X from min X 2.000 mm");
  await adding("hole-spacing");
  const first = dialog.getByRole("button", { name: "Select Datum bores center 1", exact: true });
  await first.press("Enter");
  await expect(first).toHaveAttribute("aria-pressed", "true");
  await dialog.getByRole("button", { name: "Select Datum bores center 2", exact: true }).click();
  await expect(sheet()).toContainText("Center spacing 14.000 mm");
  await adding("pocket-width");
  await dialog.getByRole("button", { name: "Select Datum pocket floor edge 1", exact: true }).click();
  await expect(sheet()).toContainText("Pocket width 6.000 mm");
  await adding("pocket-depth", "front");
  await dialog.getByRole("button", { name: "Select Datum pocket depth", exact: true }).click();
  await expect(sheet()).toContainText("Pocket depth 2.000 mm");
  await dialog.getByText("Feature dimensions (4)", { exact: true }).click();
  await dialog.getByLabel(/Pocket depth.*upper tolerance/).fill("0.1");
  await dialog.getByLabel(/Pocket depth.*lower tolerance/).fill("0.05");
  await expect(sheet()).toContainText("Pocket depth 2.000 +0.1/−0.05 mm");

  for (const format of ["SVG", "PDF", "DXF"]) {
    const payload = page.waitForEvent("download");
    await dialog.getByRole("button", { name: `Download drawing ${format}`, exact: true }).click();
    const path = info.outputPath(`feature-dimensions.${format.toLowerCase()}`);
    await (await payload).saveAs(path);
    const data = await readFile(path, "utf8");
    expect(data).toContain("Center spacing 14.000 mm");
    expect(data).toContain("Pocket width 6.000 mm");
    expect(data).toContain("Pocket depth 2.000 +0.1/");
  }
  expect((await aiSnapshot(page)).document).toEqual(before.document);
  await dialog.getByRole("button", { name: "Save drawing layout" }).click();
  await expect.poll(async () => (await aiSnapshot(page)).past).toBe(before.past + 1);
  await dialog.getByRole("button", { name: "Close shop drawing" }).click();
  const projectDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save project", exact: true }).click();
  const saved = info.outputPath("feature-dimensions.pcaddoc");
  await (await projectDownload).saveAs(saved);
  await page.locator('input[type="file"]').first().setInputFiles(saved);
  await expect.poll(async () => (await aiSnapshot(page)).session).toBeGreaterThan(before.session);
  await expect.poll(async () => (await aiSnapshot(page)).status).toBe("succeeded");
  dialog = await openDrawing(page);
  await expect(sheet()).toContainText("Pocket depth 2.000 +0.1/−0.05 mm");
  await dialog.getByRole("button", { name: "Close shop drawing" }).click();

  const session = (await aiSnapshot(page)).session;
  for (const [parameterId, expression] of [["second_hole_x-parameter", "17mm"], ["pocket_depth-parameter", "3mm"], ["pocket_wall_x-parameter", "13mm"]]) {
    const result = await page.evaluate(({ session, parameterId, expression }) =>
      window.plaincadCommands.execute({ command: "parameter.update", session, arguments: { parameterId, patch: { expression } } }),
    { session, parameterId, expression });
    expect(result.ok).toBe(true);
  }
  await expect.poll(async () => (await aiSnapshot(page)).status).toBe("succeeded");
  expect((await aiSnapshot(page)).result!.meshes[0].geometryAssertions?.volume).toBeCloseTo(1000 - 84 - 10 * Math.PI, 5);
  dialog = await openDrawing(page);
  await expect(sheet()).toContainText("Center spacing 15.000 mm");
  await expect(sheet()).toContainText("Pocket width 7.000 mm");
  await expect(sheet()).toContainText("Pocket depth 3.000 +0.1/−0.05 mm");
  await dialog.getByRole("button", { name: "Close shop drawing" }).click();

  const suppressed = await page.evaluate(async session => {
    const selected = await window.plaincadCommands.execute({ command: "selection.set", session, arguments: { kind: "feature", id: "pocket" } });
    if (!selected.ok) return selected;
    return window.plaincadCommands.execute({ command: "feature.suppress", session });
  }, session);
  expect(suppressed.ok).toBe(true);
  await expect.poll(async () => (await aiSnapshot(page)).status).toBe("succeeded");
  dialog = await openDrawing(page);
  await expect(dialog.getByRole("alert").filter({ hasText: "saved dimension source is lost" })).toHaveCount(2);
  await expect(dialog.getByRole("button", { name: "Download drawing PDF" })).toBeDisabled();
  await expect(dialog.getByRole("button", { name: "Save drawing layout" })).toBeDisabled();
  await dialog.getByRole("button", { name: /Remove Pocket width/ }).click();
  await dialog.getByRole("button", { name: /Remove Pocket depth/ }).click();
  await expect(dialog.getByRole("button", { name: "Download drawing PDF" })).toBeEnabled();
});
