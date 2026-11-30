import { readFile, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const examples = new URL("../docs/examples/", import.meta.url);
const requested = process.argv.slice(2);
const browser = await chromium.launch({ args: ["--enable-webgl", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const galleryUrl = process.env.PLAINCAD_GALLERY_URL ?? "http://127.0.0.1:5278";
const captures = [];
let failures = 0;
try {
  const page = await browser.newPage();
  await page.goto(galleryUrl, { waitUntil: "domcontentloaded" });
  const catalog = await page.evaluate(async () => {
    const { GALLERY_EXAMPLES } = await import("/src/ui/workspace/projectGalleryCatalog.ts");
    return GALLERY_EXAMPLES.map(({ id, parts }) => ({ id, parts }));
  });
  const projects = catalog.filter(({ id }) => !requested.length || requested.includes(id));
  if (!projects.length || (requested.length && projects.length !== requested.length)) {
    throw new Error("Specify existing gallery examples by filename without the .pcaddoc suffix.");
  }
  for (const { id, parts } of projects) {
    const filename = `${id}.pcaddoc`;
    try {
      const text = await readFile(new URL(filename, examples), "utf8");
      const cover = await page.evaluate(capture, { filename, text, parts });
      captures.push({ id, image: cover.image });
      console.log(`${filename}: ${parts} native bodies · ${cover.volume.toFixed(6)} mm³ (plainsolid)`);
    } catch (error) {
      failures++;
      console.error(`${filename}: ${error.message}`);
    }
  }
} finally {
  await browser.close();
}
// Writing assets while a Vite page is open can hot-reload the active capture.
for (const { id, image } of captures) {
  await writeFile(new URL(`images/${id}.png`, examples), Buffer.from(image.split(",")[1], "base64"));
}
if (failures) process.exitCode = 1;

async function capture({ filename, text, parts }) {
  const [{ importProjectFile }, { previewModeling }, { requestDisplayMeshes }, { captureGalleryCover }] = await Promise.all([
    import("/src/persistence/importProject.ts"),
    import("/src/cad/worker/extrudePreviewClient.ts"),
    import("/src/cad/worker/displayMeshClient.ts"),
    import("/src/viewer/galleryCover.ts"),
  ]);
  const signal = AbortSignal.timeout(45000);
  const document = await importProjectFile(new File([text], filename), signal);
  const result = await previewModeling(document, signal);
  const meshes = result.meshes;
  if (!result.success) throw new Error(result.errors.map(error => error.message).join(" "));
  if (meshes.length !== parts || meshes.some(mesh => mesh.geometrySource !== "plainsolid" || !mesh.geometryAssertions?.valid ||
    mesh.geometryAssertions.solidCount < 1 || !Number.isFinite(mesh.geometryAssertions.volume) || mesh.geometryAssertions.volume <= 0)) {
    throw new Error(`Expected ${parts} valid bodies from the PlainSolid browser worker, got ${meshes.length}.`);
  }

  const detail = await requestDisplayMeshes({ document, bodies: meshes.map(mesh => ({
    id: mesh.bodyId, bounds: mesh.bounds, volume: mesh.geometryAssertions.volume,
  })) }, signal);
  if (detail.length !== meshes.length || detail.some((mesh, index) => mesh.bodyId !== meshes[index].bodyId))
    throw new Error("Gallery detail does not match the accepted body set.");
  const surfaces = meshes.map((mesh, index) => ({ ...mesh, ...detail[index], indices: Array.from(detail[index].indices) }));
  return {
    image: await captureGalleryCover(document, surfaces),
    volume: meshes.reduce((sum, mesh) => sum + mesh.geometryAssertions.volume, 0),
  };
}
