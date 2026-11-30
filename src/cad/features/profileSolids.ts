import type { KernelAdapter, KernelShape } from "../kernel/KernelAdapter";
import { dot, subtract } from "../kernel/occtGeometry";
import { cross, scale, transformPoint, type Point3, type SketchPlaneTransform } from "../sketch/planes";
import type { SketchProfile } from "../sketch/profileDetection";
import type { ResolvedSketch } from "../sketch/SketchSolver";
import { ANGULAR_TOLERANCE, KERNEL_LINEAR_TOLERANCE } from "../sketch/tolerances";

const magnitude = ({ x, y, z }: Point3) => Math.hypot(x, y, z);
function unit(vector: Point3) {
  const length = magnitude(vector);
  if (!(length > KERNEL_LINEAR_TOLERANCE)) throw new Error("Sweep path has no usable length.");
  return scale(vector, 1 / length);
}

export function sweepCircle(kernel: KernelAdapter, section: SketchProfile, plane: SketchPlaneTransform,
  path: ResolvedSketch, pathPlane: SketchPlaneTransform, pathEntityId: string): { shape: KernelShape; volume: number } {
  if (section.outerLoop.type !== "circle" || section.innerLoops.length || section.holes.length)
    throw new Error("Sweep needs one complete circular profile without holes.");
  const { minX, minY, maxX, maxY } = section.bounds;
  const center = transformPoint(plane, (minX + maxX) / 2, (minY + maxY) / 2);
  const radius = (maxX - minX) / 2;
  if (!(radius > KERNEL_LINEAR_TOLERANCE)) throw new Error("Sweep profile radius must be positive.");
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
