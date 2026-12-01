import type { Sketch, SketchArc, SketchDimension } from "../document/schema";
import type { CanvasPoint } from "./canvasGeometry";
import { MIN_ENTITY_SIZE } from "./tolerances";

export const SLOT_CENTER_POINT_PREFIX = "slotCenter";
export const FILLET_ARC_PREFIX = "sketchFillet";
export const FILLET_GUIDE_PREFIX = "sketchFilletGuide";
export const FILLET_SUPPORT_PREFIX = "sketchFilletSupport";
export function hasRoundedPrefix(id: string, prefix: string): boolean {
  return id.slice(id.lastIndexOf(":") + 1).startsWith(`${prefix}_`);
}
export function filletSupportId(arcId: string): string {
  const offset = arcId.lastIndexOf(":") + 1;
  return `${arcId.slice(0, offset)}${FILLET_SUPPORT_PREFIX}_${arcId.slice(offset)}`;
}
export function filletSupportArc(id: string): string | undefined {
  if (!hasRoundedPrefix(id, FILLET_SUPPORT_PREFIX)) return;
  const offset = id.lastIndexOf(":") + 1;
  return id.slice(0, offset) + id.slice(offset + FILLET_SUPPORT_PREFIX.length + 1);
}

function offset(point: CanvasPoint, x: number, y: number): CanvasPoint {
  return { x: point.x + x, y: point.y + y };
}

export function slotEndpoints(start: CanvasPoint, end: CanvasPoint, radius: number) {
  const length = Math.hypot(end.x - start.x, end.y - start.y);
  if (length <= MIN_ENTITY_SIZE) throw new Error("Choose distinct slot centers.");
  const x = (start.y - end.y) / length * radius;
  const y = (end.x - start.x) / length * radius;
  return {
    a: offset(start, x, y), b: offset(end, x, y),
    c: offset(end, -x, -y), d: offset(start, -x, -y),
  };
}

export function filletArcFromRays(corner: CanvasPoint, a: CanvasPoint, b: CanvasPoint, radius: number) {
  const lengthA = Math.hypot(a.x - corner.x, a.y - corner.y);
  const lengthB = Math.hypot(b.x - corner.x, b.y - corner.y);
  if (Math.min(lengthA, lengthB) <= MIN_ENTITY_SIZE) throw new Error("Choose two nonzero lines.");
  const ux = (a.x - corner.x) / lengthA, uy = (a.y - corner.y) / lengthA;
  const vx = (b.x - corner.x) / lengthB, vy = (b.y - corner.y) / lengthB;
  const turn = ux * vy - uy * vx;
  if (Math.abs(turn) < 1e-5) throw new Error("Choose a non-collinear corner.");
  const dot = ux * vx + uy * vy;
  const trim = dot === 0 ? radius : radius / Math.tan(Math.atan2(Math.abs(turn), dot) / 2);
  if (trim <= MIN_ENTITY_SIZE || trim >= Math.min(lengthA, lengthB) - MIN_ENTITY_SIZE)
    throw new Error("The radius must leave both trimmed lines with positive length.");
  const start = offset(corner, ux * trim, uy * trim);
  const end = offset(corner, vx * trim, vy * trim);
  const center = offset(start, -uy * radius * Math.sign(turn), ux * radius * Math.sign(turn));
  return { start, end, center, clockwise: turn > 0 };
}

function farEndpoint(sketch: Sketch, arc: SketchArc, endpoint: string) {
  const tangent = sketch.constraints.find(constraint => constraint.type === "tangent" &&
    constraint.entityIds.includes(arc.id) && constraint.pointIds?.[0] === endpoint);
  const line = tangent?.entityIds.map(id => sketch.entities[id]).find(entity => entity?.type === "line");
  if (line?.startPointId === endpoint) return line.endPointId;
  if (line?.endPointId === endpoint) return line.startPointId;
}

export function filletSupport(sketch: Sketch, arc: SketchArc) {
  if (!hasRoundedPrefix(arc.id, FILLET_ARC_PREFIX)) return;
  const constraint = sketch.constraints.find(item => item.id === filletSupportId(arc.id) &&
    item.type === "fixed" && item.entityIds.length === 0 && item.pointIds?.length === 3);
  if (!constraint?.pointIds) return;
  const [corner, first, second] = constraint.pointIds;
  return { constraint, corner, first, second };
}

/** Seed the generated layouts exactly before evaluating their ordinary constraints.
 * Reusing small numerical residuals as CAD coordinates can break exact kernel
 * primitives. A changed or incomplete layout falls back to the general solver.
 */
export function seedRoundedDimension(
  sketch: Sketch,
  dimension: SketchDimension,
  size: number,
  point: (id: string) => CanvasPoint,
  set: (id: string, value: CanvasPoint) => void,
  setRadius: (arcId: string, radius: number) => void,
) {
  const arc = sketch.entities[dimension.entityIds[0]];
  if (dimension.entityIds.length !== 1 || arc?.type !== "arc") return;
  if (dimension.type === "diameter" && hasRoundedPrefix(arc.centerPointId, SLOT_CENTER_POINT_PREFIX)) {
    const first = farEndpoint(sketch, arc, arc.startPointId);
    const second = farEndpoint(sketch, arc, arc.endPointId);
    if (!first || !second) return;
    const other = Object.values(sketch.entities).find(entity => entity.type === "arc" && entity.clockwise === arc.clockwise &&
      hasRoundedPrefix(entity.centerPointId, SLOT_CENTER_POINT_PREFIX) && entity.startPointId === second && entity.endPointId === first);
    if (other?.type !== "arc" || farEndpoint(sketch, other, second) !== arc.endPointId ||
        farEndpoint(sketch, other, first) !== arc.startPointId) return;
    const anchored = (id: string) => sketch.constraints.some(constraint =>
      constraint.type === "fixed" && constraint.entityIds.length === 0 && constraint.pointIds?.length === 1 && constraint.pointIds[0] === id);
    if (![arc.centerPointId, other.centerPointId].every(anchored)) return;
    // Mirrored copies reverse both caps and swap the two flank positions.
    const { a, b, c, d } = slotEndpoints(point(arc.centerPointId), point(other.centerPointId), (arc.clockwise ? size : -size) / 2);
    set(arc.startPointId, d);
    set(arc.endPointId, a);
    set(other.startPointId, b);
    set(other.endPointId, c);
    setRadius(arc.id, size / 2);
    setRadius(other.id, size / 2);
  } else if (dimension.type === "radius" && hasRoundedPrefix(arc.id, FILLET_ARC_PREFIX)) {
    const supports = filletSupport(sketch, arc);
    if (!supports || supports.first !== farEndpoint(sketch, arc, arc.startPointId) ||
        supports.second !== farEndpoint(sketch, arc, arc.endPointId)) return;
    const layout = filletArcFromRays(point(supports.corner), point(supports.first), point(supports.second), size);
    if (layout.clockwise !== arc.clockwise) throw new Error("The fillet corner reversed. Remove the fillet and recreate it on the current corner.");
    set(arc.startPointId, layout.start);
    set(arc.endPointId, layout.end);
    set(arc.centerPointId, layout.center);
    setRadius(arc.id, size);
  }
}
