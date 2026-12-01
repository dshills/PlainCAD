import { IDENTITY_PLACEMENT } from "../../cad/document/componentPlacement";
import { featureComponentId } from "../../cad/document/components";
import { stableBodyIdForFeature } from "../../cad/document/ids";
import { componentLink, linkedPartSource } from "../../cad/document/linkedParts";
import { isNativeGeometrySource } from "../../cad/kernel/geometrySource";
import { MODEL_RESOURCE_LIMITS } from "../../cad/resourceLimits";
import { executeCommand, isRegisteredCommandAvailable } from "../../commands/registry";
import { useCadStore, type CadStore } from "../../state/useCadStore";

function eligibleSource(state: CadStore) {
  const document = state.history.present, result = state.rebuild.result;
  if (Object.keys(document.components).length >= MODEL_RESOURCE_LIMITS.maxComponents ||
      !result?.success || result.documentId !== document.id || state.rebuild.status !== "succeeded") return;
  const source = document.features.find(feature => !feature.suppressed && featureComponentId(document, feature) === state.activeComponentId);
  if (!source) return;
  try {
    linkedPartSource(document, source.id);
    const mesh = result.meshes.find(item => item.bodyId === stableBodyIdForFeature(source.id));
    if (mesh && isNativeGeometrySource(mesh.geometrySource) && mesh.geometryAssertions?.valid && mesh.geometryAssertions.solidCount === 1)
      return { mesh, result };
  } catch {
    // Eligibility for the ribbon and palette mirrors the semantic command.
  }
}

export function canInstantiatePart(state: CadStore) {
  return isRegisteredCommandAvailable("plan.preview", "domain") && Boolean(eligibleSource(state));
}

export function canMakeIndependent(state: CadStore) {
  const link = componentLink(state.history.present, state.activeComponentId);
  return isRegisteredCommandAvailable("plan.preview", "domain") && Boolean(link && !link.suppressed);
}

export async function previewLinkedPartEdit(independent: boolean) {
  const state = useCadStore.getState(), componentId = state.activeComponentId;
  const label = independent ? "Make part independent" : "Create linked instance";
  if (independent && !canMakeIndependent(state)) throw new Error("Activate a rebuilt linked instance first.");
  const source = independent ? undefined : eligibleSource(state);
  if (!independent && !source) throw new Error("Activate a source with one supported, rebuilt extrusion or STEP solid.");
  const placement = source ? source.result.componentPlacements?.[componentId] ??
    state.history.present.components[componentId].placement ?? IDENTITY_PLACEMENT : undefined;
  const shift = source ? Math.max(...source.result.meshes.map(mesh => mesh.bounds.max[0])) - source.mesh.bounds.min[0] + 5 : 0;
  const reply = await executeCommand({ command: "plan.preview", session: state.documentSession, arguments: { label, steps: [{
    command: independent ? "cad.component.makeIndependent" : "cad.component.instantiate",
    arguments: placement ? { componentId, translation: [placement.translation[0] + shift, placement.translation[1], placement.translation[2]],
      rotation: placement.rotation } : { componentId },
  }] } });
  if (!reply.ok) throw new Error(reply.error.message);
}
