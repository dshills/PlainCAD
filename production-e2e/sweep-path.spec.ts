import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import type { CadDocument } from "../src/cad/document/schema";
import { expectedGeometrySource } from "../e2e/expectedGeometrySource";

test("built app reopens a saved connected Sweep with a valid native solid and exact volume", async ({ page }) => {
  test.skip(expectedGeometrySource !== "plainsolid", "Connected Sweep requires PlainSolid");
  const source = "src/persistence/fixtures/schema-v32.pcaddoc";
  const project = JSON.parse(await readFile(source, "utf8")) as CadDocument;
  const response = await page.goto("/");
  expect(response?.headers()["content-security-policy"]).toContain("worker-src");
  await page.locator('input[type="file"]').first().setInputFiles(source);
  await expect(page.getByRole("textbox", { name: "Project name", exact: true })).toHaveValue(project.name);
  const result = await page.evaluate(async () => {
    const current = await window.plaincadCommands.execute({ command: "runtime.snapshot" });
    if (!current.ok) throw new Error(current.error.message);
    const { session } = current.value as { session: number };
    return window.plaincadCommands.execute({ command: "runtime.awaitNative", session });
  });
  expect(result).toMatchObject({ ok: true, value: { rebuild: { native: true, bodies: [{
    id: `body:${project.features[0].id}`,
    assertions: { valid: true, solidCount: 1, volume: expect.closeTo(9 * Math.PI * (40 + 10 * Math.PI), 6) },
  }] } } });
});
