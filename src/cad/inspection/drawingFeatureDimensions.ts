import { targetBodyIds } from "../document/bodyScopes";
import { pocketFloorId } from "../document/faceReferences";
import { stableBodyIdForFeature } from "../document/ids";
import type { CadDocument } from "../document/schema";
import {
  drawingHoleKey, drawingPocketEdgeKey, isDrawingHoleRef, isDrawingReferenceId,
  SHOP_DRAWING_VIEWS, type DrawingFeatureDimension, type DrawingHoleRef, type ShopDrawingView,
} from "../document/shopDrawingLayouts";
import { documentTimeline } from "../document/timelineOrdering";
import type { BoundingBox } from "../kernel/KernelAdapter";
import type { NativeBore } from "../kernel/nativeDrawing";
import { evaluateExpressionRef } from "../parameters/expressionEvaluator";
import { dot, subtract } from "../kernel/occtGeometry";
import { scale, transformPoint, type Point3 } from "../sketch/planes";
import type { RebuildResult } from "../worker/workerProtocol";
import { DRAWING_VIEWS, projectDrawingPoint, type DrawingRect, type Point, type Point2 } from "./drawingGeometry";
import { sheetPath, sheetText } from "./drawingSheet";
import { MAX_FEATURE_PICKS, type DrawingFeaturePick } from "./drawingFeaturePicks";

type FeatureAnchor =
  | { kind: "hole"; hole: DrawingHoleRef; center: Point; normal: Point; label: string }
  | { kind: "pocket-width"; edgeId: string; start: Point; end: Point; normal: Point; label: string }
  | { kind: "pocket-depth"; featureId: string; start: Point; end: Point; normal: Point; label: string };

const directionTolerance = 1e-8;
const measurementTolerance = 1e-6;
const tuple = (point: Point3): Point => [point.x, point.y, point.z];
const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

function matchingBoreEntrance(bore: NativeBore, center: Point, direction: Point, diameter: number): Point | undefined {
  const alignment = dot({ x: bore.direction[0], y: bore.direction[1], z: bore.direction[2] },
    { x: direction[0], y: direction[1], z: direction[2] });
  if (Math.abs(bore.diameter - diameter) > measurementTolerance ||
      Math.abs(Math.abs(alignment) - 1) > directionTolerance) return;
  const entrance = bore.start.map((coordinate, axis) =>
    coordinate + (alignment < 0 ? bore.length * bore.direction[axis] : 0)) as Point;
  if (distance(center, entrance) <= measurementTolerance) return entrance;
}

export function drawingFeatureAnchors(
  document: CadDocument, result: RebuildResult, bodyId: string, bores: readonly NativeBore[],
): FeatureAnchor[] {
  // A current matching cylinder alone cannot distinguish a filled and redrilled
  // feature. Limit hole ownership to the final uninterrupted series of Hole
  // cuts on this body, where no later operation can add back material.
  const modifiers = documentTimeline(document).flatMap(item => item.kind === "feature" &&
    !item.feature.suppressed && targetBodyIds(item.feature).includes(bodyId) ? [item.feature] : []);
  const holes: { anchor: Extract<FeatureAnchor, { kind: "hole" }>; boreIndex: number }[] = [];
  for (const feature of [...modifiers].reverse()) {
    if (feature.type !== "hole") break;
    if (targetBodyIds(feature).length !== 1) continue;
    const plane = result.sketchPlanes?.[feature.sketchId], sketch = result.solvedSketches?.[feature.sketchId];
    const diameter = evaluateExpressionRef(feature.diameter, { parameters: result.parameterValues ?? {} }).quantity;
    if (!plane || !sketch || diameter?.dimension !== "length") continue;
    const direction = tuple(scale(plane.normal, feature.direction === "negative" ? -1 : 1));
    for (const [index, centerPointId] of feature.centerPointIds.entries()) {
      const point = sketch.points[centerPointId];
      if (!point) continue;
      const center = tuple(transformPoint(plane, point.x, point.y));
      const matches = bores.flatMap((bore, boreIndex) => {
        const entrance = matchingBoreEntrance(bore, center, direction, diameter.value);
        return entrance ? [{ entrance, boreIndex }] : [];
      });
      if (matches.length !== 1) continue;
      holes.push({
        boreIndex: matches[0].boreIndex,
        anchor: {
          kind: "hole", hole: { featureId: feature.id, centerPointId }, center: matches[0].entrance, normal: direction,
          label: `${feature.name.slice(0, 128)} center ${index + 1}`,
        },
      });
    }
  }
  const boreUse = new Map<number, number>();
  for (const { boreIndex } of holes) boreUse.set(boreIndex, (boreUse.get(boreIndex) ?? 0) + 1);
  const anchors: FeatureAnchor[] = holes.filter(hole => boreUse.get(hole.boreIndex) === 1).map(hole => hole.anchor);
  const faces = result.availableFaces ?? [];
  const reportedEdges = (result.availablePocketEdges ?? []).filter(edge => edge.bodyId === bodyId);
  for (const feature of modifiers) {
    if (feature.type !== "extrude") continue;
    const floor = faces.find(face => face.id === pocketFloorId(feature.id) && face.bodyId === bodyId);
    if (!floor) continue;
    const profile = result.profiles?.[feature.sketchId]?.find(item =>
      item.id === feature.profileId || item.alternateIds?.includes(feature.profileId));
    const segments = profile?.outerLoop.segments;
    if (segments?.length !== 4) continue;
    const edges = segments.flatMap(segment => {
      if (segment.type !== "line") return [];
      const matches = reportedEdges.filter(edge => edge.id === `pocket:${feature.id}:floor:${segment.id}`);
      if (matches.length !== 1) return [];
      const [edge] = matches;
      const start = transformPoint(floor.transform, segment.start.x, segment.start.y);
      const end = transformPoint(floor.transform, segment.end.x, segment.end.y);
      return distance(tuple(start), tuple(edge.start)) <= measurementTolerance &&
        distance(tuple(end), tuple(edge.end)) <= measurementTolerance ? [edge] : [];
    });
    if (edges.length !== 4) continue;
    const directions = edges.map(edge => subtract(edge.end, edge.start)).map(direction => {
      const magnitude = Math.hypot(direction.x, direction.y, direction.z);
      return magnitude > measurementTolerance ? scale(direction, 1 / magnitude) : undefined;
    });
    if (!directions.every((direction, index) => {
      const next = directions[(index + 1) % directions.length];
      return direction && next && Math.abs(dot(direction, next)) <= directionTolerance;
    })) continue;

    const label = feature.name.slice(0, 128), normal = tuple(floor.transform.normal);
    anchors.push(...edges.map((edge, index): FeatureAnchor => ({
      kind: "pocket-width", edgeId: drawingPocketEdgeKey(feature.id, segments[index].id), start: tuple(edge.start), end: tuple(edge.end), normal,
      label: `${label} floor edge ${index + 1}`,
    })));

    // Depth is anchored to the currently retained entry plane. Only intervening
    // Hole cuts are allowed after the pocket, so a later face/cavity edit cannot
    // silently change what should be considered the mouth of this pocket.
    if (modifiers.slice(modifiers.indexOf(feature) + 1).some(item => item.type !== "hole")) continue;
    const source = document.sketches[feature.sketchId]?.plane;
    if (source?.type !== "face") continue;
    const entrance = faces.find(face => face.featureId === source.featureId && face.id === source.stableFaceId &&
      (face.bodyId ?? stableBodyIdForFeature(face.featureId)) === bodyId);
    if (!entrance || dot(entrance.transform.normal, floor.transform.normal) < 1 - directionTolerance) continue;
    const depth = dot(subtract(entrance.transform.origin, floor.transform.origin), floor.transform.normal);
    if (depth <= measurementTolerance) continue;
    const end = edges.reduce<Point>((sum, edge) =>
      [sum[0] + edge.start.x / 4, sum[1] + edge.start.y / 4, sum[2] + edge.start.z / 4], [0, 0, 0]);
    const start = end.map((coordinate, axis) => coordinate + depth * normal[axis]) as Point;
    anchors.push({ kind: "pocket-depth", featureId: feature.id, start, end, normal, label: `${label} depth` });
  }
  return anchors;
}

type DrawingViews = Record<ShopDrawingView, DrawingRect>;
const project = (point: Point, bounds: BoundingBox, view: ShopDrawingView, rect: DrawingRect): Point2 => {
  const [x, y] = projectDrawingPoint(point, bounds, DRAWING_VIEWS[view], rect);
  return [x, y];
};
const visibleIn = (anchor: FeatureAnchor, view: ShopDrawingView) => {
  const alignment = Math.abs(anchor.normal[DRAWING_VIEWS[view].depthAxis]);
  return anchor.kind === "pocket-depth" ? alignment <= directionTolerance : alignment >= 1 - directionTolerance;
};

export function drawingFeaturePicks(anchors: readonly FeatureAnchor[], bounds: BoundingBox, rects: DrawingViews) {
  return SHOP_DRAWING_VIEWS.flatMap(view => anchors.flatMap((anchor): DrawingFeaturePick[] => {
    if (!visibleIn(anchor, view)) return [];
    const point = (position: Point) => project(position, bounds, view, rects[view]);
    const placement = { label: anchor.label, view };
    // Older project files can contain source IDs longer than an annotation
    // can store. Keep the ordinary drawing available and omit those targets.
    if (anchor.kind === "hole") return isDrawingHoleRef(anchor.hole)
      ? [{ ...placement, kind: anchor.kind, hole: anchor.hole, start: point(anchor.center) }] : [];
    const segment = { ...placement, start: point(anchor.start), end: point(anchor.end) };
    if (anchor.kind === "pocket-width") return isDrawingReferenceId(anchor.edgeId)
      ? [{ ...segment, kind: anchor.kind, edgeId: anchor.edgeId }] : [];
    return isDrawingReferenceId(anchor.featureId)
      ? [{ ...segment, kind: anchor.kind, featureId: anchor.featureId }] : [];
  })).slice(0, MAX_FEATURE_PICKS);
}

export function drawFeatureDimension(
  dimension: DrawingFeatureDimension, anchors: readonly FeatureAnchor[], bounds: BoundingBox, rect: DrawingRect,
) {
  const view = DRAWING_VIEWS[dimension.view];
  const live = anchors.filter(anchor => visibleIn(anchor, dimension.view));
  const findHole = (reference: DrawingHoleRef) => live.find(
    (anchor): anchor is Extract<FeatureAnchor, { kind: "hole" }> =>
      anchor.kind === "hole" && drawingHoleKey(anchor.hole) === drawingHoleKey(reference));
  let a: Point, b: Point, label: string;
  switch (dimension.kind) {
    case "hole-location": {
      const hole = findHole(dimension.hole);
      if (!hole) return;
      const axis = dimension.axis === "horizontal" ? view.xAxis : view.yAxis;
      a = [...hole.center];
      a[axis] = bounds.min[axis];
      b = hole.center;
      label = `${"XYZ"[axis]} from min ${"XYZ"[axis]}`;
      break;
    }
    case "hole-spacing": {
      const first = findHole(dimension.first), second = findHole(dimension.second);
      if (!first || !second) return;
      a = [...first.center];
      a[view.depthAxis] = second.center[view.depthAxis];
      b = second.center;
      label = "Center spacing";
      break;
    }
    case "pocket-width": {
      const edge = live.find(anchor => anchor.kind === "pocket-width" && anchor.edgeId === dimension.edgeId);
      if (edge?.kind !== "pocket-width") return;
      ({ start: a, end: b } = edge);
      label = "Pocket width";
      break;
    }
    case "pocket-depth": {
      const depth = live.find(anchor => anchor.kind === "pocket-depth" && anchor.featureId === dimension.featureId);
      if (depth?.kind !== "pocket-depth") return;
      ({ start: a, end: b } = depth);
      label = "Pocket depth";
      break;
    }
  }
  const length = distance(a, b);
  if (length <= measurementTolerance) throw new Error("Dimension endpoints coincide in this view. Choose another target or view.");
  if (dimension.tolerance && dimension.tolerance.lower >= length) throw new Error("Lower tolerance must be smaller than the measured dimension.");
  return featureDimensionMarks(
    dimension, project(a, bounds, dimension.view, rect), project(b, bounds, dimension.view, rect), label, length,
  );
}

function featureDimensionMarks(dimension: DrawingFeatureDimension, a: Point2, b: Point2, label: string, length: number) {
  // Canonical orientation keeps the offset stable when the user picks the same
  // pair in reverse order. Snap the witness lines to the measured geometry.
  if (a[0] > b[0] || (Math.abs(a[0] - b[0]) < 1e-7 && a[1] > b[1])) [a, b] = [b, a];
  const delta = [b[0] - a[0], b[1] - a[1]], span = Math.hypot(...delta);
  if (span <= 1e-9) throw new Error("Choose a drawing view where the dimension is visible.");
  const normal: Point2 = [-delta[1] / span, delta[0] / span];
  const offset = 12 + 30 * dimension.offset;
  const shifted = (point: Point2, shift: number): Point2 =>
    [point[0] + normal[0] * shift, point[1] + normal[1] * shift];
  const first = shifted(a, offset), second = shifted(b, offset);
  const tick = (point: Point2): [Point2, Point2] =>
    [[point[0] - 3, point[1] + 3], [point[0] + 3, point[1] - 3]];
  const limits = dimension.tolerance;
  const tolerance = limits ? limits.lower === limits.upper ? ` ±${limits.upper}` : ` +${limits.upper}/−${limits.lower}` : "";
  const vertical = Math.abs(delta[0]) <= 1e-7;
  const center: Point2 = [(first[0] + second[0]) / 2, (first[1] + second[1]) / 2];
  const text = sheetText(center[0] + (vertical ? -5 : 0), center[1] + (vertical ? 0 : 12),
    `${label} ${length.toFixed(3)}${tolerance} mm`, 10, "DIMENSION");
  return [
    sheetPath("DIMENSION", [
      [shifted(a, 2), shifted(a, offset + 4)], [shifted(b, 2), shifted(b, offset + 4)],
      [first, second], tick(first), tick(second),
    ]),
    { ...text, center: true, rotate: vertical },
  ];
}
