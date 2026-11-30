import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import type { CadDocument } from "../src/cad/document/schema";
import { aiSnapshot, stlSignedVolume } from "./aiAcceptanceHelpers";
import { expectedGeometrySource } from "./expectedGeometrySource";
import { applyModeling } from "./modelingWorkflow";

const fixturePath = "src/persistence/fixtures/schema-v30.pcaddoc";
async function ready(page: Page, volume: number, operation: string) {
  await expect(async () => {
    const { status, result } = await aiSnapshot(page);
    expect(status, result?.errors.map(error => error.message).join("\n")).toBe("succeeded");
    expect(result?.meshes).toHaveLength(1);
    const mesh = result!.meshes[0];
    expect(mesh).toMatchObject({ bodyId: "body:stock", geometrySource: "plainsolid", kernelOperation: operation,
      geometryAssertions: { valid: true, solidCount: 1 } });
    expect(mesh.geometryAssertions!.volume).toBeCloseTo(volume, 6);
    for (const [side, bounds] of [["min", [0, 0, 0]], ["max", [40, 30, 10]]] as const)
      bounds.forEach((value, axis) => expect(mesh.bounds[side][axis]).toBeCloseTo(value, 8));
  }).toPass({ timeout: 30000 });
}

const cases = [
  { title: "Fillet", role: "pocketRimEdge", label: "rim", change: -10 * (1 - Math.PI / 4) },
  { title: "Chamfer", role: "pocketFloorEdge", label: "floor", change: 5 },
] as const;
for (const { title, role, label, change } of cases) {
  test(`${title} a verified pocket ${label} edge, rebuild, repair and round-trip native geometry`, async ({ page }, info) => {
    test.skip(expectedGeometrySource !== "plainsolid", "Pocket edge treatments require PlainSolid");
    const raw = JSON.parse(await readFile(fixturePath, "utf8")) as CadDocument;
    const source = { ...raw, features: raw.features.slice(0, 2) };
    await page.goto("/");
    await page.locator('input[type="file"]').setInputFiles({ name: "blind-pocket.pcaddoc", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(source)) });
    await ready(page, 11800, "cut");
    const current = await aiSnapshot(page);
    const edges = current.result!.availablePocketTreatmentEdges!;
    expect(edges).toHaveLength(8);
    const edge = edges.find(item => item.role === role && item.sourceEntityId === "pocket-outline-e0")!;
    await page.getByRole("button", { name: `Use ${title} on geometry`, exact: true }).click();
    const picker = page.getByRole("region", { name: "Choose operation target" });
    await picker.getByRole("button", { name: `Preview on ${edge.label}`, exact: true }).click();
    const draft = page.getByRole("dialog", { name: title, exact: true });
    await expect(draft.getByLabel("Pocket edge", { exact: true })).toHaveValue(edge.id);
    await expect(draft.getByRole("status")).toContainText("Native preview ready");
    expect((await aiSnapshot(page)).past).toBe(current.past);
    await applyModeling(page, title);
    const operation = title.toLowerCase();
    await ready(page, 11800 + change, operation);
    const applied = await aiSnapshot(page);
    const feature = applied.document.features.at(-1)!;
    expect(feature).toMatchObject({ targetEdgeRefs: [{ role, featureId: "pocket", sourceEntityId: edge.sourceEntityId, targetBodyId: "body:stock" }] });
    expect(applied.result!.availablePocketTreatmentEdges?.some(item => item.id === edge.id)).toBe(false);
    expect(applied.past).toBe(current.past + 1);

    const editDepth = await page.evaluate(async ({ session }) => {
      const select = await window.plaincadCommands.execute({ command: "selection.set", session, arguments: { id: "pocket", kind: "feature" } });
      if (!select.ok) return select;
      return window.plaincadCommands.execute({ command: "feature.edit", session });
    }, { session: applied.session });
    expect(editDepth.ok).toBe(true);
    const extrusion = page.getByRole("dialog", { name: "Edit Extrude", exact: true });
    await extrusion.getByLabel("Extrude distance", { exact: true }).fill("3mm");
    await expect(extrusion.getByRole("status")).toContainText("Native preview ready");
    await extrusion.getByRole("button", { name: "Apply extrusion", exact: true }).click();
    await ready(page, 11700 + change, operation);

    const edit = await page.evaluate(async ({ session, id }) => {
      const select = await window.plaincadCommands.execute({ command: "selection.set", session, arguments: { id, kind: "feature" } });
      if (!select.ok) return select;
      return window.plaincadCommands.execute({ command: "feature.edit", session });
    }, { session: applied.session, id: feature.id });
    expect(edit.ok).toBe(true);
    const editor = page.getByRole("dialog", { name: `Edit ${title}`, exact: true });
    await expect(editor.getByLabel("Pocket edge", { exact: true })).toHaveValue(edge.id);
    const size = editor.getByLabel(title === "Fillet" ? "Fillet radius" : "Chamfer distance", { exact: true });
    await size.fill("3mm");
    await expect(editor.getByRole("button", { name: `Apply ${operation}`, exact: true })).toBeDisabled();
    await expect(editor.getByRole("alert")).toContainText("fit within the pocket depth");
    await size.fill("0.5mm");
    await expect(editor.getByRole("status")).toContainText("Native preview ready");
    await editor.getByRole("button", { name: `Apply ${operation}`, exact: true }).click();
    const expected = 11700 + change / 4;
    await ready(page, expected, operation);

    const saving = page.waitForEvent("download");
    await page.getByRole("button", { name: "Save project", exact: true }).click();
    const project = info.outputPath("pocket-edge.pcaddoc");
    await (await saving).saveAs(project);
    const saved = JSON.parse(await readFile(project, "utf8"));
    expect(saved).not.toHaveProperty("availablePocketTreatmentEdges");
    expect(saved.features.at(-1)).toMatchObject({ id: feature.id, targetEdgeRefs: (feature as { targetEdgeRefs: unknown[] }).targetEdgeRefs });
    await page.locator('input[type="file"]').setInputFiles(project);
    await expect.poll(async () => (await aiSnapshot(page)).session).toBeGreaterThan(applied.session);
    await ready(page, expected, operation);

    const downloading = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export STL", exact: true }).click();
    const stl = info.outputPath("pocket-edge.stl");
    await (await downloading).saveAs(stl);
    const volume = stlSignedVolume(await readFile(stl));
    expect(volume).toBeGreaterThan(0);
    expect(Math.abs(volume / expected - 1)).toBeLessThan(2e-4);

    if (role === "pocketFloorEdge") {
      const replacementId = await page.evaluate(async ({ sourceId }) => {
        const storePath = "/src/state/useCadStore.ts", docsPath = "/src/cad/document/CadDocument.ts",
          solvePath = "/src/cad/sketch/SketchSolver.ts", profilePath = "/src/cad/sketch/profileDetection.ts";
        const store = (await import(storePath)).useCadStore.getState(), docs = await import(docsPath);
        const document = store.history.present, cut = document.features.find((item: { id: string }) => item.id === "pocket");
        const sketch = document.sketches[cut.sketchId], { [sourceId]: old, ...other } = sketch.entities;
        const id = sourceId + "-replacement", replacement = { ...sketch, entities: { ...other, [id]: { ...old, id } } };
        const solved = (await import(solvePath)).solveSketch(replacement, {});
        const profileId = (await import(profilePath)).detectProfiles(solved).profiles[0].id;
        // Simulate replacing the profile line with newly drawn geometry at
        // identical coordinates. The old association must still fail.
        store.updateDocument((current: CadDocument) => docs.upsertFeature(
          docs.upsertSketch(current, replacement), { ...cut, profileId },
        ));
        return id;
      }, { sourceId: edge.sourceEntityId });
      await expect.poll(async () => (await aiSnapshot(page)).status).toBe("failed");
      const broken = await aiSnapshot(page);
      expect(broken.result?.errors).toEqual(expect.arrayContaining([
        expect.objectContaining({ sourceId: feature.id, message: expect.stringMatching(/source entity was not found/) }),
      ]));
      const repair = await page.evaluate(async ({ session, id }) => {
        const select = await window.plaincadCommands.execute({ command: "selection.set", session, arguments: { id, kind: "feature" } });
        if (!select.ok) return select;
        return window.plaincadCommands.execute({ command: "feature.edit", session });
      }, { session: broken.session, id: feature.id });
      expect(repair.ok).toBe(true);
      await expect(editor.getByRole("option", { name: "Lost pocket edge — reselect" })).toHaveCount(1);
      const value = `pocket-edge:${JSON.stringify(["pocket", role, replacementId])}`;
      await editor.getByLabel("Pocket edge", { exact: true }).selectOption(value);
      await expect(editor.getByRole("status")).toContainText("Native preview ready");
      await editor.getByRole("button", { name: `Apply ${operation}`, exact: true }).click();
      await ready(page, expected, operation);
      expect((await aiSnapshot(page)).document.features.at(-1)).toMatchObject({ id: feature.id,
        targetEdgeRefs: [{ sourceEntityId: replacementId, stableHint: value }] });
    }
  });
}
