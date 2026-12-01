import { planeFeatureIds } from "../document/constructionPlaneReferences";
import { featureComponentId, sketchComponentId } from "../document/components";
import { secondarySketchIds, sketchIdForFeature } from "./featureMetadata";
import { stableBodyIdForFeature } from "../document/ids";
export { stableBodyIdForFeature } from "../document/ids";
import { absorbedBodyIds, createsBody, featureBodyInputs, targetBodyIds } from "../document/bodyScopes";
import { MODEL_RESOURCE_LIMITS } from "../resourceLimits";
import { CadDocument, Feature, ValidationIssue } from "../document/schema";

export interface FeatureGraphIssue {
  id: string;
  source: Extract<ValidationIssue["source"], "sketch" | "feature">;
  featureId?: string;
  sourceId?: string;
  message: string;
}

export interface FeatureGraphPlan {
  orderedFeatures: Feature[];
  errors: FeatureGraphIssue[];
  warnings: FeatureGraphIssue[];
}

export function planFeatureGraph(document: CadDocument): FeatureGraphPlan {
  const errors: FeatureGraphIssue[] = [];
  const warnings: FeatureGraphIssue[] = [];
  const orderedFeatures = [...document.features].sort(compareFeatures);
  const featureRanks = new Map(orderedFeatures.map((feature, index) => [feature.id, index]));
  const bodyOwnerRanks = new Map(orderedFeatures.flatMap((feature, index) =>
    createsBody(feature) ? [[stableBodyIdForFeature(feature.id), index] as const] : []));
  const lastBodyModifier = new Map<string, Feature>();
  for (const feature of orderedFeatures)
    if (!feature.suppressed)
      for (const id of [...targetBodyIds(feature), ...absorbedBodyIds(feature)])
        lastBodyModifier.set(id, feature);
  const stepOwner = new Map<number, string>();
  for (const sketch of Object.values(document.sketches).sort((a, b) =>
    compareStrings(a.id, b.id),
  )) {
    if (sketch.timelineStep === undefined) continue;
    const owner = stepOwner.get(sketch.timelineStep);
    if (owner) {
      errors.push({
        id: `sketch:${sketch.id}:timeline-duplicate`,
        source: "sketch",
        sourceId: sketch.id,
        message: `Sketch timeline step ${sketch.timelineStep} is already used by ${owner}.`,
      });
    }
    stepOwner.set(sketch.timelineStep, `sketch:${sketch.id}`);
  }

  for (const feature of orderedFeatures) {
    if (feature.type === "fit" && !feature.suppressed) {
      const source = document.features.find(item => stableBodyIdForFeature(item.id) === feature.sourceBodyId);
      const rank = featureRanks.get(feature.id)!;
      if (!source || (featureRanks.get(source.id) ?? Infinity) >= rank || document.features.some(item => !item.suppressed && featureRanks.get(item.id)! > rank && targetBodyIds(item).includes(feature.sourceBodyId)))
        errors.push({ id: `feature:${feature.id}:fit-order`, source: "feature", sourceId: feature.id, message: "Fitted part must follow its source body's operations. Restore the source or move this fitted feature after its source edits." });
      if (source && featureComponentId(document, source) === featureComponentId(document, feature)) errors.push({ id: `feature:${feature.id}:fit-owner`, source: "feature", sourceId: feature.id, message: "Fitted part must use a different component from its reference." });
    }
    if (feature.type === "pattern") {
      const sourceIndex = featureRanks.get(feature.sourceFeatureId);
      if (sourceIndex === undefined || sourceIndex >= featureRanks.get(feature.id)!)
        errors.push({ id: `feature:${feature.id}:pattern-source`, source: "feature", sourceId: feature.id, message: "Pattern must appear after its source feature in the timeline. Restore the source or move the pattern after it." });
    }
    if (feature.type === "linkedPart" && !feature.suppressed) {
      const sourceBodyId = stableBodyIdForFeature(feature.sourceFeatureId);
      const lastModifier = lastBodyModifier.get(sourceBodyId);
      const rank = featureRanks.get(feature.id)!;
      if ((featureRanks.get(feature.sourceFeatureId) ?? Infinity) >= rank ||
          (lastModifier && featureRanks.get(lastModifier.id)! >= rank))
        errors.push({ id: `feature:${feature.id}:linked-part-order`, source: "feature", featureId: feature.id, sourceId: feature.id,
          message: "Linked part must follow its source body and all active source operations in History. Suppress the link while moving source operations before it, then restore it." });
    }
    if (feature.type === "leadNut" && !feature.suppressed) {
      const rank = featureRanks.get(feature.screwFeatureId);
      if (rank === undefined || rank >= featureRanks.get(feature.id)! || orderedFeatures[rank].type !== "leadScrew" || orderedFeatures[rank].suppressed)
        errors.push({ id: `feature:${feature.id}:lead-screw`, source: "feature", featureId: feature.id, sourceId: feature.id,
          message: "Matching nut must follow its active lead screw in the timeline." });
    }
    if (feature.timelineStep !== undefined) {
      const owner = stepOwner.get(feature.timelineStep);
      if (owner) {
        errors.push({
          id: `feature:${feature.id}:timeline-duplicate`,
          source: "feature",
          featureId: feature.id,
          sourceId: feature.id,
          message: `Feature timeline step ${feature.timelineStep} is already used by ${owner}.`,
        });
      }
      stepOwner.set(feature.timelineStep, `feature:${feature.id}`);
    }

    if (
      feature.type === "extrude" ||
      feature.type === "revolve" ||
      feature.type === "hole" ||
      feature.type === "sweep" || feature.type === "loft"
    ) {
      const sketch = document.sketches[feature.sketchId];
      if (!sketch) {
        errors.push({
          id: `feature:${feature.id}:missing-sketch`,
          source: "feature",
          featureId: feature.id,
          sourceId: feature.id,
          message: `${feature.type} "${feature.name}" references missing sketch "${feature.sketchId}".`,
        });
        continue;
      }
      if (
        sketch.timelineStep !== undefined &&
        feature.timelineStep !== undefined &&
        feature.timelineStep <= sketch.timelineStep
      ) {
        errors.push({
          id: `feature:${feature.id}:order`,
          source: "feature",
          featureId: feature.id,
          sourceId: feature.id,
          message: `${feature.type} "${feature.name}" must appear after its required sketch "${sketch.name}" in the timeline.`,
        });
      }
      if (feature.suppressed) {
        warnings.push({
          id: `feature:${feature.id}:suppressed`,
          source: "feature",
          featureId: feature.id,
          sourceId: feature.id,
          message: `Feature "${feature.name}" is suppressed and will not generate a body.`,
        });
      }
    }
    if (feature.type === "split" && !feature.suppressed &&
        (bodyOwnerRanks.get(feature.targetBodyId) ?? Infinity) >= featureRanks.get(feature.id)!)
      errors.push({ id: `feature:${feature.id}:split-target-order`, source: "feature", featureId: feature.id, sourceId: feature.id,
        message: "Split Body must follow its target body in History." });
    if (feature.type === "split" && !feature.suppressed && feature.plane.type === "sketch") {
      const sketch = document.sketches[feature.plane.sketchId];
      if (!sketch || sketchComponentId(document, sketch.id) !== featureComponentId(document, feature) ||
          (sketch.timelineStep !== undefined && feature.timelineStep !== undefined && sketch.timelineStep >= feature.timelineStep))
        errors.push({ id: `feature:${feature.id}:split-plane`, source: "feature", featureId: feature.id, sourceId: feature.id,
          message: "Split Body requires a plane from an upstream sketch in the same component." });
    }
    for (const secondary of secondarySketchIds(feature)) {
      const sketch = document.sketches[secondary];
      if (!sketch || sketchComponentId(document, secondary) !== featureComponentId(document, feature) ||
          (sketch.timelineStep !== undefined && feature.timelineStep !== undefined && sketch.timelineStep >= feature.timelineStep))
        errors.push({ id: `feature:${feature.id}:section:${secondary}`, source: "feature", featureId: feature.id, sourceId: feature.id,
          message: `${feature.name} requires all sections or paths to be upstream sketches in the same component.` });
    }
  }

  const featureDepths = new Map<string, number>(),
    bodyDepths = new Map<string, number>();
  for (const feature of orderedFeatures) {
    if (feature.suppressed) continue;
    const targets = targetBodyIds(feature);
    let depth = 1;
    if (feature.type === "fit") depth = Math.max(depth, 1 + (bodyDepths.get(feature.sourceBodyId) ?? 0));
    if (feature.type === "pattern") depth = Math.max(depth, 1 + (featureDepths.get(feature.sourceFeatureId) ?? 0));
    if (feature.type === "linkedPart") depth = Math.max(depth, 1 + (bodyDepths.get(stableBodyIdForFeature(feature.sourceFeatureId)) ?? 0));
    if (feature.type === "leadNut") depth = Math.max(depth, 1 + (featureDepths.get(feature.screwFeatureId) ?? 0));
    for (const id of featureBodyInputs(feature))
      depth = Math.max(depth, 1 + (bodyDepths.get(id) ?? 0));
    const sketchId = sketchIdForFeature(feature);
    if (sketchId) {
      for (const projection of document.sketches[sketchId]?.projections ?? [])
        depth = Math.max(depth, 1 + (featureDepths.get(projection.sourceFeatureId) ?? 0));
      const plane = document.sketches[sketchId]?.plane;
      for (const id of planeFeatureIds(plane))
        depth = Math.max(depth, 1 + (featureDepths.get(id) ?? 0));
    }
    if (feature.type === "extrude" && feature.termination?.type === "toFace")
      depth = Math.max(
        depth,
        1 + (featureDepths.get(feature.termination.faceRef.featureId) ?? 0),
      );
    featureDepths.set(feature.id, depth);
    if (createsBody(feature)) bodyDepths.set(stableBodyIdForFeature(feature.id), depth);
    for (const id of [...targets, ...absorbedBodyIds(feature)]) bodyDepths.set(id, depth);
    if (depth > MODEL_RESOURCE_LIMITS.maxFeatureDependencyDepth)
      errors.push({
        id: `feature:${feature.id}:depth`,
        source: "feature",
        sourceId: feature.id,
        message:
          "Feature dependency chain exceeds the resource limit. Split the project into smaller models.",
      });
  }
  return { orderedFeatures, errors, warnings };
}

function compareFeatures(a: Feature, b: Feature): number {
  const aStep = a.timelineStep ?? Number.MAX_SAFE_INTEGER;
  const bStep = b.timelineStep ?? Number.MAX_SAFE_INTEGER;
  if (aStep !== bStep) return aStep - bStep;
  const aCreated = a.createdAt ?? "";
  const bCreated = b.createdAt ?? "";
  if (aCreated < bCreated) return -1;
  if (aCreated > bCreated) return 1;
  return compareStrings(a.id, b.id);
}

function compareStrings(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}
