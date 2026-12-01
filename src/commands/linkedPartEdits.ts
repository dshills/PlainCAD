import { nowIso, upsertFeature } from "../cad/document/CadDocument";
import { addComponent, featureComponentId } from "../cad/document/components";
import { IDENTITY_PLACEMENT, withComponentPlacement } from "../cad/document/componentPlacement";
import { createId, stableBodyIdForFeature } from "../cad/document/ids";
import { componentLink, linkedPartSource } from "../cad/document/linkedParts";
import { documentTimeline } from "../cad/document/timelineOrdering";
import type { CadDocument, ComponentPlacement } from "../cad/document/schema";
import { bindDocumentExpressions, mapDocumentExpressions } from "../cad/parameters/expressionBindings";
import { appendProject } from "../persistence/appendProject";

export function instantiatePart(document: CadDocument, componentId: string, name?: string, placement?: ComponentPlacement) {
  const source = document.features.find(feature => !feature.suppressed && featureComponentId(document, feature) === componentId);
  if (!source) throw new Error("Choose a source component with one active native distance extrusion or imported STEP solid.");
  linkedPartSource(document, source.id);
  const original = document.components[componentId];
  const created = addComponent(document, name ?? `${original.name.slice(0, 104)} instance`);
  const { component } = created;
  const withAppearance = original.appearance ? { ...created.document, components: { ...created.document.components,
    [component.id]: { ...component, appearance: original.appearance } } } : created.document;
  const positioned = withComponentPlacement(withAppearance, component.id, placement ?? original.placement ?? IDENTITY_PLACEMENT);
  const featureId = createId("linked");
  return {
    document: upsertFeature(positioned, { id: featureId, type: "linkedPart", operation: "newBody",
      name: component.name, componentId: component.id, sourceFeatureId: source.id, createdAt: nowIso() }),
    result: { id: component.id, featureId, bodyId: stableBodyIdForFeature(featureId) },
  };
}

export function makePartIndependent(document: CadDocument, componentId: string) {
  const link = componentLink(document, componentId);
  if (!link || link.suppressed) throw new Error("Choose an active linked component before making it independent.");
  const { feature: source, componentId: sourceComponentId } = linkedPartSource(document, link.sourceFeatureId);
  const identity = { id: link.id, name: link.name, componentId, timelineStep: link.timelineStep, createdAt: link.createdAt };
  const result = { id: componentId, featureId: link.id, bodyId: stableBodyIdForFeature(link.id) };
  if (source.type === "stepImport")
    return { document: { ...upsertFeature(document, { ...source, ...identity }), timelineCursor: document.timelineCursor }, result };

  const bound = bindDocumentExpressions(document);
  const scope: CadDocument = {
    ...bound,
    rootComponentId: sourceComponentId,
    components: { [sourceComponentId]: bound.components[sourceComponentId] },
    sketches: { [source.sketchId]: bound.sketches[source.sketchId] },
    features: [bound.features.find(feature => feature.id === source.id)!],
    parameters: {},
    assemblyJoints: undefined,
    configurations: undefined,
    shopDrawingLayouts: undefined,
  };
  // Copy only the selected source's parameter closure, so it can be edited
  // independently without needlessly duplicating the rest of the project.
  const pending = new Set<string>();
  mapDocumentExpressions(scope, expression => {
    Object.values(expression.parameterRefs ?? {}).forEach(id => pending.add(id));
    return expression;
  });
  const parameters = new Map(Object.entries(bound.parameters).map(([name, parameter]) => [parameter.id, { name, parameter }]));
  for (const id of pending) {
    const input = parameters.get(id);
    if (!input) throw new Error("Linked source has a lost parameter. Repair it before making the part independent.");
    scope.parameters[input.name] = input.parameter;
    Object.values(input.parameter.parameterRefs ?? {}).forEach(id => pending.add(id));
  }

  const { [componentId]: _replacedComponent, ...remainingComponents } = document.components;
  // Exclude the old link and its component from the temporary append so a
  // detach does not consume an extra feature or component slot.
  const copied = appendProject({
    ...document,
    components: remainingComponents,
    features: document.features.filter(feature => feature.id !== link.id),
    assemblyJoints: document.assemblyJoints?.filter(joint => joint.parentComponentId !== componentId && joint.childComponentId !== componentId),
  }, scope);
  const appended = copied.document.features.at(-1);
  if (appended?.type !== "extrude") throw new Error("The independent extrusion could not be copied.");
  const originalTimeline = documentTimeline(document);
  const originalStep = originalTimeline.findIndex(item => item.kind === "feature" && item.feature.id === link.id) + 1;
  const cursor = document.timelineCursor;
  const activeRank = cursor === undefined ? undefined : originalTimeline.filter(item =>
    ((item.kind === "sketch" ? item.sketch.timelineStep : item.feature.timelineStep) ?? 0) <= cursor).length;
  const timelineCursor = activeRank === undefined ? undefined : activeRank + Number(activeRank >= originalStep);
  const afterLink = (step?: number) => step !== undefined && step >= originalStep ? step + 2 : step;
  const features = copied.document.features.slice(0, -1).map(feature => ({ ...feature, timelineStep: afterLink(feature.timelineStep) }));
  features.splice(document.features.findIndex(feature => feature.id === link.id), 0, { ...appended, ...identity, timelineStep: originalStep + 1 });
  return {
    document: {
      ...copied.document,
      components: document.components,
      timelineCursor,
      assemblyJoints: document.assemblyJoints,
      sketches: Object.fromEntries(Object.entries(copied.document.sketches).map(([id, sketch]) => [
        id, id === appended.sketchId ? { ...sketch, componentId, timelineStep: originalStep } : { ...sketch, timelineStep: afterLink(sketch.timelineStep) },
      ])),
      features,
    },
    result,
  };
}
