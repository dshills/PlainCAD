import type { CadDocument, SplitFeature } from "../document/schema";
import type { KernelAdapter, KernelShape, RenderMesh } from "../kernel/KernelAdapter";
import { TESSELLATION_LOD } from "../kernel/tessellationCache";
import type { Quantity } from "../parameters/units";
import { sketchPlaneTransform, type SketchPlaneTransform } from "../sketch/planes";
import { singleNativeSolid } from "./combineBodies";

export function splitAtTimelineEnd(document: CadDocument) {
  const cursor = document.timelineCursor;
  return cursor === undefined || [...document.features, ...Object.values(document.sketches)]
    .every(item => item.timelineStep === undefined || item.timelineStep <= cursor);
}

export function splitOriginPlane(plane: Extract<SplitFeature["plane"], { type: "origin" }>, parameters: Record<string, Quantity>) {
  const transform = sketchPlaneTransform({ type: "offset", base: plane.plane, offset: plane.offset }, parameters);
  const { x, y, z } = transform.origin;
  if (![x, y, z].every(value => Number.isFinite(value) && Math.abs(value) <= 1e8))
    throw new Error("Split plane offset must resolve to a signed length within ±100,000,000 mm.");
  return transform;
}

export function buildSplitBody(
  kernel: KernelAdapter,
  target: { shape: KernelShape; mesh?: RenderMesh },
  plane: SketchPlaneTransform,
  owned: Set<KernelShape>,
) {
  if (!kernel.splitBody || !kernel.splitAvailable)
    throw new Error("Split Body requires the current PlainSolid kernel.");
  const before = singleNativeSolid(target.mesh);
  if (!before) throw new Error("Split Body needs one valid upstream native solid.");
  const { negative, positive } = kernel.splitBody(target.shape, plane);
  owned.add(negative);
  owned.add(positive);
  const a = kernel.tessellate(negative, TESSELLATION_LOD.default);
  const b = kernel.tessellate(positive, TESSELLATION_LOD.default);
  const lo = singleNativeSolid(a), hi = singleNativeSolid(b);
  if (!lo || !hi) throw new Error("Each side of the plane must contain one connected native solid.");
  if (Math.abs(lo.volume + hi.volume - before.volume) > Math.max(1e-9, before.volume * 1e-10))
    throw new Error("The two native split volumes do not conserve the source volume.");
  return { negative: { shape: negative, mesh: a }, positive: { shape: positive, mesh: b } };
}
