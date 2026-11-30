import {
  drawingFeatureDimensionKey, drawingHoleKey, isDrawingHoleRef, isDrawingReferenceId, MAX_DRAWING_FEATURE_DIMENSIONS,
  SHOP_DRAWING_VIEWS, type DrawingFeatureDimension, type DrawingHoleRef, type ShopDrawingView,
} from "../document/shopDrawingLayouts";
import type { Point2 } from "./drawingGeometry";

export type DrawingFeaturePick = {
  view: ShopDrawingView;
  label: string;
  start: Point2;
  end?: Point2;
} & (
  | { kind: "hole"; hole: DrawingHoleRef }
  | { kind: "pocket-width"; edgeId: string }
  | { kind: "pocket-depth"; featureId: string }
);

export interface DrawingDimensionIssue {
  key: string;
  message: string;
}

export const MAX_FEATURE_PICKS = 576;

export function drawingFeaturePickKey(pick: DrawingFeaturePick) {
  return JSON.stringify([pick.view, pick.kind,
    pick.kind === "hole" ? drawingHoleKey(pick.hole) : pick.kind === "pocket-width" ? pick.edgeId : pick.featureId]);
}

export function validDrawingFeaturePicks(picks: unknown): picks is DrawingFeaturePick[] {
  const point = (value: unknown) => Array.isArray(value) && value.length === 2 &&
    value.every(coordinate => typeof coordinate === "number" && Number.isFinite(coordinate) && Math.abs(coordinate) <= 10_000);
  if (!Array.isArray(picks) || picks.length > MAX_FEATURE_PICKS || !picks.every(pick =>
    pick && SHOP_DRAWING_VIEWS.includes(pick.view) && typeof pick.label === "string" && pick.label.length > 0 &&
    pick.label.length <= 220 && point(pick.start) && (pick.kind === "hole"
      ? pick.end === undefined && isDrawingHoleRef(pick.hole)
      : point(pick.end) && (pick.kind === "pocket-width" ? isDrawingReferenceId(pick.edgeId)
        : pick.kind === "pocket-depth" && isDrawingReferenceId(pick.featureId))))) return false;
  return new Set(picks.map(drawingFeaturePickKey)).size === picks.length;
}

export function validDrawingDimensionIssues(issues: unknown, dimensions: readonly DrawingFeatureDimension[]) {
  if (!Array.isArray(issues) || issues.length > MAX_DRAWING_FEATURE_DIMENSIONS) return false;
  const keys = new Set(dimensions.map(drawingFeatureDimensionKey));
  return issues.every(issue => issue && keys.delete(issue.key) &&
    typeof issue.message === "string" && issue.message.length > 0 && issue.message.length <= 240);
}
