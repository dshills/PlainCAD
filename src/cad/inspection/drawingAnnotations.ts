import type { DrawingDetail, PlacedDrawingDimension } from "../document/shopDrawingLayouts";
import type { BoundingBox } from "../kernel/KernelAdapter";
import type { NativeBore } from "../kernel/nativeDrawing";
import { DRAWING_VIEWS, projectDrawingPoint, type DrawingLine, type DrawingRect, type DrawingView, type Point, type Point2 } from "./drawingGeometry";
import { sheetPath, sheetText, type SheetPath } from "./drawingSheet";

const mm = (value: number) => value.toFixed(3);
const toleranceMm = (value: number) => String(value);

export function drawPlacedDimension(dimension: PlacedDrawingDimension, bounds: BoundingBox, rect: DrawingRect) {
  const view = DRAWING_VIEWS[dimension.view];
  const [left, bottom] = projectDrawingPoint(bounds.min, bounds, view, rect);
  const [right, top] = projectDrawingPoint(bounds.max, bounds, view, rect);
  const horizontal = dimension.axis === "horizontal", axis = horizontal ? view.xAxis : view.yAxis;
  const length = bounds.max[axis] - bounds.min[axis], tolerance = dimension.tolerance;
  if (tolerance && tolerance.lower >= length)
    throw new Error("Lower drawing tolerance must be smaller than the measured dimension.");
  const limits = tolerance ? tolerance.upper === tolerance.lower
    ? ` ±${toleranceMm(tolerance.upper)}`
    : ` +${toleranceMm(tolerance.upper)}/−${toleranceMm(tolerance.lower)}` : "";
  const label = `${"XYZ"[axis]} ${mm(length)}${limits} mm`;
  if (horizontal) {
    const far = rect.y + rect.height - 20, y = far + (bottom + 13 - far) * dimension.offset;
    return [
      sheetPath("DIMENSION", [
        [[left, bottom + 3], [left, y + 5]], [[right, bottom + 3], [right, y + 5]],
        [[left, y], [right, y]], [[left - 3, y + 3], [left + 3, y - 3]],
        [[right - 3, y + 3], [right + 3, y - 3]],
      ]),
      { ...sheetText((left + right) / 2, y + 14, label, 11, "DIMENSION"), center: true },
    ];
  }
  const far = rect.x + 18, x = far + (left - 15 - far) * dimension.offset;
  return [
    sheetPath("DIMENSION", [
      [[left - 3, bottom], [x - 5, bottom]], [[left - 3, top], [x - 5, top]],
      [[x, bottom], [x, top]], [[x - 3, top + 3], [x + 3, top - 3]],
      [[x - 3, bottom + 3], [x + 3, bottom - 3]],
    ]),
    { ...sheetText(x - 6, (top + bottom) / 2, label, 11, "DIMENSION"), rotate: true, center: true },
  ];
}

function dash([a, b]: DrawingLine): DrawingLine[] {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]), lines: DrawingLine[] = [];
  if (length < 1e-8) return lines;
  const point = (distance: number): Point2 => [
    a[0] + (b[0] - a[0]) * Math.min(distance / length, 1),
    a[1] + (b[1] - a[1]) * Math.min(distance / length, 1),
  ];
  for (let index = 0; index < length; index += 16) {
    lines.push([point(index), point(index + 8)]);
    if (index + 11 < length) lines.push([point(index + 11), point(index + 13)]);
  }
  return lines;
}

export function drawBoreCenterlines(bores: readonly NativeBore[], bounds: BoundingBox, view: DrawingView, rect: DrawingRect): SheetPath {
  const clip = (line: DrawingLine) => {
    const visible = clipLine(line, rect);
    return visible ? dash(visible) : [];
  };
  const segments = bores.flatMap(bore => {
    const a = projectDrawingPoint(bore.start, bounds, view, rect);
    const end = bore.start.map((coordinate, index) => coordinate + bore.direction[index] * bore.length) as Point;
    const b = projectDrawingPoint(end, bounds, view, rect);
    if (![...a, ...b].every(Number.isFinite)) throw new Error("Bore centerline coordinates exceed the drawing range.");
    const dx = b[0] - a[0], dy = b[1] - a[1], projectedLength = Math.hypot(dx, dy);
    if (projectedLength < 1e-7) {
      return clip([[a[0] - 10, a[1]], [a[0] + 10, a[1]]])
        .concat(clip([[a[0], a[1] - 10], [a[0], a[1] + 10]]));
    }
    const x = 7 * dx / projectedLength, y = 7 * dy / projectedLength;
    return clip([[a[0] - x, a[1] - y], [b[0] + x, b[1] + y]]);
  });
  return sheetPath("CENTER", segments);
}

function clipLine([a, b]: DrawingLine, rect: DrawingRect): DrawingLine | undefined {
  let first = 0, last = 1;
  const delta = [b[0] - a[0], b[1] - a[1]];
  const ranges = [[rect.x, rect.x + rect.width], [rect.y, rect.y + rect.height]];
  for (const axis of [0, 1]) {
    const [minimum, maximum] = ranges[axis];
    if (delta[axis] === 0) {
      if (a[axis] < minimum || a[axis] > maximum) return;
      continue;
    }
    const entry = (minimum - a[axis]) / delta[axis], exit = (maximum - a[axis]) / delta[axis];
    first = Math.max(first, Math.min(entry, exit));
    last = Math.min(last, Math.max(entry, exit));
    if (first >= last) return;
  }
  return [[a[0] + delta[0] * first, a[1] + delta[1] * first], [a[0] + delta[0] * last, a[1] + delta[1] * last]];
}

export function projectDetail(
  detail: DrawingDetail, bounds: BoundingBox, sourceRect: DrawingRect, targetRect: DrawingRect,
  paths: SheetPath[],
) {
  const view = DRAWING_VIEWS[detail.view];
  const [left, bottom] = projectDrawingPoint(bounds.min, bounds, view, sourceRect);
  const [right, top] = projectDrawingPoint(bounds.max, bounds, view, sourceRect);
  const width = (sourceRect.width - 60) / detail.zoom, height = (sourceRect.height - 65) / detail.zoom;
  const x = Math.max(sourceRect.x + 10, Math.min(left + (right - left) * detail.x - width / 2, sourceRect.x + sourceRect.width - width - 10));
  const y = Math.max(sourceRect.y + 28, Math.min(top + (bottom - top) * detail.y - height / 2, sourceRect.y + sourceRect.height - height - 10));
  const crop = { x, y, width, height };
  const destination = ([u, v]: Point2): Point2 => [
    targetRect.x + (targetRect.width - width * detail.zoom) / 2 + (u - x) * detail.zoom,
    targetRect.y + 24 + (targetRect.height - 24 - height * detail.zoom) / 2 + (v - y) * detail.zoom,
  ];
  const marks = paths.map(path => sheetPath(path.layer, path.subpaths.flatMap(points => {
    const line = clipLine(points as DrawingLine, crop);
    return line ? [line.map(destination)] : [];
  })));
  return { crop, marks };
}
