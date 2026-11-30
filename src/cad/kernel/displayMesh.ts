import { isNativeGeometrySource } from "./geometrySource";
import type { CadDocument } from "../document/schema";
import type { BoundingBox, KernelAdapter, KernelShape, RenderMesh } from "./KernelAdapter";
import { MODEL_RESOURCE_LIMITS } from "../resourceLimits";
import { MAX_PROJECT_EDGE_SEGMENTS, MAX_PROJECT_EDGE_USES } from "./nativeDisplayEdges";
import { TESSELLATION_LOD } from "./tessellationCache";

// Close-ups intentionally use denser boundary polylines. Retain the same
// project-wide byte cap while giving the individual body under inspection room.
const MAX_FINE_BODY_EDGE_SEGMENTS = 24_000;

export interface DisplayMesh {
  bodyId: string;
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
  nativeEdgeSegments?: Float32Array;
}

export interface DisplayMeshRequest {
  document: CadDocument;
  bodies: ReadonlyArray<{ id: string; bounds: BoundingBox; volume: number }>;
}

type NativeBody = { shape: KernelShape; mesh?: RenderMesh };

function tessellateDisplay(kernel: KernelAdapter, shape: KernelShape, linearDeflection: number) {
  try {
    return kernel.tessellate(shape, { linearDeflection, angularDeflection: .08, analyticNormals: true });
  } catch (error) {
    // Fine parametric surfaces can exceed a native mesh budget even when their
    // accepted modeling mesh is valid. Retry once at that known working detail,
    // preserving smooth analytical normals. Do not conceal geometry failures.
    if (!(error instanceof Error) || !/tessellation budget exceeded|Mesh exceeds .*resource limit/i.test(error.message)) throw error;
    return kernel.tessellate(shape, { ...TESSELLATION_LOD.default, analyticNormals: true });
  }
}

/** Tighten chord error by model scale and keep angular error bounded for small rounds and helices. */
export function refineNativeDisplayMeshes(
  kernel: KernelAdapter, bodies: ReadonlyMap<string, NativeBody>, requests: DisplayMeshRequest["bodies"],
): DisplayMesh[] {
  if (!requests.length || requests.length > MODEL_RESOURCE_LIMITS.maxBodies ||
      new Set(requests.map(body => body.id)).size !== requests.length)
    throw new Error("Close-up detail requires a bounded set of current native bodies.");
  let triangles = 0, vertices = 0;
  let edgeSegmentsRemaining = MAX_PROJECT_EDGE_SEGMENTS;
  const edgeBudget = { edgeUses: MAX_PROJECT_EDGE_USES };
  const refined: DisplayMesh[] = [];
  for (const request of requests) {
    const source = bodies.get(request.id);
    const mesh = source?.mesh;
    if (!source || !isNativeGeometrySource(mesh?.geometrySource) || !mesh.geometryAssertions?.valid ||
        Math.abs(mesh.geometryAssertions.volume - request.volume) > Math.max(1e-6, request.volume * 1e-8) ||
        !(["min", "max"] as const).every(bound => mesh.bounds[bound].every((value, index) =>
          Math.abs(value - request.bounds[bound][index]) <= 1e-6)))
      throw new Error("The close-up rebuild did not match the accepted geometry.");
    const span = Math.hypot(...mesh.bounds.max.map((value, i) => value - mesh.bounds.min[i]));
    const detail = tessellateDisplay(kernel, source.shape, Math.min(.08, Math.max(.0001, span * .00035)));
    if (!isNativeGeometrySource(detail.geometrySource) || !detail.geometryAssertions?.valid)
      throw new Error("Fine display requires valid native tessellation.");
    triangles += detail.indices.length / 3;
    vertices += detail.positions.length / 3;
    if (triangles > MODEL_RESOURCE_LIMITS.maxTriangles || vertices > MODEL_RESOURCE_LIMITS.maxVerticesPerBody)
      throw new Error("Fine display tessellation exceeds its resource limit.");
    let nativeEdgeSegments: Float32Array | undefined;
    if (edgeSegmentsRemaining && edgeBudget.edgeUses > 0) {
      try {
        nativeEdgeSegments = kernel.nativeDisplayEdges?.(source.shape, Math.min(edgeSegmentsRemaining, MAX_FINE_BODY_EDGE_SEGMENTS), edgeBudget);
        edgeSegmentsRemaining -= (nativeEdgeSegments?.length ?? 0) / 6;
      } catch { /* Keep the refined shaded surface when its display lines exceed the budget. */ }
    }
    refined.push({
      bodyId: request.id,
      positions: new Float32Array(detail.positions),
      normals: new Float32Array(detail.normals),
      indices: new Uint32Array(detail.indices),
      ...(nativeEdgeSegments ? { nativeEdgeSegments } : {}),
    });
  }
  return refined;
}
