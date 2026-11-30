import * as THREE from "three";
import type { CadDocument } from "../cad/document/schema";
import type { RenderMesh } from "../cad/kernel/KernelAdapter";
import { ModelMeshes } from "./modelMeshes";
import { createPresentationLights } from "./presentationLights";
import { createStudioLighting } from "./studioLighting";
import { createStudioEffects } from "./studioEffects";

/** Gallery photographs share the viewer's finishes, environment and effects.
 * Only the camera composition and backdrop are fixed for consistent cards. */
export async function captureGalleryCover(document: CadDocument, meshes: RenderMesh[]): Promise<string> {
  const width = 768, height = 480;
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .01, 10);
  const models = new ModelMeshes();
  const lighting = createStudioLighting(scene, renderer, () => {});
  const effects = createStudioEffects();
  try {
    renderer.setPixelRatio(2);
    renderer.setSize(width, height, false);
    scene.background = new THREE.Color("#eaf0f1");
    const bounds = new THREE.Box3();
    for (const mesh of meshes) {
      bounds.expandByPoint(new THREE.Vector3(...mesh.bounds.min));
      bounds.expandByPoint(new THREE.Vector3(...mesh.bounds.max));
    }
    const center = bounds.getCenter(new THREE.Vector3());
    const span = bounds.getSize(new THREE.Vector3()).length();
    if (!Number.isFinite(span) || span <= 0) throw new Error("Gallery geometry has no finite extent.");
    models.setComponentFinishes(document);
    models.setPresentationMode("render");
    models.update(meshes);
    models.group.scale.setScalar(1 / span);
    models.group.position.copy(center).multiplyScalar(-1 / span);
    scene.add(models.group);
    camera.position.set(1.45, -1.75, 1.28).setLength(4);
    camera.up.set(0, 0, 1);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    const frame = new THREE.Box3(), point = new THREE.Vector3();
    for (const mesh of meshes) for (let i = 0; i < mesh.positions.length; i += 3) {
      point.fromArray(mesh.positions, i).sub(center).divideScalar(span);
      frame.expandByPoint(point.applyMatrix4(camera.matrixWorldInverse));
    }
    const halfHeight = Math.max(frame.max.y - frame.min.y, (frame.max.x - frame.min.x) / (width / height)) * .61;
    const midX = (frame.max.x + frame.min.x) / 2, midY = (frame.max.y + frame.min.y) / 2;
    camera.left = midX - halfHeight * width / height;
    camera.right = midX + halfHeight * width / height;
    camera.top = midY + halfHeight;
    camera.bottom = midY - halfHeight;
    camera.updateProjectionMatrix();
    createPresentationLights(scene).setMode("render");
    lighting.apply("render", { environment: "softbox", rotation: 0, exposure: 0 });
    await lighting.ready();
    effects.render(renderer, scene, camera, models.group, { ambientOcclusion: true, groundShadow: true });
    const output = globalThis.document.createElement("canvas");
    output.width = width;
    output.height = height;
    const context = output.getContext("2d");
    if (!context) throw new Error("Gallery image encoding is unavailable.");
    context.imageSmoothingQuality = "high";
    context.drawImage(renderer.domElement, 0, 0, width, height);
    return output.toDataURL("image/png");
  } finally {
    effects.dispose();
    lighting.dispose();
    models.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
}
