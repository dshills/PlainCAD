import type { ConstructionPlaneReference, FacePlaneReference, SketchPlaneReference } from "./schema";

export function isConstructionPlane(ref: SketchPlaneReference): ref is ConstructionPlaneReference {
  return ref.type === "angle" || ref.type === "midplane" || ref.type === "pathNormal";
}

export function planeFaceReferences(ref: SketchPlaneReference | undefined): FacePlaneReference[] {
  if (ref?.type === "face") return [ref];
  if (ref?.type === "offset" && typeof ref.base !== "string") return [ref.base];
  if (ref?.type === "midplane") return [ref.firstFace, ref.secondFace];
  return [];
}

export function planeFeatureIds(ref: SketchPlaneReference | undefined): string[] {
  return ref?.type === "angle" ? [ref.edge.featureId] : planeFaceReferences(ref).map(face => face.featureId);
}
