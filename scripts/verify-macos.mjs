import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { cp, mkdtemp, readFile, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID, createHash } from "node:crypto";
import { get } from "node:http";
import { chromium, expect } from "@playwright/test";

const app = resolve(process.argv[2] ?? "build/macos/PlainCAD.app");
const temporary = await mkdtemp(join(tmpdir(), "plaincad-mac-check-"));
const copiedApp = join(temporary, "Folder with spaces", "PlainCAD.app");
const startup = join(temporary, "startup.json");
const launchId = randomUUID();
const origin = "http://127.0.0.1:5277";
let child;
let browser;
let logs = "";
async function execute(page, command, argumentsValue, session) {
  return page.evaluate(async ({ command, args, session }) => {
    const receipt = await window.plaincadCommands.execute({ command, arguments: args, session });
    if (!receipt.ok) throw new Error(receipt.error.message);
    return receipt.value;
  }, { command, args: argumentsValue, session });
}

try {
  await cp(app, copiedApp, { recursive: true });
  const resources = join(copiedApp, "Contents/Resources");
  // The copied runtime has no Go, npm, system Node, repository or credentials.
  child = spawn(join(resources, "node"), [join(resources, "server.mjs"), startup, launchId], {
    cwd: temporary, env: { HOME: temporary, PATH: "/usr/bin:/bin", NODE_ENV: "production" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", chunk => { logs += chunk; });
  child.stderr.on("data", chunk => { logs += chunk; });
  await assert.doesNotReject(async () => {
    for (let attempt = 0; attempt < 100; attempt++) {
      if (child.exitCode !== null) throw new Error(logs);
      try {
        assert.deepEqual(JSON.parse(await readFile(startup, "utf8")), { launchId, url: origin + "/" });
        return;
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error("Packaged server did not become ready.");
  });
  const html = await fetch(origin);
  assert.equal(html.status, 200);
  assert.match(html.headers.get("content-security-policy"), /wasm-unsafe-eval/);
  const head = await fetch(origin, { method: "HEAD" });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), "");
  const providers = await (await fetch(origin + "/api/ai/status")).json();
  assert.ok(providers.providers.every(provider => !provider.available));
  const traversal = await fetch(origin + "/%2e%2e%2fserver.mjs");
  assert.equal(traversal.status, 404);
  const foreignHostStatus = await new Promise((resolve, reject) => {
    get(origin, { headers: { Host: "unrelated.example:5277" } }, response => {
      response.resume();
      resolve(response.statusCode);
    }).on("error", reject);
  });
  assert.equal(foreignHostStatus, 403);
  assert.equal((await fetch(origin + "/api/ai/status", { headers: { Origin: "https://unrelated.example" } })).status, 403);
  const duplicate = spawn(join(resources, "node"), [join(resources, "server.mjs"), join(temporary, "duplicate.json"), randomUUID()], {
    cwd: temporary, env: { HOME: temporary, PATH: "/usr/bin:/bin" }, stdio: "ignore",
  });
  const [duplicateCode] = await once(duplicate, "exit");
  assert.equal(duplicateCode, 1, "A conflicting port must fail without stopping the original host.");
  assert.equal((await fetch(origin)).status, 200);
  const manifest = await (await fetch(origin + "/kernel/plainsolid-kernel.json")).json();
  const assets = await readFile(join(resources, "web/index.html"), "utf8");
  assert.ok(assets.includes("/assets/"));
  browser = await chromium.launch({ args: ["--enable-webgl", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await browser.newPage();
  const errors = [];
  const kernelRequests = [];
  page.context().on("request", request => {
    if (request.url().endsWith(".wasm")) kernelRequests.push(request.url());
  });
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(origin);
  await expect(page.locator(".rebuild-pill")).toHaveText("succeeded");
  const project = await readFile(new URL("../docs/examples/02-spacer-stack.pcaddoc", import.meta.url), "utf8");
  const snapshot = await execute(page, "runtime.snapshot");
  await execute(page, "document.import", { text: project }, snapshot.session);
  const current = await execute(page, "runtime.snapshot");
  const native = await execute(page, "runtime.awaitNative", { timeoutMs: 45000 }, current.session);
  assert.equal(native.rebuild.bodies.length, 3);
  assert.ok(native.rebuild.bodies.every(body => body.assertions.valid && body.assertions.solidCount === 1 && body.assertions.volume > 0));
  const originalVolume = native.rebuild.bodies.reduce((sum, body) => sum + body.assertions.volume, 0);
  assert.ok(Math.abs(originalVolume - 10518.052204) < 0.001);
  await execute(page, "parameter.update", {
    parameterId: current.document.parameters.spacer_height.id, patch: { expression: "24mm" },
  }, current.session);
  const edited = await execute(page, "runtime.awaitNative", { timeoutMs: 45000 }, current.session);
  assert.ok(edited.rebuild.bodies.reduce((sum, body) => sum + body.assertions.volume, 0) > originalVolume);
  const download = page.waitForEvent("download");
  await execute(page, "file.exportProjectPng", {}, current.session);
  const png = await readFile(await (await download).path());
  assert.deepEqual(png.subarray(0, 8), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const wasmUrl = kernelRequests.find(url => /\/plainsolid-kernel-[^/]+\.wasm$/.test(url));
  assert.ok(wasmUrl, "Native workflow must load the packaged WASM.");
  const wasmResponse = await fetch(wasmUrl);
  assert.equal(wasmResponse.headers.get("content-type"), "application/wasm");
  assert.equal(createHash("sha256").update(Buffer.from(await wasmResponse.arrayBuffer())).digest("hex"), manifest.wasmSha256);
  assert.deepEqual(errors, []);
  await browser.close();
  browser = undefined;
  const stopped = once(child, "exit");
  child.kill("SIGTERM");
  await stopped;
  child = undefined;
  await assert.rejects(fetch(origin));
  console.log("Packaged runtime passed independent launch, CSP/WASM, native edit, PNG and shutdown checks.");
} finally {
  if (browser) await browser.close();
  if (child && child.exitCode === null) {
    const stopped = once(child, "exit");
    child.kill("SIGTERM");
    await stopped;
  }
  await rm(temporary, { recursive: true, force: true });
}
