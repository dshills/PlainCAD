import { MAX_LOFT_SECTIONS } from "../document/loftSections";
import { MAX_SWEEP_SEGMENTS, validSweepPathIds } from "../document/sweepPath";
import type { KernelAdapter, KernelShape, SweepPathPiece } from "../kernel/KernelAdapter";
import { dot, subtract } from "../kernel/occtGeometry";
import { cross, scale, transformPoint, type Point3, type SketchPlaneTransform } from "../sketch/planes";
import type { SketchProfile } from "../sketch/profileDetection";
import type { ResolvedArc, ResolvedLine, ResolvedPoint, ResolvedSketch } from "../sketch/SketchSolver";
import { ANGULAR_TOLERANCE, KERNEL_LINEAR_TOLERANCE } from "../sketch/tolerances";

const magnitude = ({ x, y, z }: Point3) => Math.hypot(x, y, z);
function unit(vector: Point3) {
  const length = magnitude(vector);
  if (!(length > KERNEL_LINEAR_TOLERANCE)) throw new Error("Sweep path has no usable length.");
  return scale(vector, 1 / length);
}

export function sweepCircle(kernel: KernelAdapter, section: SketchProfile, plane: SketchPlaneTransform,
  path: ResolvedSketch, pathPlane: SketchPlaneTransform, pathEntityIds: readonly string[], wallThickness?: number): { shape: KernelShape; volume: number } {
  if (section.outerLoop.type !== "circle" || section.innerLoops.length || section.holes.length)
    throw new Error("Sweep needs one complete circular profile without holes.");
  const { minX, maxX } = section.bounds;
  const center = sectionCenter(section, plane);
  const radius = (maxX - minX) / 2;
  if (!(radius > KERNEL_LINEAR_TOLERANCE)) throw new Error("Sweep profile radius must be positive.");
  if (!validSweepPathIds(pathEntityIds)) throw new Error("Sweep needs 1–16 distinct path segments.");
  if (wallThickness !== undefined && (!Number.isFinite(wallThickness) || wallThickness <= KERNEL_LINEAR_TOLERANCE ||
      radius - wallThickness <= KERNEL_LINEAR_TOLERANCE))
    throw new Error("Sweep wall thickness must be positive and smaller than the circle radius, leaving an open bore.");
  if (pathEntityIds.length > 1 || wallThickness !== undefined)
    return sweepAlongChain(kernel, path, pathPlane, pathEntityIds, center, plane.normal, radius, wallThickness);
  const [pathEntityId] = pathEntityIds;
  const arc = path.arcs.find(arc => arc.id === pathEntityId);
  const segment = arc ?? path.lines.find(line => line.id === pathEntityId);
  if (!segment) throw new Error("Sweep path was lost. Choose one sketch line or arc.");
  const start = transformPoint(pathPlane, segment.start.x, segment.start.y);
  if (magnitude(subtract(center, start)) > KERNEL_LINEAR_TOLERANCE)
    throw new Error("Center the sweep circle on the start point of the path.");
  const checkTangent = (tangent: Point3) => {
    if (magnitude(cross(plane.normal, tangent)) > ANGULAR_TOLERANCE)
      throw new Error("The sweep circle plane must be perpendicular to the path at its start.");
  };
  const area = Math.PI * radius ** 2;
  if (!arc) {
    const end = transformPoint(pathPlane, segment.end.x, segment.end.y);
    const delta = subtract(end, start);
    const tangent = unit(delta);
    checkTangent(tangent);
    // Preserve the authored circle center, but align the extrusion with the
    // path direction, including when the authored normal points backward.
    const transform = { ...plane, normal: tangent };
    const distance = magnitude(delta);
    return { shape: kernel.extrudeProfile(section, distance, transform), volume: area * distance };
  }
  if (arc.radius - radius <= KERNEL_LINEAR_TOLERANCE)
    throw new Error("Sweep circle radius must be smaller than the path bend radius.");
  const axis = scale(pathPlane.normal, Math.sign(arc.sweep));
  const arcCenter = transformPoint(pathPlane, arc.center.x, arc.center.y);
  checkTangent(unit(cross(axis, subtract(start, arcCenter))));
  const angle = Math.abs(arc.sweep);
  return { shape: kernel.revolveProfile(section, { type: "origin", axis: "Z" }, angle, plane, { origin: arcCenter, direction: axis }),
    volume: area * arc.radius * angle };
}

type ResolvedSweepSegment = ResolvedLine | ResolvedArc;

function sectionCenter(profile: SketchProfile, plane: SketchPlaneTransform) {
  const { minX, minY, maxX, maxY } = profile.bounds;
  return transformPoint(plane, (minX + maxX) / 2, (minY + maxY) / 2);
}

function pathPoint(plane: SketchPlaneTransform, point: ResolvedPoint) {
  return transformPoint(plane, point.x, point.y);
}

function near(a: Point3, b: Point3) {
  return magnitude(subtract(a, b)) <= KERNEL_LINEAR_TOLERANCE;
}

function traversesInReverse(
  segment: ResolvedSweepSegment, plane: SketchPlaneTransform, start: Point3,
): boolean {
  const atStart = near(pathPoint(plane, segment.start), start);
  const atEnd = near(pathPoint(plane, segment.end), start);
  if (atStart === atEnd)
    throw new Error("Sweep path has a gap or coincident endpoints. Center the section on its start and connect consecutive path segments.");
  return atEnd;
}

function sweepAlongChain(
  kernel: KernelAdapter, path: ResolvedSketch, pathPlane: SketchPlaneTransform, ids: readonly string[],
  center: Point3, sectionNormal: Point3, radius: number, wallThickness?: number,
): { shape: KernelShape; volume: number } {
  if (wallThickness !== undefined && !kernel.hollowSweepAvailable)
    throw new Error("Hollow Sweep requires the current PlainSolid kernel.");
  if (!kernel.sweepChain) throw new Error("Connected Sweep requires the current PlainSolid kernel.");
  const segments = new Map<string, ResolvedSweepSegment>([...path.lines, ...path.arcs].map(segment => [segment.id, segment]));
  const pieces: SweepPathPiece[] = [];
  let length = 0;
  let cursor = center;
  for (const id of ids) {
    const segment = segments.get(id);
    if (!segment) throw new Error("A sweep path segment was lost. Restore it in the path sketch.");
    const reversed = traversesInReverse(segment, pathPlane, cursor);
    const start = pathPoint(pathPlane, reversed ? segment.end : segment.start);
    const end = pathPoint(pathPlane, reversed ? segment.start : segment.end);
    let tangent: Point3;
    if ("sweep" in segment) {
      const arc = { center: pathPoint(pathPlane, segment.center), angle: reversed ? -segment.sweep : segment.sweep };
      tangent = unit(cross(scale(pathPlane.normal, Math.sign(arc.angle)), subtract(start, arc.center)));
      pieces.push({ start, end, arc });
      length += segment.radius * Math.abs(arc.angle);
    } else {
      const delta = subtract(end, start);
      tangent = unit(delta);
      pieces.push({ start, end });
      length += magnitude(delta);
    }
    if (pieces.length === 1 && magnitude(cross(sectionNormal, tangent)) > ANGULAR_TOLERANCE)
      throw new Error("The sweep circle plane must be perpendicular to the path at its start.");
    cursor = end;
  }
  const area = Math.PI * (wallThickness === undefined ? radius ** 2 : wallThickness * (2 * radius - wallThickness));
  return { shape: kernel.sweepChain(pathPlane.normal, radius, pieces, wallThickness), volume: area * length };
}

/** Choose a single continuation at each open endpoint. The native preview
 * checks tangency and clearance, and stores the selected entity IDs in order. */
export function connectedSweepPath(
  path: ResolvedSketch, pathPlane: SketchPlaneTransform, firstId: string,
  section: SketchProfile, sectionPlane: SketchPlaneTransform,
): string[] {
  const segments: ResolvedSweepSegment[] = [...path.lines, ...path.arcs].filter(segment => !segment.construction);
  const first = segments.find(segment => segment.id === firstId);
  if (!first) throw new Error("Choose a path line or arc outside construction geometry.");
  const start = sectionCenter(section, sectionPlane);
  let current = start;
  let next: ResolvedSweepSegment | undefined = first;
  const ids: string[] = [];
  const used = new Set<string>();
  const sharesEnd = (segment: ResolvedSweepSegment, point: Point3) => near(pathPoint(pathPlane, segment.start), point) ||
    near(pathPoint(pathPlane, segment.end), point);
  while (next) {
    if (ids.length >= MAX_SWEEP_SEGMENTS)
      throw new Error("Connected Sweep supports up to 16 path segments.");
    ids.push(next.id);
    used.add(next.id);
    const reversed = traversesInReverse(next, pathPlane, current);
    current = pathPoint(pathPlane, reversed ? next.start : next.end);
    if (near(start, current)) throw new Error("Connected Sweep needs an open path.");
    const following = segments.filter(segment => !used.has(segment.id) && sharesEnd(segment, current));
    if (following.length > 1)
      throw new Error("Sweep path branches. Remove the branch or convert extra segments to construction geometry.");
    [next] = following;
  }
  if (ids.length < 2) throw new Error("Connect at least two segments or choose a single path line or arc.");
  return ids;
}

export function rectangularSection(section: SketchProfile) {
  const { minX, minY, maxX, maxY } = section.bounds;
  const vertices = [{ x: minX, y: minY }, { x: maxX, y: minY }, { x: maxX, y: maxY }, { x: minX, y: maxY }];
  const match = (point: { x: number; y: number }) => vertices.findIndex(vertex =>
    Math.abs(vertex.x - point.x) <= KERNEL_LINEAR_TOLERANCE && Math.abs(vertex.y - point.y) <= KERNEL_LINEAR_TOLERANCE);
  const segments = section.outerLoop.segments;
  if (section.outerLoop.type !== "polygon" || section.innerLoops.length || section.holes.length || segments?.length !== 4 ||
      new Set(segments.map(segment => match(segment.start))).size !== 4 || segments.some(segment => {
        const a = match(segment.start), b = match(segment.end);
        return segment.type !== "line" || a < 0 || b < 0 || Math.abs(a - b) % 2 !== 1;
      }) || maxX - minX <= KERNEL_LINEAR_TOLERANCE || maxY - minY <= KERNEL_LINEAR_TOLERANCE)
    return undefined;
  return { vertices, width: maxX - minX, height: maxY - minY };
}

/** Exact planar faces from authored coordinates, never from a render mesh. */
function facetedLoftStep(points: Point3[]) {
  const faces = [[3, 2, 1, 0], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
  const real = (number: number) => {
    if (!Number.isFinite(number) || Math.abs(number) > 1e8) throw new Error("Loft exceeds the supported coordinate range.");
    const [base, exponent] = number.toString().split("e");
    return (base.includes(".") ? base : `${base}.`) + (exponent === undefined ? "" : `E${exponent}`);
  };
  return `ISO-10303-21;
HEADER;
FILE_DESCRIPTION(('PlainCAD planar loft'),'2;1');
FILE_NAME('loft.step','2026-01-01T00:00:00',('PlainCAD'),(''),'PlainCAD','PlainCAD','');
FILE_SCHEMA(('CONFIG_CONTROL_DESIGN'));
ENDSEC;
DATA;
#1=FACETED_BREP_SHAPE_REPRESENTATION('loft',(#2),#4);
#2=FACETED_BREP('loft',#3);
#3=CLOSED_SHELL('',(#10,#20,#30,#40,#50,#60));
#4=(GEOMETRIC_REPRESENTATION_CONTEXT(3) GLOBAL_UNIT_ASSIGNED_CONTEXT((#5)) REPRESENTATION_CONTEXT('',''));
#5=(LENGTH_UNIT() NAMED_UNIT(*) SI_UNIT(.MILLI.,.METRE.));
${faces.map((face, index) => {
  const id = (index + 1) * 10;
  return `#${id}=FACE('',(#${id + 1}));\n#${id + 1}=FACE_OUTER_BOUND('',#${id + 2},.T.);\n#${id + 2}=POLY_LOOP('',(${face.map(vertex => `#${100 + vertex}`).join(",")}));`;
}).join("\n")}
${points.map(({ x, y, z }, index) => `#${100 + index}=CARTESIAN_POINT('',(${[x, y, z].map(real).join(",")}));`).join("\n")}
ENDSEC;
END-ISO-10303-21;`;
}

export function loftRectangles(kernel: KernelAdapter, start: SketchProfile, startPlane: SketchPlaneTransform,
  end: SketchProfile, endPlane: SketchPlaneTransform): { shape: KernelShape; volume: number } {
  if (!kernel.importStep) throw new Error("Loft requires the native planar solid reader.");
  if (dot(startPlane.u, endPlane.u) < 1 - ANGULAR_TOLERANCE || dot(startPlane.v, endPlane.v) < 1 - ANGULAR_TOLERANCE)
    throw new Error("Loft rectangles must use parallel planes with matching axes.");
  const distance = dot(subtract(endPlane.origin, startPlane.origin), startPlane.normal);
  if (Math.abs(distance) <= KERNEL_LINEAR_TOLERANCE) throw new Error("Loft rectangles must be on two distinct planes.");
  const a = rectangularSection(start), b = rectangularSection(end);
  if (!a || !b) throw new Error("Loft needs two axis-aligned rectangular profiles without holes.");
  const bottom = a.vertices.map(vertex => transformPoint(startPlane, vertex.x, vertex.y));
  const top = b.vertices.map(vertex => transformPoint(endPlane, vertex.x, vertex.y));
  const points = distance > 0 ? [...bottom, ...top] : [...top, ...bottom];
  // Integrate the area of the linearly interpolated width and height exactly.
  const volume = Math.abs(distance) * (2 * a.width * a.height + a.width * b.height + b.width * a.height + 2 * b.width * b.height) / 6;
  return { shape: kernel.importStep(facetedLoftStep(points)), volume };
}

export function circularSection(profile: SketchProfile): boolean {
  return profile.outerLoop.type === "circle" && !profile.innerLoops.length && !profile.holes.length;
}

/** Revolve the axial section through each authored radius. The resulting
 * cylinder/cone faces share the exact intermediate rims and close at both ends. */
export function loftCircularSections(kernel: KernelAdapter, sections: readonly {
  profile: SketchProfile;
  plane: SketchPlaneTransform;
}[]): { shape: KernelShape; volume: number } {
  if (sections.length < 2 || sections.length > MAX_LOFT_SECTIONS ||
      sections.some(({ profile }) => !circularSection(profile)))
    throw new Error("Circular Loft needs 2–8 complete circular profiles without holes.");
  const first = sections[0], last = sections[sections.length - 1];
  const origin = sectionCenter(first.profile, first.plane);
  const normal = first.plane.normal;
  const span = dot(subtract(sectionCenter(last.profile, last.plane), origin), normal);
  if (Math.abs(span) <= KERNEL_LINEAR_TOLERANCE)
    throw new Error("Start and end Loft sections must occupy distinct planes.");
  const axis = scale(normal, Math.sign(span));
  const stations = sections.map(({ profile, plane }) => {
    const { minX, maxX, minY, maxY } = profile.bounds;
    const radius = (maxX - minX) / 2;
    const offset = subtract(sectionCenter(profile, plane), origin);
    if (!Number.isFinite(radius) || radius <= KERNEL_LINEAR_TOLERANCE ||
        Math.abs((maxY - minY) / 2 - radius) > KERNEL_LINEAR_TOLERANCE)
      throw new Error("Each Loft section needs one finite circle with a positive radius.");
    if (magnitude(cross(plane.normal, axis)) > ANGULAR_TOLERANCE)
      throw new Error("Choose circular Loft sections on parallel sketch planes.");
    if (magnitude(cross(offset, axis)) > KERNEL_LINEAR_TOLERANCE)
      throw new Error("Align all circular Loft centers on a common axis.");
    return { x: radius, y: dot(offset, axis) };
  });
  let volume = 0;
  for (let index = 1; index < stations.length; index++) {
    const a = stations[index - 1], b = stations[index];
    const distance = b.y - a.y;
    if (distance <= KERNEL_LINEAR_TOLERANCE)
      throw new Error("Order Loft sections from start to end, on distinct planes.");
    volume += Math.PI / 3 * distance * (a.x * a.x + a.x * b.x + b.x * b.x);
  }
  const height = stations[stations.length - 1].y;
  // A straight band still passes through its authored intermediate circles.
  // Revolve requires a corner at every meridian vertex.
  const corners = stations.filter((b, index) => {
    const a = stations[index - 1], c = stations[index + 1];
    return !a || !c || (b.x - a.x) * (c.y - b.y) !== (c.x - b.x) * (b.y - a.y);
  });
  const outline = [{ x: 0, y: 0 }, ...corners, { x: 0, y: height }];
  const segments = outline.map((start, index) => ({
    type: "line" as const, id: String(index), start, end: outline[(index + 1) % outline.length],
  }));
  const section: SketchProfile = {
    sketchId: first.profile.sketchId,
    id: "loft-axial-section", signature: "loft-axial-section",
    outerLoop: { type: "polygon", entityIds: segments.map(segment => segment.id), segments },
    innerLoops: [], holes: [],
    bounds: { minX: 0, minY: 0, maxX: Math.max(...stations.map(point => point.x)), maxY: height },
  };
  const radial = first.plane.u;
  const axialPlane = { origin, u: radial, v: axis, normal: cross(radial, axis) };
  return { shape: kernel.revolveProfile(section, { type: "origin", axis: "Z" }, 2 * Math.PI,
    axialPlane, { origin, direction: axis }), volume };
}
