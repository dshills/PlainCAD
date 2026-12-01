import type { Sketch, UnitSettings } from "../document/schema";
import { createId } from "../document/ids";
import { evaluateExpressionRef } from "../parameters/expressionEvaluator";
import type { Quantity } from "../parameters/units";
import { addArc, addConstraint, addLine, addPoint, setConstruction } from "./SketchModel";
import { solveSketch, type ResolvedSketch } from "./SketchSolver";
import { distance2d, type CanvasPoint } from "./canvasGeometry";
import { withCanvasDimension } from "./canvasDimensions";
import { replaceSketchPointReference, sketchPointReferences } from "./entityReferences";
import { MIN_ENTITY_SIZE, SKETCH_TOLERANCE } from "./tolerances";
import { slotEndpoints, filletArcFromRays, filletSupportId, FILLET_ARC_PREFIX, FILLET_GUIDE_PREFIX, SLOT_CENTER_POINT_PREFIX } from "./roundedSketchSeeds";

const mm = (value: number) => `${value.toFixed(12)}mm`;

export function slotCorners(start: CanvasPoint, end: CanvasPoint, handle: CanvasPoint) {
  const length = distance2d(start, end);
  if (length <= MIN_ENTITY_SIZE) throw new Error("Choose distinct slot centers.");
  const nx = (start.y - end.y) / length;
  const ny = (end.x - start.x) / length;
  const radius = Math.abs((handle.x - start.x) * nx + (handle.y - start.y) * ny);
  return { radius, ...slotEndpoints(start, end, radius) };
}

function checkDrivingSketch(sketch: Sketch) {
  if (sketch.solveMode === "validate" && Object.keys(sketch.entities).length)
    throw new Error("Use a driving sketch for Slots and Sketch Fillet. Existing sketch constraints are in validation mode.");
}

function ensureRoundSolved(sketch: Sketch, parameters: Record<string, Quantity>) {
  const result = solveSketch(sketch, parameters);
  const error = result.errors.find(item => item.severity === "error");
  if (error) throw new Error(error.message);
  return result;
}

function addPosition(sketch: Sketch, point: CanvasPoint, construction = false, prefix?: string) {
  if (Math.max(Math.abs(point.x), Math.abs(point.y)) > 1e8)
    throw new Error("The rounded geometry exceeds the sketch coordinate limits.");
  const result = addPoint(sketch, mm(point.x), mm(point.y), prefix);
  return { ...result, sketch: construction ? setConstruction(result.sketch, result.pointId, true) : result.sketch };
}

export function addSlot(
  sketch: Sketch,
  solved: ResolvedSketch,
  [start, end, handle]: CanvasPoint[],
  construction: boolean,
  width: string | undefined,
  parameters: Record<string, Quantity>,
  unit: UnitSettings["length"],
) {
  checkDrivingSketch(sketch);
  const geometry = slotCorners(start, end, handle);
  if (geometry.radius * 2 <= MIN_ENTITY_SIZE) throw new Error("Move away from the centerline or enter a positive slot width.");
  const centerA = addPosition({ ...sketch, solveMode: "driving" }, start, true, SLOT_CENTER_POINT_PREFIX);
  const centerB = addPosition(centerA.sketch, end, true, SLOT_CENTER_POINT_PREFIX);
  const a = addPosition(centerB.sketch, geometry.a);
  const b = addPosition(a.sketch, geometry.b);
  const c = addPosition(b.sketch, geometry.c);
  const d = addPosition(c.sketch, geometry.d);
  const first = addLine(d.sketch, a.pointId, b.pointId);
  const second = addLine(first.sketch, c.pointId, d.pointId);
  const capA = addArc(second.sketch, centerA.pointId, d.pointId, a.pointId, true);
  const capB = addArc(capA.sketch, centerB.pointId, b.pointId, c.pointId, true);
  let next = addConstraint(capB.sketch, "fixed", { pointIds: [centerA.pointId] });
  next = addConstraint(next, "fixed", { pointIds: [centerB.pointId] });
  next = addConstraint(next, "parallel", { entityIds: [first.lineId, second.lineId] });
  for (const [line, arc, point] of [
    [first.lineId, capA.arcId, a.pointId], [first.lineId, capB.arcId, b.pointId],
    [second.lineId, capB.arcId, c.pointId], [second.lineId, capA.arcId, d.pointId],
  ]) next = addConstraint(next, "tangent", { entityIds: [line, arc], pointIds: [point] });
  if (construction)
    for (const id of [first.lineId, second.lineId, capA.arcId, capB.arcId])
      next = setConstruction(next, id, true);
  next = withCanvasDimension(next, {
    type: "diameter",
    refs: [capA.arcId],
    expression: width?.trim() || mm(2 * geometry.radius),
    authoredUnit: unit,
  });
  const after = ensureRoundSolved(next, parameters);
  for (const point of Object.values(solved.points))
    if (!after.points[point.id] || distance2d(point, after.points[point.id]) > SKETCH_TOLERANCE)
      throw new Error("This slot would move existing sketch geometry.");
  return { sketch: next, endpoint: undefined };
}

export function sketchFilletGeometry(
  sketch: Sketch,
  solved: ResolvedSketch,
  lineIds: readonly string[],
  radiusExpression: string,
  parameters: Record<string, Quantity>,
  unit: UnitSettings["length"],
) {
  checkDrivingSketch(sketch);
  const [first, second] = lineIds.map(id => solved.lines.find(line => line.id === id));
  if (lineIds.length !== 2 || !first || !second || first.id === second.id || first.construction || second.construction)
    throw new Error("Select two distinct profile lines.");
  const corner = [first.start, first.end].find(point => point.id === second.start.id || point.id === second.end.id);
  if (!corner) throw new Error("The two lines must share an endpoint. Snap their endpoints together first.");
  const touchesCorner = Object.values(sketch.entities).filter(entity =>
    sketchPointReferences(entity).some(ref => ref.pointId === corner.id));
  if (touchesCorner.length !== 2) throw new Error("The corner is shared by other geometry. Choose a corner with exactly two lines.");
  const a = first.start.id === corner.id ? first.end : first.start;
  const b = second.start.id === corner.id ? second.end : second.start;
  const editable = new Set([first.id, second.id, corner.id, a.id, b.id]);
  if (sketch.projections?.some(link => link.members.some(member => editable.has(member.targetEntityId))))
    throw new Error("Linked projection geometry cannot be trimmed. Draw a local corner first.");
  const touchesEdit = (item: { entityIds: string[]; pointIds?: string[] }) =>
    [...item.entityIds, ...(item.pointIds ?? [])].some(id => editable.has(id));
  if (sketch.dimensions.some(touchesEdit) || sketch.constraints.some(item =>
    touchesEdit(item) && item.type !== "horizontal" && item.type !== "vertical"))
    throw new Error("Remove dimensions or constraints on this corner before filleting. Horizontal and vertical constraints can stay.");
  for (const point of [corner, a, b]) {
    const seed = sketch.entities[point.id];
    if (seed.type !== "point" || [seed.x, seed.y].some((ref, index) => {
      const value = evaluateExpressionRef(ref, { parameters }).quantity?.value;
      return value === undefined || Math.abs(value - (index ? point.y : point.x)) > SKETCH_TOLERANCE;
    })) throw new Error("Sketch Fillet needs lines at their authored positions. Choose a corner whose endpoints have not moved in the solver.");
  }
  const evaluated = evaluateExpressionRef({ expression: radiusExpression, authoredUnit: unit }, { parameters });
  const radius = evaluated.quantity?.value;
  if (evaluated.error || evaluated.quantity?.dimension !== "length" || radius === undefined || radius <= MIN_ENTITY_SIZE)
    throw new Error(evaluated.error ?? "Enter a positive fillet radius.");
  return { first, second, corner, a, b, ...filletArcFromRays(corner, a, b, radius) };
}

export function addSketchFillet(
  sketch: Sketch,
  solved: ResolvedSketch,
  lineIds: readonly string[],
  radius: string,
  parameters: Record<string, Quantity>,
  unit: UnitSettings["length"],
) {
  const geometry = sketchFilletGeometry(sketch, solved, lineIds, radius, parameters, unit);
  const { first, second, corner } = geometry;
  const a = addPosition({ ...sketch, solveMode: "driving" }, geometry.start);
  const b = addPosition(a.sketch, geometry.end);
  const center = addPosition(b.sketch, geometry.center, true);
  const arc = addArc(center.sketch, center.pointId, a.pointId, b.pointId, geometry.clockwise, FILLET_ARC_PREFIX);
  let next = setConstruction(arc.sketch, corner.id, true);
  next = addConstraint(next, "fixed", { pointIds: [corner.id, geometry.a.id, geometry.b.id] }, filletSupportId(arc.arcId));
  for (const [line, other, trimmed] of [
    [first, geometry.a, a.pointId], [second, geometry.b, b.pointId],
  ] as const) {
    next = replaceSketchPointReference(next, line.id, line.start.id === corner.id ? "startPointId" : "endPointId", trimmed);
    const orthogonal = sketch.constraints.some(constraint =>
      (constraint.type === "horizontal" || constraint.type === "vertical") && constraint.entityIds.includes(line.id));
    if (!orthogonal) {
      const guide = addLine(next, corner.id, other.id, FILLET_GUIDE_PREFIX);
      next = setConstruction(guide.sketch, guide.lineId, true);
      next = addConstraint(next, "parallel", { entityIds: [line.id, guide.lineId] }, createId(FILLET_GUIDE_PREFIX));
    }
    next = addConstraint(next, "tangent", { entityIds: [line.id, arc.arcId], pointIds: [trimmed] });
  }
  next = withCanvasDimension(next, { type: "radius", refs: [arc.arcId], expression: radius, authoredUnit: unit });
  const after = ensureRoundSolved(next, parameters);
  for (const point of Object.values(solved.points))
    if (!after.points[point.id] || distance2d(point, after.points[point.id]) > SKETCH_TOLERANCE)
      throw new Error("This fillet would move existing sketch geometry.");
  return { sketch: next, arcId: arc.arcId };
}
