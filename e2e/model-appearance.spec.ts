import { expect, test, type Page } from "@playwright/test";
import { aiSnapshot } from "./aiAcceptanceHelpers";
import { inspectPngDownload } from "./pngDownload";
import type { ViewerSnapshot } from "../src/viewer/viewerDiagnostics";

async function viewer(page: Page): Promise<ViewerSnapshot> {
  return page.evaluate(async () => {
    const path = "/src/viewer/viewerDiagnostics.ts";
    return (await import(path)).inspectViewer();
  });
}

test("default Model uses component finishes and fine curves at fit, preserves native data, and sleeps after orbit", async ({ page }, info) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/");
  await page.locator('input[type="file"]').first().setInputFiles("docs/examples/33-linear-stage.pcaddoc");
  await expect(async () => {
    const state = await aiSnapshot(page), view = await viewer(page);
    expect(state.status).toBe("succeeded");
    expect(state.result!.meshes).toHaveLength(30);
    expect(view.displayDetail?.status).toBe("ready");
    expect(view.studioLighting).toMatchObject({ environment: "softbox", ready: true, toneMapped: true });
    expect(view.presentation).toMatchObject({ mode: "model", gridVisible: true, axesVisible: true, lights: 2 });
    expect(view.performance).toMatchObject({ scheduled: false, moving: false, showModelEdges: true });
  }).toPass({ timeout: 45000 });
  const original = await aiSnapshot(page), fitted = await viewer(page);
  const volume = original.result!.meshes.reduce((sum, mesh) => sum + mesh.geometryAssertions!.volume, 0);
  expect(volume).toBeCloseTo(280650.468161, 3);
  expect(fitted.displayDetail!.triangles).toBeGreaterThan(original.result!.meshes.reduce((sum, mesh) => sum + mesh.indices.length / 3, 0));
  expect(fitted.meshes.map(mesh => mesh.appearance?.color)).toEqual(expect.arrayContaining(["426991", "b9c4cf", "c9a261", "343945"]));
  const canvas = page.locator(".viewer-canvas canvas").first();
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + box.width * .55, box.y + box.height * .5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * .65, box.y + box.height * .55, { steps: 5 });
  await expect.poll(async () => (await viewer(page)).performance?.moving).toBe(true);
  await page.mouse.up();
  await expect(async () => {
    const view = await viewer(page);
    expect(view.performance).toMatchObject({ moving: false, scheduled: false, showModelEdges: true });
    expect(view.displayDetail).toEqual(fitted.displayDetail);
  }).toPass();
  const idle = await viewer(page);
  await page.waitForTimeout(350);
  expect((await viewer(page)).performance?.frameCount).toBe(idle.performance?.frameCount);
  const download = page.waitForEvent("download");
  await page.evaluate(async () => {
    const api = window.plaincadCommands;
    const snapshot = await api.execute({ command: "runtime.snapshot" });
    if (!snapshot.ok) throw new Error(snapshot.error.message);
    const session = (snapshot.value as { session: number }).session;
    const exported = await api.execute({ command: "file.exportProjectPng", session });
    if (!exported.ok) throw new Error(exported.error.message);
  });
  await inspectPngDownload(page, await download, info.outputPath("default-model-stage.png"));
  const after = await aiSnapshot(page);
  expect(after.document).toEqual(original.document);
  expect(after.result).toEqual(original.result);
  expect(after.past).toBe(original.past);
  expect((await viewer(page)).meshes.map(mesh => mesh.geometryId)).toEqual(fitted.meshes.map(mesh => mesh.geometryId));
  await page.screenshot({ path: info.outputPath("default-model-stage-workspace.png") });
  expect(errors).toEqual([]);
});

test("cold Model PNG waits for its lighting environment before exporting", async ({ page }, info) => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route(url => url.pathname.endsWith("/studioEnvironment.ts"), async route => {
    await gate;
    await route.continue();
  });
  try {
    await page.goto("/");
    await page.getByRole("button", { name: "Load parametric box template", exact: true }).click();
    await expect(page.locator(".rebuild-pill")).toHaveText("succeeded");
    await expect(page.locator(".viewer-render-status")).toHaveText("Preparing model lighting…");
    // Keep lighting as the only outstanding dependency; detail cannot mask a
    // missing lighting await in PNG capture.
    await expect.poll(async () => (await viewer(page)).displayDetail?.status).toMatch(/ready|unavailable/);
    let completed = false;
    const download = page.waitForEvent("download").then(value => { completed = true; return value; });
    const exporting = page.evaluate(async () => {
      const path = "/src/ui/commands/commandRegistry.ts";
      await (await import(path)).runCommand("file.exportProjectPng", {});
    });
    await expect.poll(() => page.evaluate(async () => {
      const path = "/src/state/useCadStore.ts";
      return (await import(path)).useCadStore.getState().fileBusy;
    })).toBe(true);
    await page.waitForTimeout(200);
    expect(completed).toBe(false);
    release();
    await exporting;
    await inspectPngDownload(page, await download, info.outputPath("cold-model-lighting.png"));
    expect((await viewer(page)).studioLighting).toMatchObject({ ready: true, toneMapped: true });
  } finally { release(); }
});
