import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

// Order matters when an overlay extends the bridge's operation dispatch.
const names = ["sweep", "split"];

export async function readPlainSolidOverlays() {
  return Promise.all(names.map(async name => {
    const [patch, source] = await Promise.all([
      readFile(new URL(`plainsolid-overlays/${name}-bridge.patch`, import.meta.url)),
      readFile(new URL(`plainsolid-overlays/${name}.go`, import.meta.url)),
    ]);
    const sha256 = createHash("sha256").update(patch).update(source).digest("hex");
    return { name, patch, source, sha256 };
  }));
}
