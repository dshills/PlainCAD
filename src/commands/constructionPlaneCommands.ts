import type { CadDocument, ConstructionPlaneReference, FacePlaneReference, SketchPlaneReference } from "../cad/document/schema";
import type { RebuildResult } from "../cad/worker/workerProtocol";
import type { ConstructionPlaneInput } from "./cadCommandTypes";

export function readConstructionPlane(
  input: ConstructionPlaneInput,
  reference: (id: string, label: string) => string,
  document: CadDocument,
  previous?: SketchPlaneReference,
): ConstructionPlaneReference {
  const face = (ref: { featureId: string; stableFaceId: string }): FacePlaneReference => ({
    type: "face", featureId: reference(ref.featureId, "featureId"), stableFaceId: reference(ref.stableFaceId, "stableFaceId"),
  });
  if (input.type === "midplane")
    return { type: "midplane", firstFace: face(input.firstFace), secondFace: face(input.secondFace) };
  if (input.type === "pathNormal")
    return { type: "pathNormal", pathSketchId: reference(input.pathSketchId, "pathSketchId"), pathEntityId: reference(input.pathEntityId, "pathEntityId") };
  return {
    type: "angle",
    edge: { ...input.edge, featureId: reference(input.edge.featureId, "featureId"), sourceEntityId: reference(input.edge.sourceEntityId, "sourceEntityId") },
    angle: previous?.type === "angle" && previous.angle.expression === input.angle ? previous.angle :
      { expression: input.angle, unit: "deg", authoredUnit: document.unitSettings.angle },
  };
}

export function requireConstructionPlaneProof(
  plane: ConstructionPlaneReference,
  native?: Pick<RebuildResult, "availableEdges" | "availableFaces" | "constructionPlaneProofs">,
  sketchId?: string,
) {
  const original = sketchId ? native?.constructionPlaneProofs?.[sketchId] : undefined;
  if (plane.type === "angle") {
    const match = (edge: { featureId: string; role: string; sourceEntityId?: string }) =>
      edge.featureId === plane.edge.featureId && edge.role === plane.edge.role && edge.sourceEntityId === plane.edge.sourceEntityId;
    if (!(original?.edge && match(original.edge)) && !native?.availableEdges?.some(match))
      throw new Error("Choose a current native-validated straight extrusion edge.");
  } else if (plane.type === "midplane") {
    if (![plane.firstFace, plane.secondFace].every(ref =>
      original?.faces?.some(face => face.featureId === ref.featureId && face.stableFaceId === ref.stableFaceId) ||
      native?.availableFaces?.some(face => face.featureId === ref.featureId && face.id === ref.stableFaceId)))
      throw new Error("Choose two current native-validated planar faces.");
  }
}
