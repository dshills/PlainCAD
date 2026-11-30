import type { ValidationIssue } from "./schema";

export const SHOP_DRAWING_VIEWS = ["top", "front", "right"] as const;
export type ShopDrawingView = typeof SHOP_DRAWING_VIEWS[number];
export type ShopDrawingDimensionAxis = "horizontal" | "vertical";

export interface PlacedDrawingDimension {
  view: ShopDrawingView;
  axis: ShopDrawingDimensionAxis;
  offset: number;
  tolerance?: { upper: number; lower: number };
}

export interface DrawingHoleRef {
  featureId: string;
  centerPointId: string;
}

export type DrawingFeatureDimension = Omit<PlacedDrawingDimension, "axis"> & (
  | { kind: "hole-location"; hole: DrawingHoleRef; axis: ShopDrawingDimensionAxis }
  | { kind: "hole-spacing"; first: DrawingHoleRef; second: DrawingHoleRef }
  | { kind: "pocket-width"; edgeId: string }
  | { kind: "pocket-depth"; featureId: string }
);

export interface DrawingDetail {
  view: ShopDrawingView;
  x: number;
  y: number;
  zoom: 2 | 3 | 4;
}

export interface ShopDrawingLayout {
  bodyId: string;
  sectionHeight?: number;
  dimensions: PlacedDrawingDimension[];
  featureDimensions?: DrawingFeatureDimension[];
  centerlines: boolean;
  detail?: DrawingDetail;
}

export const MAX_SHOP_DRAWING_LAYOUTS = 16;
export const MAX_DRAWING_FEATURE_DIMENSIONS = 24;

export const drawingPocketEdgeKey = (featureId: string, segmentId: string) => JSON.stringify([featureId, segmentId]);
export const drawingHoleKey = (hole: DrawingHoleRef) => JSON.stringify([hole.featureId, hole.centerPointId]);

export function drawingFeatureDimensionKey(dimension: DrawingFeatureDimension): string {
  const { view, kind } = dimension;
  switch (kind) {
    case "hole-location": return JSON.stringify([view, kind, dimension.axis, drawingHoleKey(dimension.hole)]);
    case "hole-spacing": return JSON.stringify([view, kind, ...[drawingHoleKey(dimension.first), drawingHoleKey(dimension.second)].sort()]);
    case "pocket-width": return JSON.stringify([view, kind, dimension.edgeId]);
    case "pocket-depth": return JSON.stringify([view, kind, dimension.featureId]);
  }
}

export function defaultDrawingLayout(bodyId: string): ShopDrawingLayout {
  return {
    bodyId,
    centerlines: true,
    dimensions: SHOP_DRAWING_VIEWS.flatMap(view => [
      { view, axis: "horizontal", offset: 0 },
      { view, axis: "vertical", offset: 0 },
    ]),
  };
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function bounded(value: unknown, minimum: number, maximum: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= minimum && value <= maximum;
}

function validView(value: unknown): value is ShopDrawingView {
  return SHOP_DRAWING_VIEWS.some(view => view === value);
}

function validDimensionPlacement(value: Record<string, unknown>): boolean {
  if (!validView(value.view) || !bounded(value.offset, 0, 1)) return false;
  const tolerance = value.tolerance;
  return tolerance === undefined || (record(tolerance) &&
    bounded(tolerance.upper, 0, 1e8) && bounded(tolerance.lower, 0, 1e8) &&
    (tolerance.upper > 0 || tolerance.lower > 0));
}

function validDimension(value: unknown): value is PlacedDrawingDimension {
  return record(value) && (value.axis === "horizontal" || value.axis === "vertical") && validDimensionPlacement(value);
}

export const isDrawingReferenceId = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0 && value.length <= 512;

export function isDrawingHoleRef(value: unknown): value is DrawingHoleRef {
  return record(value) && isDrawingReferenceId(value.featureId) && isDrawingReferenceId(value.centerPointId);
}

function validFeatureDimension(value: unknown): value is DrawingFeatureDimension {
  if (!record(value) || !validDimensionPlacement(value)) return false;
  switch (value.kind) {
    case "hole-location": return isDrawingHoleRef(value.hole) && (value.axis === "horizontal" || value.axis === "vertical");
    case "hole-spacing": return isDrawingHoleRef(value.first) && isDrawingHoleRef(value.second) &&
      drawingHoleKey(value.first) !== drawingHoleKey(value.second);
    case "pocket-width": return isDrawingReferenceId(value.edgeId);
    case "pocket-depth": return isDrawingReferenceId(value.featureId);
    default: return false;
  }
}

function validDetail(value: unknown): value is DrawingDetail {
  return record(value) && validView(value.view) && bounded(value.x, 0, 1) && bounded(value.y, 0, 1) &&
    (value.zoom === 2 || value.zoom === 3 || value.zoom === 4);
}

export function isShopDrawingLayout(value: unknown): value is ShopDrawingLayout {
  if (!record(value) || typeof value.bodyId !== "string" || !value.bodyId.trim() || value.bodyId.length > 160 ||
    typeof value.centerlines !== "boolean" || (value.detail !== undefined && !validDetail(value.detail)) ||
    (value.sectionHeight !== undefined && !bounded(value.sectionHeight, -1e8, 1e8)) ||
    !Array.isArray(value.dimensions) || value.dimensions.length > 6 || !value.dimensions.every(validDimension)) return false;
  const featureDimensions = value.featureDimensions;
  if (featureDimensions !== undefined && (!Array.isArray(featureDimensions) ||
      featureDimensions.length > MAX_DRAWING_FEATURE_DIMENSIONS ||
      !featureDimensions.every(validFeatureDimension) ||
      new Set(featureDimensions.map(drawingFeatureDimensionKey)).size !== featureDimensions.length)) return false;
  return new Set(value.dimensions.map(dimension => `${dimension.view}:${dimension.axis}`)).size === value.dimensions.length;
}

export function shopDrawingLayoutIssues(value: unknown): ValidationIssue[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > MAX_SHOP_DRAWING_LAYOUTS || !value.every(isShopDrawingLayout) ||
    new Set(value.map(layout => layout.bodyId)).size !== value.length)
    return [{ source: "document", message: "Invalid saved shop drawing layouts. Store at most 16 distinct parts with finite annotation and detail settings." }];
  return [];
}

function sanitizeDimensionPlacement(dimension: Record<string, unknown>) {
  return {
    view: dimension.view, offset: dimension.offset,
    ...(dimension.tolerance !== undefined ? { tolerance: record(dimension.tolerance) ? {
      upper: dimension.tolerance.upper, lower: dimension.tolerance.lower,
    } : dimension.tolerance } : {}),
  };
}

function sanitizeHoleRef(value: unknown) {
  return record(value) ? { featureId: value.featureId, centerPointId: value.centerPointId } : value;
}

function sanitizeFeatureDimension(dimension: unknown): unknown {
  if (!record(dimension)) return dimension;
  const placement = { ...sanitizeDimensionPlacement(dimension), kind: dimension.kind };
  switch (dimension.kind) {
    case "hole-location": return { ...placement, hole: sanitizeHoleRef(dimension.hole), axis: dimension.axis };
    case "hole-spacing": return { ...placement, first: sanitizeHoleRef(dimension.first), second: sanitizeHoleRef(dimension.second) };
    case "pocket-width": return { ...placement, edgeId: dimension.edgeId };
    case "pocket-depth": return { ...placement, featureId: dimension.featureId };
    default: return placement;
  }
}

/** Preserve malformed known fields for validation while dropping unknown data. */
export function sanitizeShopDrawingLayouts(value: unknown): unknown {
  if (!Array.isArray(value)) return value;
  return value.map(layout => {
    if (!record(layout)) return layout;
    return {
      bodyId: layout.bodyId,
      centerlines: layout.centerlines,
      ...(layout.sectionHeight !== undefined ? { sectionHeight: layout.sectionHeight } : {}),
      ...(layout.detail !== undefined ? { detail: record(layout.detail) ? {
        view: layout.detail.view, x: layout.detail.x, y: layout.detail.y, zoom: layout.detail.zoom,
      } : layout.detail } : {}),
      dimensions: Array.isArray(layout.dimensions) ? layout.dimensions.map(dimension => {
        if (!record(dimension)) return dimension;
        return { ...sanitizeDimensionPlacement(dimension), axis: dimension.axis };
      }) : layout.dimensions,
      ...(layout.featureDimensions !== undefined ? {
        featureDimensions: Array.isArray(layout.featureDimensions)
          ? layout.featureDimensions.map(sanitizeFeatureDimension) : layout.featureDimensions,
      } : {}),
    };
  });
}
