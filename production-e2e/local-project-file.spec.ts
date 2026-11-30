import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import type { CadDocument } from "../src/cad/document/schema";

test.use({ storageState: { cookies: [], origins: [] } });

async function fileMenu(page: Page, action: string) {
  await page.getByText("File", { exact: true }).click();
  await page.getByRole("button", { name: action, exact: true }).click();
}

async function readLocalFile(page: Page, name: string) {
  return page.evaluate(async name => {
    const directory = await navigator.storage.getDirectory();
    const handle = await directory.getFileHandle(name);
    return (await handle.getFile()).text();
  }, name);
}

async function writeLocalFile(page: Page, name: string, text: string) {
  await page.evaluate(async ({ name, text }) => {
    const directory = await navigator.storage.getDirectory();
    const handle = await directory.getFileHandle(name, { create: true });
    const stream = await handle.createWritable();
    await stream.write(text);
    await stream.close();
  }, { name, text });
}

async function setWidth(page: Page, expression: string) {
  expect(await page.evaluate(async expression => {
    const current = await window.plaincadCommands.execute({ command: "runtime.snapshot" });
    if (!current.ok) return current;
    const { session, document } = current.value as unknown as { session: number; document: CadDocument };
    return window.plaincadCommands.execute({ command: "parameter.update", session, arguments: {
      parameterId: document.parameters.width.id, patch: { expression },
    } });
  }, expression)).toMatchObject({ ok: true });
}

async function savedSession(page: Page) {
  return page.evaluate(async () => {
    const current = await window.plaincadCommands.execute({ command: "runtime.snapshot" });
    if (!current.ok) throw new Error(current.error.message);
    const { session, document } = current.value as unknown as { session: number; document: CadDocument };
    return { session, expression: document.parameters.width.expression };
  });
}

test("Open and Save reuse a local project file, and Save As preserves an externally edited file", async ({ page }, info) => {
  const fixture = await readFile("src/persistence/fixtures/schema-v16.pcaddoc", "utf8");
  await page.addInitScript(() => {
    // Headless Chromium cannot select an OS file through the platform picker.
    // Substitute origin-private handles; reads and writable streams stay native.
    async function handle(name: string, create = false) {
      const directory = await navigator.storage.getDirectory();
      const file = await directory.getFileHandle(name, { create });
      Object.defineProperty(file, "requestPermission", { value: async () => "granted" });
      return file;
    }
    Object.assign(window, {
      showOpenFilePicker: async () => [await handle("fixtures.pcaddoc")],
      showSaveFilePicker: () => handle("second-copy.pcaddoc", true),
    });
  });
  await page.goto("/");
  await writeLocalFile(page, "fixtures.pcaddoc", fixture);
  await fileMenu(page, "Open project");
  const status = page.locator(".project-file-status");
  await expect(status).toHaveText("fixtures.pcaddoc · Saved");
  await expect(page.locator(".rebuild-pill")).toHaveText("succeeded");

  await setWidth(page, "24mm");
  await expect(status).toHaveText("fixtures.pcaddoc · Unsaved changes");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(status).toHaveText("fixtures.pcaddoc · Saved");
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(status).toHaveText("fixtures.pcaddoc · Unsaved changes");

  await page.getByRole("button", { name: "Save project", exact: true }).click();
  await expect(status).toHaveText("fixtures.pcaddoc · Saved");
  expect(JSON.parse(await readLocalFile(page, "fixtures.pcaddoc")).parameters.width.expression).toBe("24mm");

  await setWidth(page, "25mm");
  const beforeReopen = await savedSession(page);
  await fileMenu(page, "Open project");
  const replacement = page.getByRole("dialog", { name: "Open dropped project" });
  await replacement.getByRole("button", { name: "Save current and open" }).click();
  await expect(replacement).toBeHidden();
  await expect(status).toHaveText("fixtures.pcaddoc · Saved");
  expect(await savedSession(page)).toEqual(beforeReopen);
  const written = await readLocalFile(page, "fixtures.pcaddoc");
  expect(JSON.parse(written).parameters.width.expression).toBe("25mm");

  const external = written.replace('"25mm"', '"26mm"');
  expect(external).not.toBe(written);
  await writeLocalFile(page, "fixtures.pcaddoc", external);
  await setWidth(page, "28mm");
  expect(await page.evaluate(async () => {
    const current = await window.plaincadCommands.execute({ command: "runtime.snapshot" });
    if (!current.ok) return current;
    const { session } = current.value as { session: number };
    return window.plaincadCommands.execute({ command: "file.saveProject", session });
  }))
    .toMatchObject({ ok: false, error: { message: expect.stringContaining("changed outside PlainCAD") } });
  await expect(page.getByText(/fixtures\.pcaddoc changed outside PlainCAD/)).toBeVisible();
  await expect(status).toHaveText("fixtures.pcaddoc · Unsaved changes");
  expect(await readLocalFile(page, "fixtures.pcaddoc")).toBe(external);

  const download = page.waitForEvent("download");
  await fileMenu(page, "Download editable copy");
  const downloaded = info.outputPath("portable.pcaddoc");
  await (await download).saveAs(downloaded);
  expect(JSON.parse(await readFile(downloaded, "utf8")).parameters.width.expression).toBe("28mm");
  await expect(status).toHaveText("fixtures.pcaddoc · Unsaved changes");

  await fileMenu(page, "Save As…");
  await expect(status).toHaveText("second-copy.pcaddoc · Saved");
  expect(JSON.parse(await readLocalFile(page, "second-copy.pcaddoc")).parameters.width.expression).toBe("28mm");
  expect(await readLocalFile(page, "fixtures.pcaddoc")).toBe(external);
});
