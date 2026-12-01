import { nowIso, upsertFeature } from "../cad/document/CadDocument";
import { addComponent, featureComponentId } from "../cad/document/components";
import { IDENTITY_PLACEMENT, withComponentPlacement } from "../cad/document/componentPlacement";
import { createId, stableBodyIdForFeature } from "../cad/document/ids";
import { componentLink, linkedComponentSource, linkedPartSource } from "../cad/document/linkedParts";
import { documentTimeline, timelineItemId } from "../cad/document/timelineOrdering";
import type { CadDocument, ComponentPlacement } from "../cad/document/schema";
import { bindDocumentExpressions, mapDocumentExpressions } from "../cad/parameters/expressionBindings";
import { appendProject } from "../persistence/appendProject";

export function instantiatePart(document: CadDocument, componentId: string, name?: string, placement?: ComponentPlacement) {
  const { feature: source } = linkedComponentSource(document, componentId);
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
  const { feature: source, componentId: sourceComponentId, modifiers, sketches } = linkedPartSource(document, link.sourceFeatureId);
  const identity = { id: link.id, name: link.name, componentId, timelineStep: link.timelineStep, createdAt: link.createdAt };
  const result = { id: componentId, featureId: link.id, bodyId: stableBodyIdForFeature(link.id) };
  if (source.type === "stepImport")
    return { document: { ...upsertFeature(document, { ...source, ...identity }), timelineCursor: document.timelineCursor }, result };

  const bound = bindDocumentExpressions(document);
  const featureIds = new Set([source.id, ...modifiers.map(feature => feature.id)]);
  const scope: CadDocument = {
    ...bound,
    rootComponentId: sourceComponentId,
    components: { [sourceComponentId]: bound.components[sourceComponentId] },
    sketches: Object.fromEntries([...sketches.keys()].map(id => [id, bound.sketches[id]])),
    features: bound.features.filter(feature => featureIds.has(feature.id)),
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

  const { document: copied } = appendProject(document, scope, { replaceLinkedPartId: link.id });
  const copiedSteps = documentTimeline(copied).filter(item =>
    (item.kind === "sketch" ? item.sketch.componentId : featureComponentId(copied, item.feature)) === componentId);
  const original = documentTimeline(document);
  const linkRank = original.findIndex(item => timelineItemId(item) === link.id) + 1;
  const cursor = document.timelineCursor;
  const activeRank = cursor === undefined ? undefined : original.filter(item =>
    ((item.kind === "sketch" ? item.sketch.timelineStep : item.feature.timelineStep) ?? 0) <= cursor).length;
  const timelineCursor = activeRank === undefined ? undefined :
    activeRank + (activeRank >= linkRank ? copiedSteps.length - 1 : 0);
  const timeline = original.flatMap(item => timelineItemId(item) === link.id ? copiedSteps : [item]);
  return {
    document: {
      ...copied,
      timelineCursor,
      sketches: Object.fromEntries(timeline.flatMap((item, index) => item.kind === "sketch"
        ? [[item.sketch.id, { ...item.sketch, timelineStep: index + 1 }]] : [])),
      features: timeline.flatMap((item, index) => item.kind === "feature"
        ? [{ ...item.feature, ...(item.feature.id === link.id ? identity : {}), timelineStep: index + 1 }] : []),
    },
    result,
  };
}
