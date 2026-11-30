import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
test("built native shop drawing exports current dimensions and bore callouts under CSP", async ({ page }, info) => {
  const errors: string[] = [], violations: string[] = []; page.on("pageerror", error => errors.push(error.message));
  await page.exposeFunction("drawingCspViolation", (directive: string) => violations.push(directive)); await page.addInitScript(() => document.addEventListener("securitypolicyviolation", event => { void (window as unknown as { drawingCspViolation: (directive: string) => Promise<void> }).drawingCspViolation(event.violatedDirective); }));
  await page.goto("/"); await page.locator('input[type="file"]').first().setInputFiles("src/persistence/fixtures/schema-v13.pcaddoc"); await expect(page.locator(".rebuild-pill")).toHaveText("succeeded");
  await page.keyboard.press("ControlOrMeta+k"); const palette = page.getByRole("dialog", { name: "Command Palette", exact: true }); await palette.getByLabel("Filter commands").fill("Shop drawing"); await palette.getByRole("button", { name: /^Shop drawing/ }).click(); const dialog = page.getByRole("dialog", { name: "Shop drawing", exact: true }); await expect(dialog.getByRole("status")).toHaveText("Native drawing ready", { timeout: 60000 });
  const downloading = page.waitForEvent("download"); await dialog.getByRole("button", { name: "Download drawing SVG" }).click(); const path = info.outputPath("native-drawing.svg"); await (await downloading).saveAs(path); const svg = await readFile(path, "utf8"); expect(svg).toContain("X 20.000 mm"); expect(svg).toContain("Z 5.000 mm"); expect(svg).toContain("Ø2.000 mm"); expect(svg).toContain('fill-rule="evenodd"'); expect(svg).not.toContain("<script");
  const pdfDownload = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Download drawing PDF" }).click();
  const pdfPath = info.outputPath("native-drawing.pdf");
  await (await pdfDownload).saveAs(pdfPath);
  expect(await readFile(pdfPath, "utf8")).toContain("%PDF-1.4");
  const dxfDownload = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Download drawing DXF" }).click();
  const dxfPath = info.outputPath("native-drawing.dxf");
  await (await dxfDownload).saveAs(dxfPath);
  expect(await readFile(dxfPath, "utf8")).toContain("$INSUNITS\r\n70\r\n4");
  expect(errors).toEqual([]); expect(violations).toEqual([]);
});

test("built drawing restores native feature annotations and can pick geometry under CSP", async ({ page }, info) => {
  const violations: string[] = [];
  await page.exposeFunction("featureDrawingViolation", (directive: string) => violations.push(directive));
  await page.addInitScript(() => document.addEventListener("securitypolicyviolation", event => {
    void (window as unknown as { featureDrawingViolation: (directive: string) => Promise<void> }).featureDrawingViolation(event.violatedDirective);
  }));
  await page.goto("/");
  await page.locator('input[type="file"]').first().setInputFiles("src/persistence/fixtures/schema-v31.pcaddoc");
  await expect(page.getByRole("banner").getByText("Schema 31 feature drawing", { exact: true })).toBeVisible();
  await expect(page.locator(".rebuild-pill")).toHaveText("succeeded");
  await page.keyboard.press("ControlOrMeta+k");
  const palette = page.getByRole("dialog", { name: "Command Palette", exact: true });
  await palette.getByLabel("Filter commands").fill("Shop drawing");
  await palette.getByRole("button", { name: /^Shop drawing/ }).click();
  const dialog = page.getByRole("dialog", { name: "Shop drawing", exact: true });
  const sheet = dialog.locator(".drawing-paper > div > svg");
  for (const value of ["X from min X 2.000 mm", "Center spacing 14.000 mm", "Pocket width 6.000 mm", "Pocket depth 2.000 +0.1/−0.05 mm"])
    await expect(sheet).toContainText(value);
  await dialog.getByRole("button", { name: "Add feature dimension", exact: true }).click();
  await dialog.getByRole("button", { name: "Select Datum bores center 2", exact: true }).click();
  await expect(sheet).toContainText("X from min X 16.000 mm");

  const download = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Download drawing DXF" }).click();
  const output = info.outputPath("native-drawing-dimensions.dxf");
  await (await download).saveAs(output);
  expect(await readFile(output, "utf8")).toContain("X from min X 16.000 mm");
  expect(violations).toEqual([]);
});
