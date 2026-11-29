import { execFileSync } from "node:child_process";
import { copyFile, cp, mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { build } from "vite";

const root = fileURLToPath(new URL("../", import.meta.url));
if (process.platform !== "darwin") throw new Error("Mac packaging requires macOS and Xcode command-line tools.");
const libraries = execFileSync("/usr/bin/otool", ["-L", process.execPath], { encoding: "utf8" });
if (libraries.split("\n").slice(1).some(line => {
  const library = line.trim().split(" (")[0];
  return library && !library.startsWith("/usr/lib/") && !library.startsWith("/System/Library/");
})) {
  throw new Error("Package using standalone Node from the official installer or nvm. This Node executable needs libraries outside the app.");
}
if (process.argv.length > 4 || (process.argv[2] && process.argv[2] !== "--output")) {
  throw new Error("Usage: npm run package:mac -- [--output /path/to/PlainCAD.app]");
}
if (process.argv[2] && !process.argv[3]) throw new Error("--output requires a new .app path.");
const output = resolve(process.argv[3] ?? join(root, "build/macos/PlainCAD.app"));
if (!output.endsWith(".app") || existsSync(output)) throw new Error("Choose a new output path ending in .app.");
await readFile(join(root, "dist/index.html"));
const pkg = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
const work = await mkdtemp(join(tmpdir(), "plaincad-package-"));
const app = join(work, "PlainCAD.app");
const resources = join(app, "Contents/Resources");
const macos = join(app, "Contents/MacOS");
const run = (command, args) => execFileSync(command, args, { cwd: root, stdio: "inherit" });

try {
  await mkdir(resources, { recursive: true });
  await mkdir(macos);
  await cp(join(root, "dist"), join(resources, "web"), { recursive: true });
  await copyFile(process.execPath, join(resources, "node"));
  await copyFile(resolve(dirname(process.execPath), "../LICENSE"), join(resources, "Node-LICENSE.txt"));
  await build({
    configFile: false,
    root,
    build: {
      ssr: join(root, "server/desktopServer.ts"),
      outDir: resources,
      emptyOutDir: false,
      minify: false,
      rollupOptions: { output: { entryFileNames: "server.mjs", inlineDynamicImports: true } },
    },
  });
  const licenses = join(resources, "Licenses");
  await mkdir(licenses);
  const dependencies = new Set(Object.keys(pkg.dependencies));
  dependencies.add("scheduler");
  dependencies.add("use-sync-external-store");
  for (const name of dependencies) {
    const directory = join(root, "node_modules", name);
    if (!existsSync(directory)) continue;
    for (const entry of await readdir(directory)) {
      if (/^(LICENSE|COPYING|NOTICE)(\.|$)/i.test(entry)) {
        await copyFile(join(directory, entry), join(licenses, name.replaceAll("/", "-") + "-" + entry));
      }
    }
  }
  const compiler = "/usr/bin/xcrun";
  const cache = join(work, "swift-cache");
  const target = process.arch === "arm64" ? "arm64-apple-macos13.0" : "x86_64-apple-macos13.0";
  run(compiler, ["swiftc", "launcher/macos/main.swift", "-o", join(macos, "PlainCADLauncher"),
    "-target", target, "-module-cache-path", cache, "-framework", "Cocoa"]);
  const iconTool = join(work, "createIcon");
  run(compiler, ["swiftc", "launcher/macos/createIcon.swift", "-o", iconTool,
    "-module-cache-path", cache, "-framework", "Cocoa"]);
  const icon = join(work, "AppIcon.png");
  run(iconTool, [icon]);
  const iconset = join(work, "AppIcon.iconset");
  await mkdir(iconset);
  for (const size of [16, 32, 128, 256, 512]) {
    for (const scale of [1, 2]) {
      execFileSync("/usr/bin/sips", ["-z", String(size * scale), String(size * scale), icon,
        "--out", join(iconset, `icon_${size}x${size}${scale === 2 ? "@2x" : ""}.png`)], { stdio: "ignore" });
    }
  }
  run("/usr/bin/iconutil", ["-c", "icns", iconset, "-o", join(resources, "AppIcon.icns")]);
  const plist = {
    CFBundleName: "PlainCAD", CFBundleDisplayName: "PlainCAD",
    CFBundleIdentifier: "com.dshills.plaincad", CFBundleExecutable: "PlainCADLauncher",
    CFBundlePackageType: "APPL", CFBundleShortVersionString: pkg.version,
    CFBundleVersion: "1", CFBundleIconFile: "AppIcon.icns",
    LSMinimumSystemVersion: "13.0", NSHighResolutionCapable: true,
  };
  execFileSync("/usr/bin/plutil", ["-convert", "xml1", "-o", join(app, "Contents/Info.plist"), "-"],
    { input: JSON.stringify(plist) });
  for (const binary of [join(resources, "node"), join(macos, "PlainCADLauncher")]) {
    run("/usr/bin/codesign", ["--force", "--sign", "-", binary]);
  }
  run("/usr/bin/codesign", ["--force", "--sign", "-", app]);
  run("/usr/bin/codesign", ["--verify", "--deep", "--strict", app]);
  await mkdir(dirname(output), { recursive: true });
  await rename(app, output);
  console.log(`Created ${output}`);
} finally {
  await rm(work, { recursive: true, force: true });
}
