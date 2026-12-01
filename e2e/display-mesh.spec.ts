import { expect, test, type Page } from "@playwright/test";
import type { ViewerSnapshot } from "../src/viewer/viewerDiagnostics";
import { inspectPngDownload } from "./pngDownload";
import { aiSnapshot } from "./aiAcceptanceHelpers";

const orbitFile = "docs/examples/orbit-drive-housing.pcaddoc";
const leadFile = "docs/examples/11-trapezoidal-lead-screw.pcaddoc";

function view(page: Page): Promise<ViewerSnapshot> {
  return page.evaluate(async () => {
    const modulePath = "/src/viewer/viewerDiagnostics.ts";
    return (await import(modulePath)).inspectViewer();
  });
}

function detailStatus(page: Page) {
  return page.evaluate(async () => {
    const modulePath = "/src/viewer/viewerDiagnostics.ts";
    const frame: ViewerSnapshot | undefined = (await import(modulePath)).inspectViewer();
    return frame?.displayDetail?.status;
  });
}

test("fitted and zoomed native display reuse fine triangles without replacing pick geometry or issuing another rebuild", async ({ page }, info) => {
  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles(orbitFile);
  await expect(page.locator(".rebuild-pill")).toHaveText("succeeded");
  await expect.poll(async () => (await view(page))?.meshes.length).toBe(1);
  const accepted = await aiSnapshot(page);
  await expect.poll(() => detailStatus(page), { timeout: 25000 }).toBe("ready");
  await expect.poll(async () => {
    const frame = await view(page);
    return frame.performance?.triangles === frame.displayDetail?.triangles;
  }).toBe(true);
  const first = await view(page);
  expect(first.displayDetail!.triangles).toBeGreaterThan(first.meshes[0].indices.length / 3);
  const canvas = page.getByLabel("3D modeling canvas", { exact: true });
  await canvas.hover();
  await page.mouse.wheel(0, -1300);
  await expect.poll(() => detailStatus(page), { timeout: 25000 }).toBe("ready");
  await expect.poll(async () => {
    const frame = await view(page);
    return frame.performance?.triangles === frame.displayDetail?.triangles;
  }).toBe(true);
  const sharp = await view(page);
  expect(sharp.displayDetail).toEqual(first.displayDetail);
  expect(sharp.performance!.triangles).toBe(sharp.displayDetail!.triangles);
  expect(sharp.meshes[0].geometryId).toBe(first.meshes[0].geometryId);
  expect(sharp.meshes[0].positions).toEqual(first.meshes[0].positions);
  expect((await aiSnapshot(page)).result).toEqual(accepted.result);

  const download = page.waitForEvent("download");
  await page.evaluate(async () => {
    const api = window.plaincadCommands;
    const snapshot = await api.execute({ command: "runtime.snapshot" });
    if (!snapshot.ok) throw new Error(snapshot.error.message);
    const saved = await api.execute({ command: "file.exportProjectPng", session: (snapshot.value as { session: number }).session });
    if (!saved.ok) throw new Error(saved.error.message);
  });
  await inspectPngDownload(page, await download, info.outputPath("orbit-close-up.png"));
  expect((await view(page)).meshes[0].geometryId).toBe(first.meshes[0].geometryId);

  await page.locator('input[type="file"]').setInputFiles(leadFile);
  await expect.poll(async () => (await aiSnapshot(page)).document.name).toBe("Trapezoidal lead screw and nut");
  await expect(page.locator(".rebuild-pill")).toHaveText("succeeded", { timeout: 40000 });
  await expect.poll(async () => (await view(page))?.meshes.length).toBe(2);
  // This cold helical refinement includes two native bodies. Allow the worker
  // its bounded deadline and give the next rendered frame time to settle.
  await expect.poll(() => detailStatus(page), { timeout: 50000 }).toBe("ready");
  await expect.poll(async () => {
    const frame = await view(page);
    return frame.performance?.triangles === frame.displayDetail?.triangles;
  }).toBe(true);
  const replaced = await view(page), current = await aiSnapshot(page);
  expect(replaced.meshes.map(mesh => mesh.bodyId)).toEqual(current.result!.meshes.map(mesh => mesh.bodyId));
  expect(replaced.meshes.every(mesh => mesh.geometryId !== first.meshes[0].geometryId)).toBe(true);
});
