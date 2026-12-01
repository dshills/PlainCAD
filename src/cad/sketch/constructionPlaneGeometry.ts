import { evaluateExpressionRef } from "../parameters/expressionEvaluator";
import type { ExpressionRef } from "../document/schema";
import type { Quantity } from "../parameters/units";
import type { ResolvedArc, ResolvedLine } from "./SketchSolver";
import { cross, dot, scale, subtract, sketchVectorToWorld, transformPoint, type Point3, type SketchPlaneTransform } from "./planes";
import { KERNEL_LINEAR_TOLERANCE } from "./tolerances";

function unit(vector: Point3): Point3 {
  const length = Math.hypot(vector.x, vector.y, vector.z);
  if (!Number.isFinite(length) || length <= KERNEL_LINEAR_TOLERANCE)
    throw new Error("Construction reference has no usable direction. Reselect a straight edge or path segment.");
  return scale(vector, 1 / length);
}

export function angledPlane(cap: SketchPlaneTransform, line: ResolvedLine, angle: ExpressionRef, parameters: Record<string, Quantity>): SketchPlaneTransform {
  const evaluated = evaluateExpressionRef(angle, { parameters });
  if (evaluated.error || evaluated.quantity?.dimension !== "angle" ||
      !Number.isFinite(evaluated.quantity.value) || Math.abs(evaluated.quantity.value) > 2 * Math.PI + 1e-8)
    throw new Error(evaluated.error ?? "Plane angle must be between −360° and 360°.");
  const start = transformPoint(cap, line.start.x, line.start.y);
  const end = transformPoint(cap, line.end.x, line.end.y);
  const u = unit(subtract(end, start));
  const radians = evaluated.quantity.value;
  const rotated = cross(u, cap.normal);
  const normal = unit({
    x: Math.cos(radians) * cap.normal.x + Math.sin(radians) * rotated.x,
    y: Math.cos(radians) * cap.normal.y + Math.sin(radians) * rotated.y,
    z: Math.cos(radians) * cap.normal.z + Math.sin(radians) * rotated.z,
  });
  return { origin: start, u, v: cross(normal, u), normal };
}

export function midplane(first: SketchPlaneTransform, second: SketchPlaneTransform): SketchPlaneTransform {
  if (Math.abs(Math.abs(dot(first.normal, second.normal)) - 1) > 1e-8)
    throw new Error("Midplane requires two parallel planar faces. Reselect one of its faces.");
  const gap = dot(subtract(second.origin, first.origin), first.normal);
  if (!Number.isFinite(gap) || Math.abs(gap) <= KERNEL_LINEAR_TOLERANCE)
    throw new Error("Midplane requires separate planar faces. Reselect one of its faces.");
  return { ...first, origin: transformPoint(first, 0, 0, gap / 2) };
}

export function pathNormalPlane(path: SketchPlaneTransform, segment: ResolvedLine | ResolvedArc): SketchPlaneTransform {
  const tangent = "sweep" in segment
    ? { x: -Math.sin(segment.startAngle) * Math.sign(segment.sweep), y: Math.cos(segment.startAngle) * Math.sign(segment.sweep) }
    : { x: segment.end.x - segment.start.x, y: segment.end.y - segment.start.y };
  const normal = unit(sketchVectorToWorld(path, tangent.x, tangent.y));
  return { origin: transformPoint(path, segment.start.x, segment.start.y), u: path.normal, v: cross(normal, path.normal), normal };
}
