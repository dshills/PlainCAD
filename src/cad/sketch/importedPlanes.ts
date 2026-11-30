import type { StepImportFeature } from "../document/schema";
import type { KernelAdapter, KernelShape, RenderMesh } from "../kernel/KernelAdapter";
import { dot, subtract } from "../kernel/occtGeometry";
import { cross, scale, type AvailableFace, type Point3, type SketchPlaneTransform } from "./planes";

export function importedPlanePrefix(ownerId: string) {
  return `stepImport:${ownerId}:plane:`;
}

export function importedPlaneFromId(ownerId: string, id: string): SketchPlaneTransform | undefined {
  const prefix = importedPlanePrefix(ownerId);
  if (!id.startsWith(prefix) || id.length > prefix.length + 160) return;
  const raw = id.slice(prefix.length);
  const numbers = raw.split(",").map(Number);
  if (numbers.length !== 6 || numbers.join(",") !== raw || numbers.some(n => !Number.isFinite(n))) return;
  const [x, y, z, nx, ny, nz] = numbers;
  if ([x, y, z].some(n => Math.abs(n) > 1e8) || Math.abs(Math.hypot(nx, ny, nz) - 1) > 1e-9) return;
  const normal = { x: nx, y: ny, z: nz };
  const seed = Math.abs(nx) > 0.9 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 };
  const tangent = subtract(seed, scale(normal, dot(normal, seed)));
  const u = scale(tangent, 1 / Math.hypot(tangent.x, tangent.y, tangent.z));
  return { origin: { x, y, z }, normal, u, v: cross(normal, u) };
}

export function currentImportedPlanes(
  owner: StepImportFeature, shape: KernelShape, mesh: RenderMesh, kernel: KernelAdapter,
): AvailableFace[] {
  const inspect = kernel.inspectPlanarFace?.bind(kernel);
  if (!inspect) return [];
  const faces = new Map<string, AvailableFace>();
  const tried: { origin: Point3; normal: Point3 }[] = [];
  const { indices, positions } = mesh;
  const vertex = (index: number) => ({ x: positions[index * 3], y: positions[index * 3 + 1], z: positions[index * 3 + 2] });
  // Tessellation seeds a bounded search only. Native BRep support is the sole
  // authority for an admitted plane, origin, orientation and saved identity.
  for (let i = 0; i + 2 < indices.length && tried.length < 96 && faces.size < 32; i += 3) {
    const origin = vertex(indices[i]);
    const a = subtract(vertex(indices[i + 1]), origin), b = subtract(vertex(indices[i + 2]), origin);
    const n = cross(a, b), length = Math.hypot(n.x, n.y, n.z);
    if (length < 1e-12) continue;
    const normal = scale(n, 1 / length);
    if (tried.some(prev => dot(prev.normal, normal) > 1 - 1e-9 && Math.abs(dot(normal, subtract(prev.origin, origin))) < 1e-7)) continue;
    tried.push({ origin, normal });
    try {
      const native = inspect(shape, origin, normal);
      const id = importedPlanePrefix(owner.id) + [native.origin.x, native.origin.y, native.origin.z,
        native.normal.x, native.normal.y, native.normal.z].join(",");
      const transform = importedPlaneFromId(owner.id, id);
      if (!transform || faces.has(id)) continue;
      faces.set(id, { id, featureId: owner.id, transform, label: `${owner.name} — planar face ${faces.size + 1}` });
    } catch {
      // Curves, seams and ambiguous/disconnected native supports are ineligible.
    }
  }
  return [...faces.values()];
}
