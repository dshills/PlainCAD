import type { DrawingRect, Point2 } from "./drawingGeometry";

export type DrawingLayer = "BORDER" | "OUTLINE" | "DIMENSION" | "CENTER" | "CUT" | "SECTION" | "DETAIL" | "NOTES";

export interface SheetPath {
  type: "path";
  layer: DrawingLayer;
  subpaths: Point2[][];
  closed?: boolean;
  hatch?: boolean;
}
export interface SheetText {
  type: "text";
  layer: DrawingLayer;
  x: number;
  y: number;
  value: string;
  size: number;
  center?: boolean;
  rotate?: boolean;
}
export interface DrawingSheet {
  width: number;
  height: number;
  groups: { label?: string; marks: (SheetPath | SheetText)[] }[];
}

export const STYLES = {
  BORDER: { stroke: "#b8c6cb", width: 1 },
  OUTLINE: { stroke: "#172f39", width: 1.1 },
  DIMENSION: { stroke: "#4f6974", width: 0.8 },
  CUT: { stroke: "#487b8b", width: 0.8 },
  CENTER: { stroke: "#487b8b", width: 0.8 },
  SECTION: { stroke: "#172f39", width: 1.1 },
  DETAIL: { stroke: "#487b8b", width: 0.8 },
  NOTES: { stroke: "#172f39", width: 1 },
} as const;

export const escapeDrawingText = (value: string) => value.replace(/[&<>"']/g, character => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;",
})[character]!);

export function sheetPath(layer: DrawingLayer, subpaths: Point2[][]): SheetPath {
  return { type: "path", layer, subpaths };
}
export function sheetText(x: number, y: number, value: string, size = 13, layer: DrawingLayer = "NOTES"): SheetText {
  return { type: "text", layer, x, y, value, size };
}
export function sheetRect(layer: DrawingLayer, { x, y, width, height }: DrawingRect): SheetPath {
  return { ...sheetPath(layer, [[[x, y], [x + width, y], [x + width, y + height], [x, y + height]]]), closed: true };
}

function renderMark(mark: SheetPath | SheetText) {
  if (mark.type === "text") {
    const attributes = mark.rotate ? `transform="translate(${mark.x},${mark.y}) rotate(-90)"` : `x="${mark.x}" y="${mark.y}"`;
    return `<text ${attributes} font-size="${mark.size}"${mark.center ? ' text-anchor="middle"' : ""}>${escapeDrawingText(mark.value)}</text>`;
  }
  const style = STYLES[mark.layer];
  const paths = mark.subpaths.map(points => points.map(([x, y], index) =>
    `${index === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`
  ).join("") + (mark.closed ? "Z" : "")).join("");
  const fill = mark.hatch ? 'fill="url(#section-hatch)" fill-rule="evenodd"' : 'fill="none"';
  return `<path data-layer="${mark.layer}" d="${paths}" ${fill} stroke="${style.stroke}" stroke-width="${style.width}" stroke-linecap="round"/>`;
}

export function renderDrawingSvg(sheet: DrawingSheet, name: string, bodyId: string, title: string): string {
  const width = sheet.width, height = sheet.height;
  const groups = sheet.groups.map(({ label, marks }) => {
    const content = marks.map(renderMark).join("");
    return label ? `<g aria-label="${escapeDrawingText(label)}">${content}</g>` : content;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeDrawingText(`Shop drawing: ${name}`)}" data-body-id="${escapeDrawingText(bodyId)}"><title>${escapeDrawingText(title)}</title><desc>Associative world-coordinate views. Dimensions use native bounds and verified feature geometry. Outlines and section are tessellated. Dimensions are in millimeters. Views fit independently.</desc><defs><pattern id="section-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" fill="#f5f8f7"/><path d="M0,0V7" stroke="#80979c" stroke-width="1"/></pattern></defs><rect width="${width}" height="${height}" fill="white"/><g fill="#172f39" font-family="Arial, sans-serif">${groups}</g></svg>`;
}

/** Check the bounded structured worker payload before allowing vector exports. */
export function validDrawingSheet(sheet: DrawingSheet | undefined): sheet is DrawingSheet {
  if (!sheet || sheet.width !== 1188 || !Number.isFinite(sheet.height) || sheet.height < 840 || sheet.height > 10_000 ||
    !Array.isArray(sheet.groups) || sheet.groups.length > 8) return false;
  let points = 0;
  for (const group of sheet.groups) {
    if (!Array.isArray(group?.marks) || group.marks.length > 512) return false;
    for (const mark of group.marks) {
      if (!mark || !Object.hasOwn(STYLES, mark.layer)) return false;
      if (mark.type === "text") {
        if (![mark.x, mark.y, mark.size].every(Number.isFinite) || mark.size <= 0 || mark.size > 24 ||
          typeof mark.value !== "string" || mark.value.length > 250) return false;
        continue;
      }
      if (mark.type !== "path" || !Array.isArray(mark.subpaths)) return false;
      for (const path of mark.subpaths) {
        if (!Array.isArray(path) || path.length < 2) return false;
        points += path.length;
        if (points > 160_000 || !path.every(point =>
          Array.isArray(point) && point.length === 2 && point.every(value => Number.isFinite(value) && Math.abs(value) <= 10_000))) return false;
      }
    }
  }
  return true;
}
