import { bodyComponentId } from "../document/components";
import { placedPoint, placementTransform } from "../document/componentPlacement";
import { isPocketEdgeRole } from "../document/bodyScopes";
import type { CadDocument, TopologyRef } from "../document/schema";
import { withDisposableScope } from "../kernel/disposableScope";
import type { KernelAdapter, KernelShape, RenderMesh } from "../kernel/KernelAdapter";
import { cross, scale, transformPoint, type AvailableFace, type Point3, type SketchPlaneTransform } from "../sketch/planes";
import type { ProfileSegment, SketchProfile } from "../sketch/profileDetection";
import type { AvailablePocketTreatmentEdge } from "../worker/workerProtocol";
import { stableExtrudeEdgeId } from "./topologyRefs";

type PlaneResolution = {
  transforms: ReadonlyMap<string, SketchPlaneTransform>;
  pocketFloorProfiles?: ReadonlyMap<string, SketchProfile>;
};
type PocketEdge = AvailablePocketTreatmentEdge & { inward: Point3; outwardNormal: Point3; maxSize: number };

const delta = (a: Point3, b: Point3): Point3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a: Point3, b: Point3): number => a.x * b.x + a.y * b.y + a.z * b.z;
const length = (v: Point3): number => Math.hypot(v.x, v.y, v.z);

function rectangularEdges(document: CadDocument, floor: AvailableFace, planes: PlaneResolution): PocketEdge[] {
  const feature = document.features.find(item => item.id === floor.featureId);
  if (feature?.type !== "extrude" || !floor.bodyId) return [];
  const bodyId = floor.bodyId;
  const rim = planes.transforms.get(feature.sketchId);
  const profile = planes.pocketFloorProfiles?.get(floor.id);
  const segments = profile?.outerLoop.segments;
  if (!rim || !profile || !segments || segments.length !== 4 || profile.innerLoops.length ||
      segments.some(segment => segment.type !== "line" || segment.sourceEntityId && segment.sourceEntityId !== segment.id ||
        document.sketches[feature.sketchId]?.entities[segment.id]?.type !== "line")) return [];
  const points = segments.map(segment => transformPoint(rim, segment.start.x, segment.start.y));
  const sides = points.map((point, i) => delta(points[(i + 1) % points.length], point));
  if (sides.some((side, i) => length(side) < 1e-6 ||
      Math.abs(dot(side, sides[(i + 1) % sides.length])) > 1e-9 * length(side) * length(sides[(i + 1) % sides.length]))) return [];
  const center = transformPoint(rim, (profile.bounds.minX + profile.bounds.maxX) / 2, (profile.bounds.minY + profile.bounds.maxY) / 2);
  const depth = dot(delta(rim.origin, floor.transform.origin), rim.normal);
  return segments.flatMap((segment, i) => {
    const side = sides[i], toward = cross(rim.normal, scale(side, 1 / length(side)));
    const clearance = dot(delta(center, points[i]), toward);
    const inward = scale(toward, Math.sign(clearance));
    return (["pocketRimEdge", "pocketFloorEdge"] as const).map(role => {
      const plane = role === "pocketRimEdge" ? rim : floor.transform;
      return {
        id: stableExtrudeEdgeId(feature.id, role, segment.id), featureId: feature.id, bodyId, role, sourceEntityId: segment.id,
        label: `${feature.name} — pocket ${role === "pocketRimEdge" ? "rim" : "floor"} edge ${i + 1}`,
        start: transformPoint(plane, segment.start.x, segment.start.y), end: transformPoint(plane, segment.end.x, segment.end.y),
        inward, outwardNormal: rim.normal, maxSize: Math.min(depth, 2 * Math.abs(clearance)),
      };
    });
  });
}

/** Track creation and any subsequent loss at each feature stage. Equal edge
 * coordinates cannot revive a reference after a preceding modifier destroyed it. */
export function trackPocketTreatmentEdges(document: CadDocument, planes: PlaneResolution, kernel: KernelAdapter) {
  const retained = new Map<string, { edge: PocketEdge; shape: KernelShape }>();
  const isSharp = (shape: KernelShape, edge: PocketEdge) => kernel.hasSharpStraightEdge?.(shape, edge.start, edge.end) === true;
  return {
    created(floor: AvailableFace, before: KernelShape, after: KernelShape) {
      if (!kernel.hasSharpStraightEdge) return;
      for (const edge of rectangularEdges(document, floor, planes)) {
        if (retained.size === 128) break;
        try {
          if (edge.maxSize > 1e-6 && isSharp(after, edge) && !isSharp(before, edge))
            retained.set(edge.id, { edge, shape: after });
        } catch { /* Incomplete native evidence does not authorize selection. */ }
      }
    },
    retained(affected: readonly string[], bodies: ReadonlyMap<string, { shape: KernelShape }>) {
      for (const [id, entry] of retained) {
        if (!affected.includes(entry.edge.bodyId)) continue;
        const shape = bodies.get(entry.edge.bodyId)?.shape;
        if (shape === entry.shape) continue;
        try {
          if (shape && isSharp(shape, entry.edge)) {
            entry.shape = shape;
            continue;
          }
        } catch { /* An unproved edge must be repaired before use. */ }
        retained.delete(id);
      }
    },
    find(ref: TopologyRef) {
      if (!isPocketEdgeRole(ref.role) || !ref.sourceEntityId) return undefined;
      const id = stableExtrudeEdgeId(ref.featureId, ref.role, ref.sourceEntityId);
      const edge = retained.get(id)?.edge;
      if (ref.transientId === id && (ref.stableHint === undefined || ref.stableHint === id) &&
          edge?.featureId === ref.featureId && edge.role === ref.role &&
          edge.sourceEntityId === ref.sourceEntityId && edge.bodyId === ref.targetBodyId)
        return edge;
    },
    placed(positioned: CadDocument): AvailablePocketTreatmentEdge[] {
      return [...retained.values()].map(({ edge: { inward: _inward, outwardNormal: _normal, maxSize: _size, ...edge } }) => {
        const id = bodyComponentId(positioned, edge.bodyId);
        const placement = placementTransform(id ? positioned.components[id]?.placement : undefined);
        return { ...edge, start: placedPoint(placement, edge.start), end: placedPoint(placement, edge.end) };
      });
    },
  };
}

function toolProfile(size: number, rise: number, operation: "fillet" | "chamfer"): SketchProfile {
  const origin = { x: 0, y: 0 }, across = { x: size, y: 0 }, vertical = { x: 0, y: rise };
  const segments: ProfileSegment[] = [
    { type: "line", id: "across", start: origin, end: across },
    operation === "fillet"
      ? { type: "arc", id: "transition", start: across, end: vertical, center: { x: size, y: rise }, radius: size,
          startAngle: -Math.sign(rise) * Math.PI / 2, sweep: -Math.sign(rise) * Math.PI / 2 }
      : { type: "line", id: "transition", start: across, end: vertical },
    { type: "line", id: "vertical", start: vertical, end: origin },
  ];
  return {
    id: "pocket-edge-section", sketchId: "pocket-edge-tool", signature: "pocket-edge-section",
    outerLoop: { type: "polygon", entityIds: segments.map(segment => segment.id), segments },
    innerLoops: [], holes: [],
    bounds: { minX: 0, maxX: size, minY: Math.min(0, rise), maxY: Math.max(0, rise) },
  };
}

export function treatPocketEdge(
  kernel: KernelAdapter,
  target: { shape: KernelShape; mesh: RenderMesh },
  edge: PocketEdge,
  operation: "fillet" | "chamfer",
  size: number,
): { shape: KernelShape; expectedVolume: number; volumeTolerance: number } {
  const before = target.mesh.geometryAssertions;
  if (!before?.valid || before.solidCount !== 1 || !kernel.hasSharpStraightEdge?.(target.shape, edge.start, edge.end))
    throw new Error("The original sharp pocket edge is unavailable. Reselect an upstream pocket edge.");
  if (size >= edge.maxSize - 1e-7)
    throw new Error("The treatment must fit within the pocket depth and width. Reduce its size.");
  const floor = edge.role === "pocketFloorEdge";
  const u = scale(edge.inward, floor ? 1 : -1), v = edge.outwardNormal, normal = cross(u, v);
  const segment = delta(edge.end, edge.start), span = length(segment);
  const origin = dot(segment, normal) > 0 ? edge.start : edge.end;
  const change = span * size * size * (operation === "fillet" ? 1 - Math.PI / 4 : 0.5);
  const volumeTolerance = Math.max(1e-9, before.volume * 1e-10);
  if (change <= volumeTolerance)
    throw new Error("The treatment is too small to prove a solid change. Increase its size.");
  return withDisposableScope(scope => {
    // A rectangular pocket supplies two orthogonal support faces, so the
    // treatment is a true analytic prism over the complete authored edge.
    const tool = kernel.extrudeProfile(toolProfile(size, floor ? size : -size, operation), span, { origin, u, v, normal });
    scope.use({ delete: () => kernel.disposeShape?.(tool) });
    const shape = floor ? kernel.fuse(target.shape, tool) : kernel.cut(target.shape, tool);
    return { shape, expectedVolume: before.volume + (floor ? change : -change), volumeTolerance };
  });
}
