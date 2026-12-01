import { absorbedBodyIds, targetBodyIds } from "./bodyScopes";
import { featureComponentId, sketchComponentId } from "./components";
import { planeFeatureIds } from "./constructionPlaneReferences";
import { stableBodyIdForFeature } from "./ids";
import type { CadDocument, LinkedPartFeature, Sketch } from "./schema";

export function componentLink(document: CadDocument, componentId: string) {
  return document.features.find((feature): feature is LinkedPartFeature =>
    feature.type === "linkedPart" && feature.componentId === componentId);
}

export function linkedComponentSource(document: CadDocument, componentId: string) {
  const source = document.features.find(feature => !feature.suppressed &&
    "operation" in feature && feature.operation === "newBody" && featureComponentId(document, feature) === componentId);
  if (!source) throw new Error("Choose a component with one active native distance extrusion or imported STEP solid.");
  return linkedPartSource(document, source.id);
}

export function linkedPartSource(document: CadDocument, sourceFeatureId: string) {
  const feature = document.features.find(item => item.id === sourceFeatureId);
  if (feature?.suppressed || (feature?.type !== "extrude" && feature?.type !== "stepImport"))
    throw new Error("Linked part source was lost, suppressed or changed. Restore its original solid or suppress the linked part.");
  const componentId = featureComponentId(document, feature);
  const bodyId = stableBodyIdForFeature(feature.id);
  const modifiers = document.features.filter(item => !item.suppressed && item.id !== feature.id &&
    (featureComponentId(document, item) === componentId || targetBodyIds(item).includes(bodyId) ||
      absorbedBodyIds(item).includes(bodyId)));
  const baseSketch = feature.type === "extrude" ? document.sketches[feature.sketchId] : undefined;
  if (feature.type === "extrude" &&
      (feature.operation !== "newBody" || (feature.termination && feature.termination.type !== "distance") ||
       !baseSketch || (baseSketch.plane.type !== "origin" &&
         (baseSketch.plane.type !== "offset" || typeof baseSketch.plane.base !== "string"))))
    throw new Error("A linked extrusion needs a distance New Body from an origin or origin-offset sketch.");
  const activeFeatures = new Set([feature.id, ...modifiers.map(item => item.id)]);
  const sketches = new Map<string, Sketch>();
  const addSketch = (id: string) => {
    if (sketches.has(id)) return;
    const sketch = document.sketches[id];
    if (!sketch || sketchComponentId(document, id) !== componentId || sketch.projections?.length ||
        planeFeatureIds(sketch.plane).some(owner => !activeFeatures.has(owner)))
      throw new Error("Linked part sketches must use references contained in the source component and no linked projections.");
    sketches.set(id, sketch);
    if (sketch.plane.type === "pathNormal") addSketch(sketch.plane.pathSketchId);
  };
  if (baseSketch) addSketch(baseSketch.id);
  for (const modifier of modifiers) {
    const targets = targetBodyIds(modifier);
    if (feature.type === "stepImport" || featureComponentId(document, modifier) !== componentId ||
        targets.length !== 1 || targets[0] !== bodyId ||
        !(modifier.type === "hole" || modifier.type === "fillet" || modifier.type === "chamfer" ||
          (modifier.type === "extrude" && modifier.operation === "cut" && modifier.termination?.type !== "toFace")))
      throw new Error("A linked part needs one body with local Cut, Hole, Fillet or Chamfer operations, or one standalone imported STEP solid.");
    if (modifier.type === "fillet" || modifier.type === "chamfer") {
      if (modifier.targetEdgeRefs.some(edge => !activeFeatures.has(edge.featureId)))
        throw new Error("Linked edge treatments must reference edges owned by the source history.");
    } else {
      if (modifier.type === "hole" && modifier.targetFeatureId && !activeFeatures.has(modifier.targetFeatureId))
        throw new Error("Linked holes must target a body contained in the source history.");
      addSketch(modifier.sketchId);
    }
  }
  return { feature, componentId, bodyId, modifiers, sketches };
}
