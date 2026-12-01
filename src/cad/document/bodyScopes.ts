import type { Feature, PocketEdgeRole, TopologyRef } from "./schema";
import { stableBodyIdForFeature } from "./ids";

export function isPocketEdgeRole(role: unknown): role is PocketEdgeRole {
  return role === "pocketRimEdge" || role === "pocketFloorEdge";
}

export function edgeTargetBodyId(ref: TopologyRef): string | undefined {
  return isPocketEdgeRole(ref.role) ? ref.targetBodyId : stableBodyIdForFeature(ref.featureId);
}

export function targetBodyIds(feature: Feature): string[] {
  if (feature.type === "combine" || feature.type === "split") return [feature.targetBodyId];
  if (feature.type === "thread") return [feature.targetBodyId];
  if (feature.type === "shell") return [stableBodyIdForFeature(feature.sourceFeatureId)];
  if (feature.type === "pattern") return feature.targetBodyIds;
  if (feature.type === "hole")
    return (
      feature.targetBodyIds ??
      (feature.targetBodyId
        ? [feature.targetBodyId]
        : feature.targetFeatureId
          ? [stableBodyIdForFeature(feature.targetFeatureId)]
          : [])
    );
  if (feature.type === "fillet" || feature.type === "chamfer")
    return [
      ...new Set(
        feature.targetEdgeRefs.flatMap((ref) => edgeTargetBodyId(ref) ?? []),
      ),
    ];
  return feature.operation === "newBody" ? [] : (feature.targetBodyIds ?? []);
}

/** Authored identity of a feature that adds a body alongside its inputs. */
export function createsBody(feature: Feature): boolean {
  return feature.type === "split" ? feature.keep === "both" : "operation" in feature && feature.operation === "newBody";
}

/** A kept Combine tool is read here without becoming a downstream writer. */
export function featureBodyInputs(feature: Feature): string[] {
  return feature.type === "combine" ? [feature.targetBodyId, feature.toolBodyId] : targetBodyIds(feature);
}

// Saved scope order chooses the surviving body; suppression restores all targets.
export function absorbedBodyIds(feature: Feature): string[] {
  if (feature.type === "combine") return !feature.suppressed && !feature.keepTool ? [feature.toolBodyId] : [];
  return !feature.suppressed &&
    (feature.type === "extrude" || feature.type === "revolve") &&
    feature.operation === "join"
    ? [...new Set((feature.targetBodyIds ?? []).slice(1))].filter(
        (id) => id !== feature.targetBodyIds?.[0],
      )
    : [];
}
