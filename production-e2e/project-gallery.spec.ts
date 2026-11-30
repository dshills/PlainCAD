import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";

test.use({ storageState: { cookies: [], origins: [] } });
test("built gallery serves native assets, previews under CSP, opens an editable example and downloads its actual model PNG", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(() => { (window as unknown as { violations: string[] }).violations = []; document.addEventListener("securitypolicyviolation", event => (window as unknown as { violations: string[] }).violations.push(`${event.violatedDirective}:${event.blockedURI}`)); });
  await page.goto("/"); await expect(page.locator(".rebuild-pill")).toHaveText("succeeded");
  await page.getByText("File", { exact: true }).click(); await page.getByRole("button", { name: "Project gallery", exact: true }).click();
  const gallery = page.getByRole("dialog", { name: "Project gallery", exact: true });
  await expect(gallery.getByRole("img")).toHaveCount(42);
  await expect(gallery.getByRole("button", { name: /^Open /, disabled: false })).toHaveCount(42);
  await gallery.getByLabel("Find a project").fill("Cable guide mount");
  const cover = gallery.getByRole("img", { name: "Cable guide mount actual native CAD geometry", exact: true });
  await expect.poll(() => cover.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(100);
  await gallery.getByLabel("Live native previews").check();
  await gallery.getByRole("button", { name: "Preview Cable guide mount", exact: true }).focus();
  const canvas = gallery.getByLabel("Native rotating preview of Cable guide mount");
  await expect(canvas).toBeVisible({ timeout: 40000 });
  const frame = await canvas.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
  await expect(async () => expect(await canvas.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL())).not.toBe(frame)).toPass();
  await gallery.getByRole("button", { name: "Open Cable guide mount", exact: true }).click();
  await expect(gallery).toBeHidden();
  await expect(page.locator(".rebuild-pill")).toHaveText("succeeded");
  await expect(page.getByText("Cable guide mount", { exact: true }).first()).toBeVisible();
  await page.getByText("File", { exact: true }).click();
  const downloaded = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download project view PNG", exact: true }).click();
  const download = await downloaded;
  const path = await download.path(); if (!path) throw new Error("Project PNG download was unavailable.");
  const bytes = await readFile(path); expect(bytes.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])); expect(bytes.length).toBeGreaterThan(1000);
  expect(await page.evaluate(() => (window as unknown as { violations: string[] }).violations)).toEqual([]);
  expect(errors).toEqual([]);
});

test("compact gallery filters open the sample rack and its suggested edit rebuilds the native spacing", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".rebuild-pill")).toHaveText("succeeded");
  await page.getByText("File", { exact: true }).click();
  await page.getByRole("button", { name: "Project gallery", exact: true }).click();
  await page.setViewportSize({ width: 390, height: 800 });
  const gallery = page.getByRole("dialog", { name: "Project gallery", exact: true });
  await gallery.getByLabel("Collection").selectOption("Shop tools");
  await gallery.getByLabel("Difficulty").selectOption("Advanced");
  await gallery.getByLabel("Find a project").fill("rack_clearance");
  await expect(gallery.getByRole("img")).toHaveCount(1);
  await expect(gallery.getByText("1 of 42 examples")).toBeVisible();
  expect(await gallery.evaluate(element => element.scrollWidth)).toBeLessThanOrEqual(
    await gallery.evaluate(element => element.clientWidth),
  );
  await gallery.getByRole("button", { name: "Open Eight-position sample rack" }).click();
  await expect(gallery).toBeHidden();
  await expect(page.locator(".project-title")).toHaveText("Eight-position sample rack");
  const geometry = await page.evaluate(async () => {
    const commands = window.plaincadCommands;
    const snapshot = await commands.execute({ command: "runtime.snapshot" });
    if (!snapshot.ok) throw new Error(snapshot.error.message);
    const { session, document } = snapshot.value as { session: number; document: { parameters: Record<string, { id: string }> } };
    async function readGeometry() {
      const receipt = await commands.execute({ command: "runtime.awaitNative", session });
      if (!receipt.ok) throw new Error(receipt.error.message);
      const { rebuild } = receipt.value as { rebuild: { bodies: Array<{
        bounds: { max: [number, number, number] };
        assertions: { valid: boolean; solidCount: number; volume: number };
      }> } };
      return {
        solidCounts: rebuild.bodies.map(body => body.assertions.solidCount),
        height: Math.max(...rebuild.bodies.map(body => body.bounds.max[2])),
        volume: rebuild.bodies.reduce((sum, body) => sum + body.assertions.volume, 0),
      };
    }
    const original = await readGeometry();
    const update = await commands.execute({
      command: "parameter.update", session,
      arguments: { parameterId: document.parameters.rack_clearance.id, patch: { expression: "36mm" } },
    });
    if (!update.ok) throw new Error(update.error.message);
    return { original, edited: await readGeometry() };
  });
  expect(geometry.original.solidCounts).toEqual([1, 1, 1, 1, 1, 1]);
  expect(geometry.edited.solidCounts).toEqual(geometry.original.solidCounts);
  expect(geometry.original.height).toBeCloseTo(37, 5);
  expect(geometry.edited.height).toBeCloseTo(45, 5);
  expect(geometry.edited.volume - geometry.original.volume).toBeCloseTo(4 * Math.PI * 3 ** 2 * 8, 4);
});

const { projects: originalExamples } = JSON.parse(
  await readFile(new URL("../docs/examples/VALIDATION.json", import.meta.url), "utf8"),
) as {
  projects: Array<{
    order: number;
    name: string;
    parameter: string;
    original: number;
    edited: number;
    native: { bodies: Array<{ bodyId: string; volume: number }> };
    parameterEdit: { totalVolumeMm3: number };
  }>;
};

for (const example of originalExamples.filter(({ order }) => [3, 5, 6, 7, 8, 9].includes(order))) {
  test(`gallery opens and rebuilds ${example.name} after its suggested edit`, async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".rebuild-pill")).toHaveText("succeeded");
    await page.getByText("File", { exact: true }).click();
    await page.getByRole("button", { name: "Project gallery", exact: true }).click();
    const gallery = page.getByRole("dialog", { name: "Project gallery", exact: true });
    await gallery.getByLabel("Find a project").fill(example.name);
    await expect(gallery.getByText(`changing ${example.parameter} from ${example.original} to ${example.edited} mm`)).toBeVisible();
    await gallery.getByRole("button", { name: `Open ${example.name}`, exact: true }).click();
    await expect(gallery).toBeHidden();
    await expect(page.locator(".project-title")).toHaveText(example.name);

    const { original, edited } = await page.evaluate(async ({ parameter, edited }) => {
      const commands = window.plaincadCommands;
      const snapshot = await commands.execute({ command: "runtime.snapshot" });
      if (!snapshot.ok) throw new Error(snapshot.error.message);
      const { session, document } = snapshot.value as { session: number; document: { parameters: Record<string, { id: string }> } };
      async function readBodies() {
        const result = await commands.execute({ command: "runtime.awaitNative", session, arguments: { timeoutMs: 45000 } });
        if (!result.ok) throw new Error(result.error.message);
        const { rebuild } = result.value as { rebuild: { bodies: Array<{
          id: string;
          bounds: { min: number[]; max: number[] };
          assertions: { valid: boolean; solidCount: number; volume: number };
        }> } };
        return rebuild.bodies;
      }
      const original = await readBodies();
      const update = await commands.execute({
        command: "parameter.update", session,
        arguments: { parameterId: document.parameters[parameter].id, patch: { expression: `${edited}mm` } },
      });
      if (!update.ok) throw new Error(update.error.message);
      return { original, edited: await readBodies() };
    }, { parameter: example.parameter, edited: example.edited });

    const references = new Map(example.native.bodies.map(body => [body.bodyId, body.volume]));
    expect(original.map(body => body.id).sort()).toEqual([...references.keys()].sort());
    expect(edited.map(body => body.id).sort()).toEqual([...references.keys()].sort());
    for (const body of [...original, ...edited]) {
      expect(body.assertions).toMatchObject({ valid: true, solidCount: 1 });
      expect(body.assertions.volume).toBeGreaterThan(0);
    }
    for (const body of original) expect(body.assertions.volume).toBeCloseTo(references.get(body.id)!, 2);
    const editedVolume = edited.reduce((sum, body) => sum + body.assertions.volume, 0);
    expect(editedVolume).toBeCloseTo(example.parameterEdit.totalVolumeMm3, 1);
    const originalBodies = new Map(original.map(body => [body.id, body]));
    expect(edited.some(body => {
      const before = originalBodies.get(body.id)!;
      return Math.abs(body.assertions.volume - before.assertions.volume) > 0.005 ||
        body.bounds.min.some((value, axis) => Math.abs(value - before.bounds.min[axis]) > 0.001) ||
        body.bounds.max.some((value, axis) => Math.abs(value - before.bounds.max[axis]) > 0.001);
    })).toBe(true);
  });
}

const threadedExamples = [
  { name: "Trapezoidal lead screw and nut", volumes: [744.073, 628.451], form: "trapezoidal", starts: 4, hand: "right" },
  { name: "Left-hand Acme lead screw and nut", volumes: [1301.638, 790.977], form: "acme", starts: 2, hand: "left" },
  { name: "M6 socket screw and tapped collar", volumes: [750.991, 630.756], size: "m6" },
  { name: "Quarter-inch UNC screw and tapped block", volumes: [814.297, 1201.099], size: "1/4-20" },
] as const;

for (const example of threadedExamples) {
  test(`gallery opens ${example.name} with its cover and native threads`, async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".rebuild-pill")).toHaveText("succeeded");
    await page.getByText("File", { exact: true }).click();
    await page.getByRole("button", { name: "Project gallery", exact: true }).click();
    const gallery = page.getByRole("dialog", { name: "Project gallery", exact: true });
    await gallery.getByLabel("Find a project").fill(example.name);
    const cover = gallery.getByRole("img", { name: `${example.name} actual native CAD geometry` });
    await expect.poll(() => cover.evaluate((image: HTMLImageElement) => [image.naturalWidth, image.naturalHeight])).toEqual([768, 480]);
    await gallery.getByRole("button", { name: `Open ${example.name}`, exact: true }).click();
    await expect(gallery).toBeHidden();
    await expect(page.locator(".project-title")).toHaveText(example.name);
    const state = await page.evaluate(async () => {
      const initial = await window.plaincadCommands.execute({ command: "runtime.snapshot" });
      if (!initial.ok) throw new Error(initial.error.message);
      const response = await window.plaincadCommands.execute({ command: "runtime.awaitNative", session: (initial.value as { session: number }).session });
      if (!response.ok) throw new Error(response.error.message);
      return response.value as unknown as {
        document: import("../src/cad/document/schema").CadDocument;
        rebuild: { bodies: Array<{ assertions: { valid: boolean; solidCount: number; volume: number } }> };
      };
    });
    expect(state.rebuild.bodies).toHaveLength(2);
    state.rebuild.bodies.forEach(({ assertions }, index) => {
      expect(assertions).toMatchObject({ valid: true, solidCount: 1 });
      expect(assertions.volume).toBeCloseTo(example.volumes[index], 2);
    });
    expect(state.document.viewState?.namedViews).toEqual([expect.objectContaining({ name: "Thread detail" })]);
    if ("form" in example) {
      const [screw, nut] = state.document.features;
      expect(screw).toMatchObject({ type: "leadScrew", form: example.form, starts: example.starts, hand: example.hand });
      expect(nut).toMatchObject({ type: "leadNut", screwFeatureId: screw.id });
    } else {
      expect(state.document.features.filter(feature => feature.type === "thread")).toMatchObject([
        { size: example.size, side: "external" },
        { size: example.size, side: "internal" },
      ]);
    }
  });
}

const detailedExamples = [
  { name: "Precision linear stage", parameter: "table_thickness", edited: 12, parts: 30, volume: 280650.468161, delta: (82 * 78 - 4 * Math.PI * 2.5 ** 2) * 4, height: 38, editedHeight: 42 },
  { name: "Finned cooling manifold concept", parameter: "fin_height", edited: 40, parts: 38, volume: 252936.724852, delta: 12 * 124 * 2 * 10, height: 55, editedHeight: 65 },
  { name: "Spindle cartridge inspection layout", parameter: "housing_length", edited: 75, parts: 32, volume: 170869.548325, delta: Math.PI * (27 ** 2 - 20 ** 2 + 8 ** 2) * 15, height: 109, editedHeight: 124 },
];
for (const example of detailedExamples) {
  test(`detailed gallery rebuilds and round-trips ${example.name} with analytical parameter changes`, async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".rebuild-pill")).toHaveText("succeeded");
    await page.getByText("File", { exact: true }).click();
    await page.getByRole("button", { name: "Project gallery", exact: true }).click();
    const gallery = page.getByRole("dialog", { name: "Project gallery", exact: true });
    await gallery.getByLabel("Find a project").fill(example.name);
    const cover = gallery.getByRole("img", { name: `${example.name} actual native CAD geometry` });
    await expect.poll(() => cover.evaluate((image: HTMLImageElement) => [image.naturalWidth, image.naturalHeight])).toEqual([768, 480]);
    await gallery.getByRole("button", { name: `Open ${example.name}`, exact: true }).click();
    await expect(page.locator(".project-title")).toHaveText(example.name);
    const result = await page.evaluate(async ({ parameter, edited }) => {
      const commands = window.plaincadCommands;
      async function execute(command: string, session?: number, args?: Record<string, unknown>) {
        const result = await commands.execute({ command, ...(session === undefined ? {} : { session }), ...(args ? { arguments: args } : {}) });
        if (!result.ok) throw new Error(result.error.message);
        return result.value;
      }
      const snapshot = await execute("runtime.snapshot") as { session: number; document: { parameters: Record<string, { id: string }> } };
      async function geometry(session: number) {
        const { rebuild } = await execute("runtime.awaitNative", session, { timeoutMs: 45000 }) as { rebuild: {
          native: boolean; errors: unknown[]; bodies: Array<{ id: string; bounds: { max: number[] }; assertions: { valid: boolean; solidCount: number; volume: number } }>;
        } };
        return { native: rebuild.native, errors: rebuild.errors, bodies: rebuild.bodies, volume: rebuild.bodies.reduce((sum, body) => sum + body.assertions.volume, 0), height: Math.max(...rebuild.bodies.map(body => body.bounds.max[2])) };
      }
      const original = await geometry(snapshot.session);
      await execute("parameter.update", snapshot.session, { parameterId: snapshot.document.parameters[parameter].id, patch: { expression: `${edited}mm` } });
      const changed = await geometry(snapshot.session);
      const { text } = await execute("document.serialize", snapshot.session) as { text: string };
      await execute("document.import", snapshot.session, { text });
      const reopenedSession = (await execute("runtime.snapshot") as { session: number }).session;
      return { original, changed, reopened: await geometry(reopenedSession) };
    }, { parameter: example.parameter, edited: example.edited });
    for (const state of [result.original, result.changed, result.reopened]) {
      expect(state.native).toBe(true);
      expect(state.errors).toEqual([]);
      expect(state.bodies).toHaveLength(example.parts);
      for (const body of state.bodies) {
        expect(body.assertions).toMatchObject({ valid: true, solidCount: 1 });
        expect(body.assertions.volume).toBeGreaterThan(0);
      }
      expect(state.bodies.map(body => body.id)).toEqual(result.original.bodies.map(body => body.id));
    }
    expect(result.original.volume).toBeCloseTo(example.volume, 3);
    expect(result.changed.volume - result.original.volume).toBeCloseTo(example.delta, 3);
    expect(result.original.height).toBeCloseTo(example.height, 5);
    expect(result.changed.height).toBeCloseTo(example.editedHeight, 5);
    expect(result.reopened.bodies).toEqual(result.changed.bodies);
  });
}

const guidedExamples = [
  { name: "Cable routing bend", parts: 1, features: 1, volume: 300 * Math.PI ** 2 },
  { name: "Offset rectangular transition", parts: 1, features: 1, volume: 30_420 },
  { name: "Indexing sector with face layout", parts: 1, features: 1, volume: 24 ** 2 * 36 * Math.PI * 95 / 360 },
  { name: "Twin-bore gauge plate", parts: 1, features: 2, volume: 64 * 38 * 8 - 256 * Math.PI },
  { name: "Coupled trapezoidal drive", parts: 2, features: 2, volume: 1_372.5246 },
  { name: "Cooling manifold for focused edits", parts: 38, features: 41, volume: 252_936.724852 },
] as const;

for (const example of guidedExamples) {
  test(`gallery serves the studio cover and editable native project for ${example.name}`, async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".rebuild-pill")).toHaveText("succeeded");
    await page.getByText("File", { exact: true }).click();
    await page.getByRole("button", { name: "Project gallery", exact: true }).click();
    const gallery = page.getByRole("dialog", { name: "Project gallery", exact: true });
    await gallery.getByLabel("Find a project").fill(example.name);
    const cover = gallery.getByRole("img", { name: `${example.name} actual native CAD geometry`, exact: true });
    await expect.poll(() => cover.evaluate((image: HTMLImageElement) => [image.naturalWidth, image.naturalHeight])).toEqual([768, 480]);
    await gallery.getByRole("button", { name: `Open ${example.name}`, exact: true }).click();
    await expect(gallery).toBeHidden();
    await expect(page.locator(".project-title")).toHaveText(example.name);
    const { document, rebuild } = await page.evaluate(async () => {
      const current = await window.plaincadCommands.execute({ command: "runtime.snapshot" });
      if (!current.ok) throw new Error(current.error.message);
      const { session } = current.value as { session: number };
      const receipt = await window.plaincadCommands.execute({ command: "runtime.awaitNative", session, arguments: { timeoutMs: 60_000 } });
      if (!receipt.ok) throw new Error(receipt.error.message);
      return receipt.value as unknown as {
        document: import("../src/cad/document/schema").CadDocument;
        rebuild: { native: boolean; bodies: Array<{ assertions: { valid: boolean; solidCount: number; volume: number } }> };
      };
    });
    expect(rebuild.native).toBe(true);
    expect(rebuild.bodies).toHaveLength(example.parts);
    expect(document.features).toHaveLength(example.features);
    for (const { assertions } of rebuild.bodies)
      expect(assertions).toMatchObject({ valid: true, solidCount: 1 });
    expect(rebuild.bodies.reduce((volume, body) => volume + body.assertions.volume, 0)).toBeCloseTo(example.volume, 2);
    if (example.name === "Indexing sector with face layout")
      expect(Object.values(document.sketches)).toContainEqual(expect.objectContaining({ plane: expect.objectContaining({ type: "face" }) }));
    if (example.name === "Twin-bore gauge plate")
      expect(document.shopDrawingLayouts).toEqual([expect.objectContaining({ centerlines: true, detail: expect.any(Object) })]);
    if (example.name === "Coupled trapezoidal drive")
      expect(document.assemblyJoints).toEqual([expect.objectContaining({ type: "screw", value: 0 })]);
  });
}
