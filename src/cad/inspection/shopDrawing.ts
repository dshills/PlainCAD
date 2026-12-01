import { isNativeGeometrySource } from "../kernel/geometrySource";
import type { CadDocument } from "../document/schema";
import type { RebuildResult } from "../worker/workerProtocol";
import type { NativeBore } from "../kernel/nativeDrawing";
import type { BoundingBox } from "../kernel/KernelAdapter";
import { bodyComponentId } from "../document/components";
import { stableBodyIdForFeature } from "../document/ids";
import { bodyDisplayNames } from "../document/bodyDisplayNames";
import { targetBodyIds } from "../document/bodyScopes";
import { documentTimeline } from "../document/timelineOrdering";
import { holePresetLabel } from "../hardware/fastenerCatalog";
import { transformPoint } from "../sketch/planes";
import { evaluateExpressionRef } from "../parameters/expressionEvaluator";
import { assertDrawingMesh, DRAWING_VIEWS, drawingSection, orthographicLines, projectDrawingPoint, type DrawingRect, type Point2 } from "./drawingGeometry";
import { defaultDrawingLayout, drawingFeatureDimensionKey, isShopDrawingLayout, SHOP_DRAWING_VIEWS, type ShopDrawingLayout } from "../document/shopDrawingLayouts";
import { drawFeatureDimension, drawingFeatureAnchors, drawingFeaturePicks } from "./drawingFeatureDimensions";
import type { DrawingDimensionIssue, DrawingFeaturePick } from "./drawingFeaturePicks";
import { drawBoreCenterlines, drawPlacedDimension, projectDetail } from "./drawingAnnotations";
import { renderDrawingSvg, sheetPath, sheetRect, sheetText, type DrawingSheet, type SheetPath, type SheetText } from "./drawingSheet";
export { escapeDrawingText } from "./drawingSheet";
export const DRAWING_MAX_BYTES = 8 * 1024 * 1024;
export interface DrawingBomRow { number: number; bodyId: string; name: string; quantity: number; volumeMm3: number; solids: number }
export interface ShopDrawing { bodyId: string; name: string; bounds: BoundingBox; dimensions: [number, number, number]; bores: NativeBore[]; sectionHeight: number; sectionAreaMm2: number; bom: DrawingBomRow[]; warnings: string[]; svg: string; bomCsv: string; sheet?: DrawingSheet; featurePicks?: DrawingFeaturePick[]; dimensionIssues?: DrawingDimensionIssue[] }
const number = (value: number) => value.toFixed(3);
function csv(value: string) { const protectedValue = /^[\s]*[=+\-@]/.test(value) ? `'${value}` : value; return `"${protectedValue.replace(/"/g, '""')}"`; }
const truncate = (value: string, length: number) => value.length > length ? `${value.slice(0, length - 1)}…` : value;
function validBounds(bounds: BoundingBox) { return bounds && Array.isArray(bounds.min) && Array.isArray(bounds.max) && bounds.min.length === 3 && bounds.max.length === 3 && [...bounds.min, ...bounds.max].every(Number.isFinite) && bounds.min.every((value, axis) => value < bounds.max[axis]); }

function currentBorePresets(document: CadDocument, result: RebuildResult, bodyId: string, bores: NativeBore[]) {
  // Restrict attribution to the final modifying operation. A later fill and
  // redrill could otherwise make an unrelated bore match the same dimensions.
  const feature = documentTimeline(document).filter(entry => entry.kind === "feature")
    .map(entry => entry.feature).reverse().find(item => !item.suppressed && targetBodyIds(item).includes(bodyId));
  const matches = new Map<number, string>();
  if (feature?.type !== "hole" || !feature.preset || targetBodyIds(feature).length !== 1) return matches;
  const prior = result.nativeDrawingGeometry?.beforePresetHole;
  if (prior?.featureId !== feature.id) return matches;
  const plane = result.sketchPlanes?.[feature.sketchId], solved = result.solvedSketches?.[feature.sketchId];
  if (!plane || !solved) return matches;
  const diameter = evaluateExpressionRef(feature.diameter, { parameters: result.parameterValues ?? {} }).quantity;
  if (diameter?.dimension !== "length") return matches;
  const direction = feature.direction === "negative" ? -1 : 1;
  for (const id of feature.centerPointIds) {
    const point = solved.points[id];
    if (!point) continue;
    const center = transformPoint(plane, point.x, point.y);
    const matchesEntrance = (bore: NativeBore) => {
      const alignment = bore.direction[0] * plane.normal.x + bore.direction[1] * plane.normal.y + bore.direction[2] * plane.normal.z;
      if (Math.abs(bore.diameter - diameter.value) > 1e-7 || Math.abs(Math.abs(alignment) - 1) > 1e-8) return false;
      const start = bore.start.map((value, axis) => value + (alignment * direction < 0 ? bore.length * bore.direction[axis] : 0));
      return Math.hypot(start[0] - center.x, start[1] - center.y, start[2] - center.z) <= 1e-6;
    };
    const candidates = bores.flatMap((bore, index) => matchesEntrance(bore) ? [index] : []);
    if (candidates.length === 1 && !prior.bores.some(matchesEntrance)) matches.set(candidates[0], holePresetLabel(feature.preset));
  }
  return matches;
}
export function buildShopDrawing(document: CadDocument, result: RebuildResult, bodyId: string, sectionHeight?: number, settings?: ShopDrawingLayout): ShopDrawing {
  const layout = settings ?? { ...defaultDrawingLayout(bodyId), sectionHeight };
  if (!isShopDrawingLayout(layout) || layout.bodyId !== bodyId) throw new Error("Drawing layout is malformed or belongs to another part.");
  const mesh = result.meshes.find(mesh => mesh.bodyId === bodyId), geometry = result.nativeDrawingGeometry;
  if (!result.success || result.documentId !== document.id || !mesh || !geometry || !validBounds(geometry.bounds) || !result.meshes.length || result.meshes.some(mesh => !isNativeGeometrySource(mesh.geometrySource) || !mesh.geometryAssertions?.valid || !Number.isFinite(mesh.geometryAssertions.volume) || !(mesh.geometryAssertions.volume > 0) || !Number.isSafeInteger(mesh.geometryAssertions.solidCount) || mesh.geometryAssertions.solidCount < 1)) throw new Error("Shop drawings require successful current native geometry and exact measurements. Repair or reselect the source part.");
  assertDrawingMesh(mesh);
  if (geometry.bores.length > 64 || geometry.bores.some(bore => ![bore.diameter, bore.length, ...bore.start, ...bore.direction].every(Number.isFinite) || bore.diameter <= 0 || bore.length <= 0 || Math.abs(Math.hypot(...bore.direction) - 1) > 1e-7)) throw new Error("Native bore drawing measurements are invalid or excessive.");
  const bounds = geometry.bounds, labels = bodyDisplayNames(document, result.bodies), name = labels[bodyId] ?? bodyId, dimensions = bounds.max.map((value, axis) => value - bounds.min[axis]) as [number, number, number];
  const height = layout.sectionHeight ?? (bounds.min[2] + bounds.max[2]) / 2, section = drawingSection(mesh, bounds, height);
  const sourceBodies = new Map(document.features.flatMap(feature => feature.type === "linkedPart" && !feature.suppressed
    ? [[stableBodyIdForFeature(feature.id), stableBodyIdForFeature(feature.sourceFeatureId)] as const] : []));
  const groups = new Map<string, DrawingBomRow>();
  for (const mesh of result.meshes) {
    const key = sourceBodies.get(mesh.bodyId) ?? mesh.bodyId;
    const existing = groups.get(key);
    if (existing) existing.quantity += 1;
    else groups.set(key, { number: groups.size + 1, bodyId: key, name: labels[key] ?? document.components[bodyComponentId(document, key) ?? ""]?.name ?? labels[mesh.bodyId] ?? key,
      quantity: 1, volumeMm3: mesh.geometryAssertions!.volume, solids: mesh.geometryAssertions!.solidCount });
  }
  const bom = [...groups.values()];
  const warnings = [...geometry.warnings];
  const presets = currentBorePresets(document, result, bodyId, geometry.bores);
  const viewRects = {
    top: { x: 30, y: 80, width: 470, height: 285 },
    front: { x: 30, y: 390, width: 470, height: 265 },
    right: { x: 525, y: 80, width: 315, height: 285 },
  } satisfies Record<string, DrawingRect>;
  const anchors = settings ? drawingFeatureAnchors(document, result, bodyId, geometry.bores) : [];
  const dimensionIssues: DrawingDimensionIssue[] = [];
  const cut = { x: 525, y: 390, width: 315, height: 265 };
  const detailRect = { x: 30, y: 680, width: 810, height: 320 };
  const sheetWidth = 1188;
  const sheetHeight = Math.max(layout.detail ? 1185 : 840, 225 + bom.length * 34 + geometry.bores.length * 48, (layout.detail ? 1185 : 840) + warnings.length * 20);
  const sheet: DrawingSheet = { width: sheetWidth, height: sheetHeight, groups: [] };
  const panel = (label: string, rect: DrawingRect, marks: (SheetPath | SheetText)[]) => {
    sheet.groups.push({ label, marks: [sheetRect("BORDER", rect), sheetText(rect.x + 12, rect.y + 20, label), ...marks] });
  };
  sheet.groups.push({ marks: [
    sheetText(30, 35, truncate(document.name, 68), 23),
    sheetText(30, 59, `${truncate(name, 65)} · dimensions in mm · each view fitted independently`, 13),
  ] });
  const sectionLineY = projectDrawingPoint([bounds.min[0], bounds.min[1], height], bounds, DRAWING_VIEWS.front, viewRects.front)[1];
  const labelsByView = { top: "TOP · XY · from +Z", front: "FRONT · XZ · from −Y", right: "RIGHT · YZ · from +X" };
  let detailMarks: SheetPath[] | undefined;
  for (const key of SHOP_DRAWING_VIEWS) {
    const view = DRAWING_VIEWS[key], rect = viewRects[key];
    const outline = sheetPath("OUTLINE", orthographicLines(mesh, bounds, view, rect));
    const marks = [outline];
    if (layout.centerlines && geometry.bores.length) marks.push(drawBoreCenterlines(geometry.bores, bounds, view, rect));
    const placed: (SheetPath | SheetText)[] = [...marks];
    if (key === "front") {
      const line: Point2[][] = [];
      for (let x = rect.x + 35; x < rect.x + rect.width - 35; x += 12) {
        line.push([[x, sectionLineY], [Math.min(x + 8, rect.x + rect.width - 35), sectionLineY]]);
      }
      placed.push(sheetPath("CUT", line), sheetText(rect.x + 40, sectionLineY - 5, `A–A at Z ${number(height)} mm`, 11));
    }
    for (const dimension of layout.dimensions) {
      if (dimension.view === key) placed.push(...drawPlacedDimension(dimension, bounds, rect));
    }
    for (const dimension of layout.featureDimensions ?? []) {
      if (dimension.view !== key) continue;
      try {
        const annotation = drawFeatureDimension(dimension, anchors, bounds, rect);
        if (!annotation)
          throw new Error("The saved dimension source is lost, modified, or unavailable in this view. Reselect the measured geometry.");
        placed.push(...annotation);
      } catch (error) {
        dimensionIssues.push({
          key: drawingFeatureDimensionKey(dimension),
          message: error instanceof Error ? error.message : "Reselect the measured geometry.",
        });
      }
    }
    if (layout.detail?.view === key) {
      const detail = projectDetail(layout.detail, bounds, rect, detailRect, marks);
      detailMarks = detail.marks;
      if (!detailMarks[0].subpaths.length) throw new Error("Detail region has no visible outline. Move the crop toward a feature.");
      placed.push(sheetRect("DETAIL", detail.crop), sheetText(detail.crop.x + 4, detail.crop.y + 13, "B", 12, "DETAIL"));
    }
    panel(labelsByView[key], rect, placed);
  }
  const sectionLoops = section.loops.map(loop => loop.map(([x, y]) => {
    const point = projectDrawingPoint([x, y, height], bounds, DRAWING_VIEWS.top, cut);
    return [point[0], point[1]] as Point2;
  }));
  panel(`SECTION A–A · Z ${number(height)} mm`, cut, [
    { ...sheetPath("SECTION", sectionLoops), closed: true, hatch: true },
    sheetText(cut.x + 12, cut.y + cut.height - 14, `Mesh section area ${number(section.area)} mm²`, 11),
  ]);
  if (layout.detail && detailMarks)
    panel(`DETAIL B · ${layout.detail.view.toUpperCase()} · ${layout.detail.zoom}× enlargement`, detailRect, detailMarks);

  const side = [
    sheetText(865, 100, "PROJECT PARTS LIST", 15),
    sheetText(865, 122, "Linked design instances share a row", 11),
  ];
  let cursor = 148;
  for (const row of bom) {
    side.push(sheetText(865, cursor, `${row.number}. ${truncate(row.name, 31)}`),
      sheetText(865, cursor + 15, `Qty ${row.quantity} · ${number(row.volumeMm3)} mm³ · ${row.solids} solid(s)`, 11));
    cursor += 34;
  }
  side.push(sheetText(865, cursor + 18, "VERIFIED INTERNAL BORES", 15));
  cursor += 42;
  if (!geometry.bores.length) side.push(sheetText(865, cursor, "No complete internal cylinders found", 11));
  for (const [index, bore] of geometry.bores.entries()) {
    side.push(sheetText(865, cursor, `B${index + 1} · Ø${number(bore.diameter)} mm`),
      sheetText(865, cursor + 15, `Cylindrical wall length ${number(bore.length)} mm`, 11),
      sheetText(865, cursor + 29, presets.get(index) ?? `Axis ${bore.direction.map(number).join(", ")}`, 10));
    cursor += 48;
  }
  const footer = layout.detail ? 1042 : 697;
  sheet.groups.push({ marks: [
    ...side,
    sheetText(30, footer, "Native bounds, feature dimensions, and complete cylindrical wall measurements in mm.", 12),
    sheetText(30, footer + 21, "Orthographic outlines and sections use tessellation. Tolerances are authored design requirements.", 12),
    sheetText(30, footer + 42, "Section A–A is a horizontal XY slice at the stated world Z.", 12),
    ...warnings.map((warning, index) => sheetText(30, footer + 73 + index * 20, truncate(warning, 150), 11)),
    sheetText(30, sheetHeight - 20, "PlainCAD · current project geometry · design source identities and quantities in CSV", 11),
  ] });
  const svg = renderDrawingSvg(sheet, name, bodyId, `${document.name} — ${name}`);
  if (new TextEncoder().encode(svg).byteLength > DRAWING_MAX_BYTES) throw new Error("Drawing exceeds the 8 MiB SVG resource limit. Select a simpler part.");
  const bomCsv = ["Item,Part,Quantity,Volume mm3,Solids,Source body", ...bom.map(row => `${row.number},${csv(row.name)},${row.quantity},${number(row.volumeMm3)},${row.solids},${csv(row.bodyId)}`)].join("\r\n");
  if (new TextEncoder().encode(bomCsv).byteLength > 128 * 1024) throw new Error("Parts list exceeds its 128 KiB resource limit. Shorten part names or identities.");
  return { bodyId, name, bounds, dimensions, bores: geometry.bores, sectionHeight: height, sectionAreaMm2: section.area, bom, warnings, svg, bomCsv, ...(settings ? { sheet, featurePicks: drawingFeaturePicks(anchors, bounds, viewRects), dimensionIssues } : {}) };
}
