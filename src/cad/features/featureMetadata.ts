import { Feature } from "../document/schema";

export function sketchIdForFeature(feature: Feature): string | undefined {
  if (feature.type === "split" && feature.plane?.type === "sketch") return feature.plane.sketchId;
  if ("sketchId" in feature && typeof feature.sketchId === "string") return feature.sketchId;
  return undefined;
}

export function secondarySketchIds(feature: Feature): string[] {
  if (feature.type === "sweep") return [feature.pathSketchId];
  if (feature.type === "loft") return [...(feature.intermediateSections ?? []).map(section => section.sketchId), feature.endSketchId];
  return [];
}
