import { isNativeGeometrySource } from "../kernel/geometrySource";
import { bodyComponentId } from "../document/components";
import type { CadDocument } from "../document/schema";
import type { BoundingBox, KernelAdapter, KernelShape, RenderMesh } from "../kernel/KernelAdapter";

function collisionBounds(kernel: KernelAdapter, shape: KernelShape): BoundingBox | undefined {
  try {
    const bounds = kernel.nativeBounds?.(shape);
    if (bounds && [...bounds.min, ...bounds.max].every(Number.isFinite) && bounds.min.every((value, axis) => value < bounds.max[axis]))
      return bounds;
  } catch {
    // An unavailable broad-phase proof cannot eliminate a candidate pair.
  }
}

/** Broad phase rejects disjoint boxes only. Positive answers require native common volume. */
export function assemblyCollisions(document: CadDocument, kernel: KernelAdapter, bodies: ReadonlyMap<string, { shape: KernelShape; mesh?: RenderMesh }>): { pairs: [string, string][]; complete: boolean; incompletePair?: [string, string] } {
  if (!document.assemblyJoints?.length) return { pairs: [], complete: true };
  if (!kernel.hasCommonVolume) throw new Error("Assembly collision checks require native solid intersection support.");
  const entries = [...bodies].map(([id, body]) => {
    if (!body.mesh || !isNativeGeometrySource(body.mesh.geometrySource)) throw new Error("Assembly collision checks need current native solids for every component.");
    return { id, shape: body.shape, component: bodyComponentId(document, id), bounds: collisionBounds(kernel, body.shape) };
  });
  const collisions: [string, string][] = [];
  let probes = 0;
  let incompletePair: [string, string] | undefined;
  for (let i = 0; i < entries.length; i++) for (let j = i + 1; j < entries.length; j++) {
    const a = entries[i], b = entries[j];
    if (a.component === b.component) continue;
    const first = a.bounds, second = b.bounds;
    if (first && second && [0, 1, 2].some(axis => first.max[axis] <= second.min[axis] || second.max[axis] <= first.min[axis])) continue;
    if (++probes > 256) return { pairs: collisions, complete: false, ...(incompletePair ? { incompletePair } : {}) };
    try {
      if (kernel.hasCommonVolume(a.shape, b.shape)) collisions.push([a.id, b.id]);
    } catch {
      incompletePair ??= [a.id, b.id];
    }
  }
  return incompletePair ? { pairs: collisions, complete: false, incompletePair } : { pairs: collisions, complete: true };
}
