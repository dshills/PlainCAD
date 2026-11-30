import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { defaultDrawingLayout, drawingPocketEdgeKey, type DrawingFeatureDimension } from "../cad/document/shopDrawingLayouts";
import { exportDrawingPdf, exportDrawingDxf } from "../fabrication/drawingFormats";
import { importProjectText } from "../persistence/projectCodec";
import { serializeProject } from "../persistence/exportProject";
import { createEmptyDocument } from "../cad/document/CadDocument";
import { createBoxMesh, computeNormals } from "../cad/kernel/meshConversion";
import { assertDrawingMesh, drawingSection, drawingTolerance, DRAWING_VIEWS, orthographicSvg, projectDrawingPoint } from "../cad/inspection/drawingGeometry";
import { buildShopDrawing, escapeDrawingText } from "../cad/inspection/shopDrawing";
import { drawFeatureDimension, drawingFeaturePicks } from "../cad/inspection/drawingFeatureDimensions";
import { validDrawingDimensionIssues, validDrawingFeaturePicks } from "../cad/inspection/drawingFeaturePicks";
import type { RebuildResult } from "../cad/worker/workerProtocol";
const rectangle = { x: 0, y: 0, width: 400, height: 300 };
function source() { const document = createEmptyDocument("Drawing project"), mesh = { ...createBoxMesh("body:box", 20, 10, 5), geometrySource: "opencascade" as const, geometryAssertions: { valid: true as const, volume: 1000, surfaceArea: 700, solidCount: 1 } }; const result: RebuildResult = { documentId: document.id, success: true, bodies: [{ id: mesh.bodyId, name: '=danger("x") <script>' }], meshes: [mesh], errors: [], warnings: [], durationMs: 0, nativeDrawingGeometry: { bounds: mesh.bounds, bores: [], warnings: [] } }; return { document, mesh, result }; }
it("projects CAD axes with consistent top, front and right orientation", () => {
  const { mesh } = source(), origin = projectDrawingPoint([0, 0, 0], mesh.bounds, DRAWING_VIEWS.top, rectangle), x = projectDrawingPoint([1, 0, 0], mesh.bounds, DRAWING_VIEWS.top, rectangle), y = projectDrawingPoint([0, 1, 0], mesh.bounds, DRAWING_VIEWS.top, rectangle);
  expect(x[0]).toBeGreaterThan(origin[0]); expect(y[1]).toBeLessThan(origin[1]);
  const front = projectDrawingPoint([0, 0, 0], mesh.bounds, DRAWING_VIEWS.front, rectangle); expect(projectDrawingPoint([0, 0, 1], mesh.bounds, DRAWING_VIEWS.front, rectangle)[1]).toBeLessThan(front[1]); expect(projectDrawingPoint([0, 1, 0], mesh.bounds, DRAWING_VIEWS.front, rectangle)[2]).toBe(-1);
  const right = projectDrawingPoint([0, 0, 0], mesh.bounds, DRAWING_VIEWS.right, rectangle); expect(projectDrawingPoint([0, 1, 0], mesh.bounds, DRAWING_VIEWS.right, rectangle)[0]).toBeGreaterThan(right[0]); expect(projectDrawingPoint([1, 0, 0], mesh.bounds, DRAWING_VIEWS.right, rectangle)[2]).toBe(1);
});
it("traces closed sections and subtracts nested inner contours instead of filling holes", () => {
  const { mesh } = source(); expect(drawingSection(mesh, mesh.bounds, 2.5).area).toBe(200);
  const inner = createBoxMesh("inner", 4, 2, 5), positions = [...Array.from(mesh.positions), ...Array.from(inner.positions)], indices = [...mesh.indices, ...inner.indices.map((index, position, array) => mesh.positions.length / 3 + (position % 3 === 0 ? index : position % 3 === 1 ? array[position + 1] : array[position - 1]))];
  const hollow = { ...mesh, positions, indices, normals: computeNormals(positions, indices) }, section = drawingSection(hollow, mesh.bounds, 2.5); expect(section.loops).toHaveLength(2); expect(section.area).toBe(192);
  expect(() => drawingSection(mesh, mesh.bounds, 100)).toThrow(/strictly between/);
});
it("uses current native measurements, escapes SVG text and protects CSV formulas", () => {
  const { document, result } = source(), drawing = buildShopDrawing(document, result, "body:box");
  expect(drawing.dimensions).toEqual([20, 10, 5]); expect(drawing.sectionAreaMm2).toBe(200); expect(drawing.bores).toEqual([]); expect(drawing.bom).toMatchObject([{ quantity: 1, volumeMm3: 1000 }]);
  expect(drawing.svg).toContain("X 20.000 mm"); expect(drawing.svg).not.toContain("<script>"); expect(drawing.bomCsv).toContain('"\'=danger'); expect(escapeDrawingText('"<&')).toBe("&quot;&lt;&amp;");
  expect(() => buildShopDrawing(document, { ...result, nativeDrawingGeometry: undefined }, "body:box")).toThrow(/native/);
  expect(() => buildShopDrawing(document, { ...result, meshes: [{ ...result.meshes[0], geometrySource: "fallback" }] }, "body:box")).toThrow(/native/);
});
it("rejects malformed and excessive mesh data before producing an illustrative view", () => {
  const { mesh } = source(); expect(() => assertDrawingMesh({ ...mesh, indices: Array(60003).fill(0) })).toThrow(/20,000/); expect(() => assertDrawingMesh({ ...mesh, indices: [0, 1, 99999] })).toThrow(/indices/);
  expect(() => assertDrawingMesh({ ...mesh, positions: [NaN, ...Array.from(mesh.positions).slice(1)] })).toThrow(/coordinates/);
  expect(orthographicSvg(mesh, mesh.bounds, DRAWING_VIEWS.top, rectangle)).toMatch(/<path d="M.+L/);
  expect(() => orthographicSvg({ ...mesh, indices: [0, 1, 99999] }, mesh.bounds, DRAWING_VIEWS.top, rectangle)).toThrow(/indices/);
  expect(() => drawingSection({ ...mesh, positions: [NaN, ...Array.from(mesh.positions).slice(1)] }, mesh.bounds, 2.5)).toThrow(/coordinates/);
});
it("keeps the complete visible outline of a steep face despite pixel-centre depth differences", () => {
  const { mesh } = source(), bounds = { min: [0, 0, 0] as [number, number, number], max: [100, 100, 10] as [number, number, number] };
  const positions = [20, 20, 0, 24, 20, 10, 24, 80, 10], indices = [0, 1, 2];
  const steep = { ...mesh, positions, indices, normals: computeNormals(positions, indices), bounds };
  const svg = orthographicSvg(steep, bounds, DRAWING_VIEWS.top, rectangle), a = projectDrawingPoint([20, 20, 0], bounds, DRAWING_VIEWS.top, rectangle), b = projectDrawingPoint([24, 20, 10], bounds, DRAWING_VIEWS.top, rectangle);
  const segments = [...svg.matchAll(/M\s*([-+.\deE]+)[,\s]+([-+.\deE]+)\s*L\s*([-+.\deE]+)[,\s]+([-+.\deE]+)/g)].map(match => match.slice(1).map(Number));
  expect(segments.length, "The SVG outline must contain measurable line segments").toBeGreaterThan(0);
  const near = (x: number, y: number, point: readonly number[]) => Math.hypot(x - point[0], y - point[1]) < 0.02;
  expect(segments.some(([x1, y1, x2, y2]) => (near(x1, y1, a) && near(x2, y2, b)) || (near(x1, y1, b) && near(x2, y2, a)))).toBe(true);
});
it("closes sections when coincident triangle endpoints straddle a welding cell boundary", () => {
  const { mesh } = source(), tolerance = drawingTolerance(mesh.bounds);
  expect(drawingSection(mesh, mesh.bounds, 2.5).area).toBeCloseTo(200, 5);
  for (const boundary of [0, 0.5]) {
    const positions = mesh.indices.flatMap((index, vertex) => {
      // Integer-mm box corners already lie on this fixture's 1 µm grid.
      // Snapping preserves its width; the common offset translates the box.
      const x = Math.round(mesh.positions[index * 3] / tolerance) * tolerance + tolerance * (boundary + (vertex % 2 ? 0.002 : -0.002));
      return [x, mesh.positions[index * 3 + 1], mesh.positions[index * 3 + 2]];
    }), indices = mesh.indices.map((_, index) => index);
    const nearShared = { ...mesh, positions, indices, normals: computeNormals(positions, indices) };
    expect(drawingSection(nearShared, mesh.bounds, 2.5).area).toBeCloseTo(200, 5);
  }
});

it("sanitizes durable drawing layout data and rejects duplicate, invalid or oversized annotations", () => {
  const { document, mesh } = source();
  const layout = defaultDrawingLayout(mesh.bodyId);
  const detail = { view: "top" as const, x: 0.25, y: 0.5, zoom: 3 as const };
  const preserved = { ...layout, detail, sectionHeight: 3 };
  const parsed = importProjectText(JSON.stringify({
    ...document, shopDrawingLayouts: [{ ...preserved, svg: "<script>", detail: { ...detail, foreign: "bad" } }],
  }));
  expect(parsed.shopDrawingLayouts).toEqual([preserved]);
  for (const invalid of [
    [{ ...layout, dimensions: [...layout.dimensions, layout.dimensions[0]] }],
    [{ ...layout, detail: { ...detail, zoom: 11 } }],
    [{ ...layout, centerlines: "yes" }],
    [layout, layout],
  ]) {
    expect(() => importProjectText(JSON.stringify({ ...document, shopDrawingLayouts: invalid })))
      .toThrow(/Invalid saved shop drawing layout/);
  }
});

it("uses one annotated vector sheet for PDF and DXF with explicit millimeter paper units", () => {
  const { document, mesh, result } = source();
  const layout = defaultDrawingLayout(mesh.bodyId);
  layout.dimensions[0].tolerance = { upper: 0.1, lower: 0.1 };
  layout.detail = { view: "top", x: 0, y: 0.5, zoom: 2 };
  const drawing = buildShopDrawing(document, result, mesh.bodyId, undefined, layout);
  expect(drawing.svg).toContain("X 20.000 ±0.1 mm");
  const decoded = (bytes: ArrayBuffer) => new TextDecoder().decode(bytes);
  const pdf = decoded(exportDrawingPdf(drawing.sheet!));
  const dxf = decoded(exportDrawingDxf(drawing.sheet!));
  const xref = Number(/startxref\n(\d+)/.exec(pdf)?.[1]);
  expect(pdf.slice(xref, xref + 4)).toBe("xref");
  const offsets = [...pdf.matchAll(/^(\d{10}) 00000 n /gm)].map(match => Number(match[1]));
  expect(offsets.map((offset, index) => pdf.slice(offset, offset + 7) === (index + 1) + " 0 obj")).toEqual(Array(5).fill(true));
  expect(pdf).toContain("W* n");
  expect(pdf).toContain("X 20.000 \\2610.1 mm");
  expect(dxf).toContain("$INSUNITS\r\n70\r\n4");
  expect(dxf).toContain("X 20.000 \\U+00B10.1 mm");
  const detail = drawing.sheet!.groups.find(group => group.label?.startsWith("DETAIL B"));
  const mark = detail?.marks.find(mark => mark.type === "path" && mark.layer === "OUTLINE");
  expect(mark?.type === "path" && mark.subpaths.length).toBeGreaterThan(0);
  expect(dxf.trimEnd().endsWith("EOF")).toBe(true);
});

it("round-trips associative references without runtime proof data and rejects ambiguous layouts", () => {
  const raw = JSON.parse(readFileSync("src/persistence/fixtures/schema-v31.pcaddoc", "utf8"));
  const layout = raw.shopDrawingLayouts[0];
  const imported = importProjectText(JSON.stringify({
    ...raw,
    shopDrawingLayouts: [{ ...layout, featureDimensions: layout.featureDimensions.map(
      (dimension: DrawingFeatureDimension) => ({ ...dimension, nativeShape: 17, cachedLength: 100 }),
    ) }],
  }));
  expect(imported.shopDrawingLayouts).toEqual([layout]);
  expect(importProjectText(serializeProject(imported)).shopDrawingLayouts).toEqual([layout]);
  const migrated = importProjectText(JSON.stringify({ ...raw, schemaVersion: 30 }));
  expect(migrated.shopDrawingLayouts?.[0].dimensions).toEqual(layout.dimensions);
  expect(migrated.shopDrawingLayouts?.[0].featureDimensions).toBeUndefined();

  const spacing = layout.featureDimensions[1];
  for (const featureDimensions of [
    [spacing, { ...spacing, first: spacing.second, second: spacing.first }],
    [{ ...spacing, second: spacing.first }],
    [{ ...spacing, second: { ...spacing.second, centerPointId: "" } }],
    [{ ...spacing, tolerance: { upper: -1, lower: 1 } }],
    [{ ...spacing, offset: 1.5 }],
  ]) {
    expect(() => importProjectText(JSON.stringify({ ...raw, shopDrawingLayouts: [{ ...layout, featureDimensions }] })))
      .toThrow(/Invalid saved shop drawing layouts/);
  }
});

it("returns individually repairable dimensions without asserting nonexistent geometry", () => {
  const { document, mesh, result } = source();
  const layout = defaultDrawingLayout(mesh.bodyId);
  layout.featureDimensions = [{ kind: "pocket-depth", featureId: "lost-pocket", view: "front", offset: 0.3 }];
  const drawing = buildShopDrawing(document, result, mesh.bodyId, undefined, layout);
  expect(drawing.svg).toContain("X 20.000 mm");
  expect(drawing.svg).not.toContain("Pocket depth");
  expect(drawing.featurePicks).toEqual([]);
  expect(drawing.dimensionIssues?.[0].message).toMatch(/saved dimension source is lost/i);
  expect(validDrawingDimensionIssues(drawing.dimensionIssues, layout.featureDimensions)).toBe(true);
  expect(validDrawingDimensionIssues(drawing.dimensionIssues, [])).toBe(false);
  expect(validDrawingFeaturePicks([{ kind: "hole", view: "top", start: [Infinity, 20], hole: { featureId: "h", centerPointId: "p" }, label: "Hole" }])).toBe(false);
});

it("omits native feature picks with source identities that cannot fit in saved annotations", () => {
  const { mesh } = source();
  const oversized = "a".repeat(513);
  const picks = drawingFeaturePicks([
    { kind: "hole", hole: { featureId: oversized, centerPointId: "point-a" }, center: [5, 5, 5], normal: [0, 0, 1], label: "Long hole ID" },
    { kind: "hole", hole: { featureId: "hole", centerPointId: "point-b" }, center: [10, 5, 5], normal: [0, 0, 1], label: "Ordinary hole" },
    { kind: "pocket-width", edgeId: oversized, start: [1, 1, 1], end: [2, 1, 1], normal: [0, 0, 1], label: "Long edge ID" },
    { kind: "pocket-depth", featureId: oversized, start: [1, 1, 1], end: [1, 1, 2], normal: [0, 0, 1], label: "Long pocket ID" },
  ], mesh.bounds, { top: rectangle, front: rectangle, right: rectangle });
  expect(validDrawingFeaturePicks(picks)).toBe(true);
  expect(picks).toMatchObject([{ label: "Ordinary hole" }]);
});

it("does not reattach a lost pocket width to another retained edge with a similar authored ID", () => {
  const { mesh } = source();
  const first = drawingPocketEdgeKey("pocket", "floor:line");
  const second = drawingPocketEdgeKey("pocket:floor", "line");
  expect(first).not.toBe(second);
  const retained: Parameters<typeof drawFeatureDimension>[1] = [
    { kind: "pocket-width", edgeId: second, start: [1, 1, 1], end: [2, 1, 1], normal: [0, 0, 1], label: "Retained pocket width" },
  ];
  const dimension = { kind: "pocket-width", edgeId: first, view: "top", offset: 0.3 } as const;
  expect(drawFeatureDimension(dimension, retained, mesh.bounds, rectangle)).toBeUndefined();
  expect(drawFeatureDimension({ ...dimension, edgeId: second }, retained, mesh.bounds, rectangle)).toHaveLength(2);
});
