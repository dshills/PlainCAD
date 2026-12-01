import { componentPlacementsEqual, placementTransform, unplacePlane } from "../document/componentPlacement";
import { bodyComponentId } from "../document/components";
import type { CadDocument, CombineFeature } from "../document/schema";
import { placementEuler } from "../inspection/componentAlignment";
import { isNativeGeometrySource } from "../kernel/geometrySource";
import type { KernelAdapter, KernelShape, RenderMesh } from "../kernel/KernelAdapter";
import { TESSELLATION_LOD } from "../kernel/tessellationCache";

export function singleNativeSolid(mesh?: RenderMesh) {
  const proof = mesh?.geometryAssertions;
  return isNativeGeometrySource(mesh?.geometrySource) && proof?.valid && proof.solidCount === 1 &&
    Number.isFinite(proof.volume) && proof.volume > 0 ? proof : undefined;
}

export function combineScope(document: CadDocument, targetBodyId: string, toolBodyId: string) {
  if (targetBodyId === toolBodyId) throw new Error("Choose two distinct bodies for Combine.");
  const target = bodyComponentId(document, targetBodyId), tool = bodyComponentId(document, toolBodyId);
  if (!target || !tool) throw new Error("Combine target or tool was lost. Choose two existing upstream bodies.");
  if (target !== tool) {
    const driven = (id: string) => document.assemblyJoints?.some(joint => joint.childComponentId === id ||
      (joint.type === "screw" && joint.parentComponentId === id)) ||
      document.features.some(feature => feature.type === "fit" && !feature.suppressed &&
        feature.followSourcePlacement && feature.componentId === id);
    if (driven(target) || driven(tool))
      throw new Error("Combine across components requires fixed or directly placed bodies. Remove the driving joint or turn off Follow source position.");
  }
  return { target, tool };
}

export function buildCombine(
  document: CadDocument, feature: CombineFeature, kernel: KernelAdapter,
  target: { shape: KernelShape; mesh?: RenderMesh }, tool: { shape: KernelShape; mesh?: RenderMesh },
  owned: Set<KernelShape>,
) {
  const before = singleNativeSolid(target.mesh), toolProof = singleNativeSolid(tool.mesh);
  if (!before || !toolProof)
    throw new Error("Combine requires two valid single native solids. Rebuild or repair both bodies first.");
  const scope = combineScope(document, feature.targetBodyId, feature.toolBodyId);
  let toolShape = tool.shape;
  if (!componentPlacementsEqual(document, scope.target, scope.tool)) {
    if (!kernel.placeShape) throw new Error("The native kernel cannot place the Combine tool in the target component.");
    const frame = unplacePlane(placementTransform(document.components[scope.tool]?.placement), document.components[scope.target]?.placement);
    toolShape = kernel.placeShape(tool.shape, { translation: [frame.origin.x, frame.origin.y, frame.origin.z],
      rotation: placementEuler(frame.u, frame.v, frame.normal) });
    owned.add(toolShape);
  }
  const shape = feature.operation === "cut" ? kernel.cut(target.shape, toolShape) : kernel.fuse(target.shape, toolShape);
  owned.add(shape);
  const mesh = kernel.tessellate(shape, TESSELLATION_LOD.default);
  const after = singleNativeSolid(mesh);
  if (!after) throw new Error("Combine must produce one valid native solid. Adjust the overlap so the result stays connected.");
  const tolerance = Math.max(1e-9, before.volume * 1e-10);
  if (feature.operation === "cut" && (before.volume - after.volume <= tolerance ||
      before.volume - after.volume > toolProof.volume + tolerance))
    throw new Error("Combine Cut must remove measurable target volume within the tool's volume. Check the overlap.");
  if (feature.operation === "join" && (after.volume - before.volume <= tolerance ||
      after.volume < toolProof.volume - tolerance || after.volume > before.volume + toolProof.volume + tolerance))
    throw new Error("Combine Join must add measurable volume and produce one connected solid. Check the overlap.");
  return { shape, mesh };
}
