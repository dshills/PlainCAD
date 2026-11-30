import type { RevolveFeature } from "../document/schema";
import { resolveRevolveAxis } from "../features/revolveAxis";
import { dot, subtract } from "../kernel/occtGeometry";
import { orientedSegments } from "../kernel/profileMesh";
import { evaluateExpressionRef } from "../parameters/expressionEvaluator";
import type { Quantity } from "../parameters/units";
import { cross, scale, transformPoint, type AvailableFace, type Point3, type SketchPlaneTransform } from "./planes";
import type { SketchProfile } from "./profileDetection";
import type { ResolvedSketch } from "./SketchSolver";
import { KERNEL_LINEAR_TOLERANCE } from "./tolerances";

export function revolvePlanes(
  owner: RevolveFeature, profile: SketchProfile, solved: ResolvedSketch,
  plane: SketchPlaneTransform, parameters: Record<string, Quantity>,
): AvailableFace[] {
  const angle = evaluateExpressionRef(owner.angle, { parameters });
  if (angle.error || angle.quantity?.dimension !== "angle") return [];
  const axis = resolveRevolveAxis(owner.axis, solved, plane, profile, angle.quantity.value);
  const faces: AvailableFace[] = [];
  const add = (role: string, label: string, origin: Point3, u: Point3, normal: Point3) => {
    faces.push({ id: `revolve:${owner.id}:${role}`, featureId: owner.id, label: `${owner.name} — ${label}`,
      transform: { origin, u, v: cross(normal, u), normal } });
  };
  const { minX, minY, maxX, maxY } = profile.bounds;
  const sample = transformPoint(plane, (minX + maxX) / 2, (minY + maxY) / 2);
  const delta = subtract(sample, axis.origin);
  const radial = subtract(delta, scale(axis.direction, dot(delta, axis.direction)));
  const r = Math.hypot(radial.x, radial.y, radial.z);
  if (r <= KERNEL_LINEAR_TOLERANCE) return [];
  const u = scale(radial, 1 / r), tangent = cross(axis.direction, u);
  if (angle.quantity.value < 2 * Math.PI - 1e-9) {
    const c = Math.cos(angle.quantity.value), s = Math.sin(angle.quantity.value);
    const rotated = (a: Point3, b: Point3) => ({ x: c * a.x + s * b.x, y: c * a.y + s * b.y, z: c * a.z + s * b.z });
    add("start", "start face", axis.origin, u, scale(tangent, -1));
    add("end", "end face", axis.origin, rotated(u, tangent), rotated(tangent, scale(u, -1)));
  }
  for (const edge of orientedSegments(profile.outerLoop, false)) {
    if (edge.type !== "line") continue;
    const start = transformPoint(plane, edge.start.x, edge.start.y);
    const end = transformPoint(plane, edge.end.x, edge.end.y);
    const direction = subtract(end, start);
    if (Math.abs(dot(direction, axis.direction)) > KERNEL_LINEAR_TOLERANCE ||
        Math.abs(dot(direction, u)) <= KERNEL_LINEAR_TOLERANCE) continue;
    const depth = dot(subtract(start, axis.origin), axis.direction);
    const origin = { x: axis.origin.x + depth * axis.direction.x, y: axis.origin.y + depth * axis.direction.y,
      z: axis.origin.z + depth * axis.direction.z };
    const outward = dot(cross(direction, plane.normal), axis.direction);
    add(`radial:${edge.id}`, `radial face ${edge.id}`, origin, u, scale(axis.direction, Math.sign(outward)));
  }
  return faces.filter(face => !faces.some(other => face !== other &&
    Math.abs(dot(face.transform.normal, other.transform.normal)) > 1 - 1e-9 &&
    Math.abs(dot(face.transform.normal, subtract(face.transform.origin, other.transform.origin))) <= KERNEL_LINEAR_TOLERANCE));
}
