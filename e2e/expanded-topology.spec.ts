import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import type { JsonValue } from "../src/commands/registry";
import type { CadDocument } from "../src/cad/document/schema";
import { stepCommand } from "./stepImportAcceptance";

async function command(page: Page, commandId: string, args: Record<string, JsonValue> = {}) {
  const result = await stepCommand(page, { command: commandId, arguments: args });
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

interface NativeSnapshot {
  document: CadDocument;
  rebuild: {
    native: boolean;
    bodies: { id: string; assertions: { valid: boolean; solidCount: number; volume: number } }[];
    faces: { id: string; featureId: string }[];
  };
}

async function native(page: Page) {
  const snapshot = await command(page, "runtime.awaitNative") as unknown as NativeSnapshot;
  expect(snapshot.rebuild.native).toBe(true);
  expect(snapshot.rebuild.bodies).toHaveLength(1);
  expect(snapshot.rebuild.bodies[0].assertions).toMatchObject({ valid: true, solidCount: 1 });
  return snapshot;
}

test("revise a revolved part while keeping a feature-owned sketch on its end face", async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => Boolean(window.plaincadCommands));
  const parameter = await command(page, "cad.parameter.add", { name: "turn", expression: "90deg", authoredUnit: "deg" }) as { id: string };
  const section = await command(page, "cad.sketch.create", { name: "Meridian", plane: "XY" }) as { id: string };
  await command(page, "cad.sketch.rectangle", { sketchId: section.id, width: "8mm", height: "10mm" });
  const revolve = await command(page, "cad.feature.revolve", { sketchId: section.id, axis: "Y", angle: "turn", name: "Sector" }) as { id: string };
  const original = await native(page);
  expect(original.rebuild.bodies[0].assertions.volume).toBeCloseTo(160 * Math.PI, 5);
  const stableFaceId = `revolve:${revolve.id}:end`;
  expect(original.rebuild.faces).toContainEqual(expect.objectContaining({ id: stableFaceId }));
  const sketch = await command(page, "cad.sketch.createOnFace", { featureId: revolve.id, stableFaceId, name: "End face sketch" }) as { id: string };
  await command(page, "cad.parameter.update", { parameterId: parameter.id, expression: "120deg" });
  const edited = await native(page);
  expect(edited.rebuild.bodies[0].assertions.volume).toBeCloseTo(640 * Math.PI / 3, 5);
  expect(edited.document.sketches[sketch.id].plane).toMatchObject({ featureId: revolve.id, stableFaceId });
  expect(edited.rebuild.faces).toContainEqual(expect.objectContaining({ id: stableFaceId }));
  await command(page, "cad.parameter.update", { parameterId: parameter.id, expression: "360deg" });
  await expect(page.locator(".rebuild-pill")).toHaveText("failed");
  await expect(page.getByText(/Revolved face was lost|named face no longer exists/).first()).toBeVisible();
  await command(page, "history.undo");
  expect((await native(page)).document.sketches[sketch.id].plane).toMatchObject({ stableFaceId });
});

test("native planar STEP faces support new sketches and a portable rebuild", async ({ page }, info) => {
  await page.goto("/");
  await page.waitForFunction(() => Boolean(window.plaincadCommands));
  const text = await readFile("src/persistence/fixtures/schema-v21.pcaddoc", "utf8");
  await command(page, "document.import", { text });
  const before = await native(page);
  const owner = before.document.features[0];
  const face = before.rebuild.faces.find(face => face.featureId === owner.id);
  expect(face?.id).toContain(`stepImport:${owner.id}:plane:`);
  const sketch = await command(page, "cad.sketch.createOnFace", { featureId: owner.id, stableFaceId: face!.id, name: "Imported face sketch" }) as { id: string };
  const download = page.waitForEvent("download");
  await command(page, "file.saveProject");
  const path = info.outputPath("step-face-sketch.pcaddoc");
  await (await download).saveAs(path);
  await command(page, "file.openProject", { file: { name: "step-face-sketch.pcaddoc", text: await readFile(path, "utf8") } });
  const reopened = await native(page);
  expect(reopened.document.sketches[sketch.id].plane).toMatchObject({ featureId: owner.id, stableFaceId: face!.id });
  expect(reopened.rebuild.bodies).toEqual(before.rebuild.bodies);
});
