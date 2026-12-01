import { featureComponentId, sketchComponentId } from "./components";
import type { CadDocument, LinkedPartFeature } from "./schema";

export function componentLink(document: CadDocument, componentId: string) {
  return document.features.find((feature): feature is LinkedPartFeature =>
    feature.type === "linkedPart" && feature.componentId === componentId);
}

export function linkedPartSource(document: CadDocument, sourceFeatureId: string) {
  const feature = document.features.find(item => item.id === sourceFeatureId);
  if (feature?.suppressed || (feature?.type !== "extrude" && feature?.type !== "stepImport"))
    throw new Error("Linked part source was lost, suppressed or changed. Restore its original solid or suppress the linked part.");
  const componentId = featureComponentId(document, feature);
  if (document.features.some(item => !item.suppressed && item.id !== feature.id && featureComponentId(document, item) === componentId))
    throw new Error("A linked part source must contain one active new-body extrusion or STEP import. Suppress additional source features to restore the link.");
  if (feature.type === "extrude") {
    const sketch = document.sketches[feature.sketchId];
    if (feature.operation !== "newBody" || (feature.termination && feature.termination.type !== "distance") ||
        !sketch || sketchComponentId(document, sketch.id) !== componentId || sketch.projections?.length ||
        (sketch.plane.type !== "origin" && (sketch.plane.type !== "offset" || typeof sketch.plane.base !== "string")))
      throw new Error("A linked extrusion needs a distance New Body from an origin or origin-offset sketch without linked projections.");
  }
  return { feature, componentId };
}
