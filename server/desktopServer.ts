import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { readFile, realpath, stat, writeFile, rename } from "node:fs/promises";
import { dirname, extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createAiMiddleware } from "./aiMiddleware";
import { createLiveSessionMiddleware } from "./liveSessionMiddleware";
import { SECURITY_HEADERS } from "../deployment/securityHeaders";

const resources = dirname(fileURLToPath(import.meta.url));
const root = await realpath(resolve(resources, "web"));
const startupFile = process.argv[2];
const launchId = process.argv[3];
if (!startupFile || !launchId) throw new Error("Launch PlainCAD using the Mac application.");
const settings = resolve(process.env.HOME!, "Library/Application Support/PlainCAD/.env");
// Credentials stay in the user's support directory, outside the app and web root.
try {
  process.loadEnvFile(settings);
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
}
const ai = createAiMiddleware(process.env);
const relay = createLiveSessionMiddleware();
const types: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json",
  ".wasm": "application/wasm", ".png": "image/png", ".jpg": "image/jpeg",
  ".svg": "image/svg+xml", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8",
  ".pcaddoc": "application/json",
};
const server = createServer((request, response) => {
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) response.setHeader(name, value);
  response.setHeader("Cache-Control", "no-store");
  if (request.headers.host !== "127.0.0.1:5277") {
    response.writeHead(403).end("Open PlainCAD from its Mac application.");
    return;
  }
  ai(request, response, () => relay.middleware(request, response, () => {
    void (async () => {
      if (request.method !== "GET" && request.method !== "HEAD") {
        response.writeHead(405, { Allow: "GET, HEAD" }).end();
        return;
      }
      const path = decodeURIComponent(new URL(request.url ?? "/", "http://127.0.0.1:5277").pathname);
      const candidate = resolve(root, "." + (path === "/" ? "/index.html" : path));
      if (!candidate.startsWith(root + sep)) {
        response.writeHead(404).end();
        return;
      }
      const file = await realpath(candidate);
      if (!file.startsWith(root + sep)) {
        response.writeHead(404).end();
        return;
      }
      const info = await stat(file);
      if (!info.isFile()) {
        response.writeHead(404).end();
        return;
      }
      response.writeHead(200, { "Content-Type": types[extname(file)] ?? "application/octet-stream", "Content-Length": info.size });
      if (request.method === "HEAD") response.end();
      else {
        const stream = createReadStream(file);
        stream.on("error", () => response.destroy());
        response.on("close", () => stream.destroy());
        stream.pipe(response);
      }
    })().catch(error => {
      if (response.headersSent) response.destroy();
      else response.writeHead((error as NodeJS.ErrnoException).code === "ENOENT" ? 404 : 400).end();
    });
  }));
});
server.on("error", error => {
  console.error(error.message);
  process.exitCode = 1;
});
server.listen(5277, "127.0.0.1", () => {
  void (async () => {
    // Validate packaged HTML before reporting the app ready.
    await readFile(resolve(root, "index.html"));
    await writeFile(startupFile + ".tmp", JSON.stringify({ launchId, url: "http://127.0.0.1:5277/" }), { mode: 0o600 });
    await rename(startupFile + ".tmp", startupFile);
  })().catch(error => { console.error(error.message); stop(); });
});
let stopping = false;
function stop() {
  if (stopping) return;
  stopping = true;
  relay.close();
  server.close();
  server.closeAllConnections();
  setTimeout(() => process.exit(), 1000).unref();
}
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
const parent = process.ppid;
setInterval(() => {
  if (process.ppid !== parent || process.ppid === 1) stop();
}, 2000).unref();
