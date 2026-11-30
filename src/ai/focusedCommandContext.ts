import { featureComponentId, sketchComponentId } from "../cad/document/components";
import { buildDependencyGraph, dependencyKey, dependencySelectionKey, traceDependencies } from "../cad/document/dependencyGraph";
import { stableBodyIdForFeature } from "../cad/document/ids";
import type { CadDocument, SelectionRef } from "../cad/document/schema";
import type { CommandAgentContext, CommandAgentFace } from "./commandAgentPlan";

interface LocalContext {
  session: number;
  document: CadDocument;
  activeComponentId: string;
  selection: SelectionRef[];
  native: boolean;
  bodies: CommandAgentContext["bodies"];
  faces: CommandAgentFace[];
  diagnostics: Array<{ sourceId?: string; message: string }>;
}

/** Derive the shareable subset from the same local snapshot available to scripts. */
export function focusedCommandContext(source: LocalContext): CommandAgentContext {
  const { document, activeComponentId, selection } = source;
  const graph = buildDependencyGraph(document);
  const featuresById = new Map(document.features.map(feature => [feature.id, feature]));
  const included = new Set<string>();
  const targets = new Set<string>();
  const roots: string[] = [];
  const selectedFaces = new Set<string>();
  for (const item of selection) {
    if (item.documentId !== document.id) throw new Error("Selection belongs to an old project.");
    const face = item.kind === "face" ? source.faces.find(candidate => candidate.id === item.id) : undefined;
    const key = face ? dependencyKey("feature", face.featureId) : dependencySelectionKey(graph, item, document.id);
    const node = key ? graph.nodes.get(key) : undefined;
    if (!node || node.missing) throw new Error("Select a current part, supported face, feature, sketch, or parameter before sharing focused context.");
    roots.push(node.key);
    if (face) {
      selectedFaces.add(face.id);
      const writer = graph.bodyWriters.get(face.bodyId);
      if (writer) roots.push(dependencyKey("feature", writer));
    }
    if (node.kind === "sketch") targets.add(sketchComponentId(document, node.id));
    else if (node.kind === "feature") targets.add(featureComponentId(document, featuresById.get(node.id)!));
  }
  if (!selection.length) {
    targets.add(activeComponentId);
    for (const feature of document.features)
      if (featureComponentId(document, feature) === activeComponentId) roots.push(dependencyKey("feature", feature.id));
    for (const sketch of Object.values(document.sketches))
      if (sketchComponentId(document, sketch.id) === activeComponentId) roots.push(dependencyKey("sketch", sketch.id));
    // A fresh design may have parameters before it has any sketches or solids.
    if (!roots.length && Object.keys(document.components).length === 1)
      for (const parameter of Object.values(document.parameters)) roots.push(dependencyKey("parameter", parameter.id));
  }
  if (!targets.size) targets.add(activeComponentId);
  for (const key of roots) {
    if (included.has(key)) continue;
    const stack = [key];
    while (stack.length) {
      const current = stack.pop()!;
      if (included.has(current)) continue;
      included.add(current);
      for (const edge of graph.inputs.get(current) ?? []) stack.push(edge.from);
    }
  }
  const features = document.features.filter(feature => included.has(dependencyKey("feature", feature.id)));
  const sketches = Object.fromEntries(Object.entries(document.sketches).filter(([id]) => included.has(dependencyKey("sketch", id))));
  const parameters = Object.fromEntries(Object.entries(document.parameters).filter(([, parameter]) => included.has(dependencyKey("parameter", parameter.id))));
  const components = new Set([document.rootComponentId, activeComponentId, ...targets]);
  for (const feature of features) components.add(featureComponentId(document, feature));
  for (const id of Object.keys(sketches)) components.add(sketchComponentId(document, id));
  const sharedParameterUses = Object.values(parameters).flatMap(parameter => {
    const uses = traceDependencies(graph, dependencyKey("parameter", parameter.id), "outputs").entries
      .filter(({ node }) => !node.missing && (node.kind === "feature" || node.kind === "sketch") && !included.has(node.key)).length;
    return uses ? [{ parameterId: parameter.id, outsideScope: uses }] : [];
  });
  const featureIds = new Set(features.map(feature => feature.id));
  const bodyIds = new Set(features.filter(feature => targets.has(featureComponentId(document, feature)))
    .map(feature => stableBodyIdForFeature(feature.id)));
  const bodies = source.bodies.filter(body => bodyIds.has(body.id));
  const faces = source.faces.filter(face => featureIds.has(face.featureId) && bodyIds.has(face.bodyId) && targets.has(face.componentId));
  faces.sort((a, b) => Number(selectedFaces.has(b.id)) - Number(selectedFaces.has(a.id)));
  const diagnosticIds = new Set([...Object.keys(sketches), ...featureIds, ...Object.values(parameters).map(parameter => parameter.id), ...targets]);
  const diagnostics = source.diagnostics.filter(issue => issue.sourceId && diagnosticIds.has(issue.sourceId)).map(issue => issue.message);

  // Copy only model fields needed to explain this edit. Personal notes, saved
  // configurations, assembly joints and camera data are never shared in Focused.
  return {
    ...source,
    selection: selection.map(({ kind, id, documentId }) => ({ kind, id, documentId })),
    document: {
      schemaVersion: document.schemaVersion, id: document.id, name: document.name,
      units: document.units, unitSettings: document.unitSettings, createdAt: document.createdAt, updatedAt: document.updatedAt,
      rootComponentId: document.rootComponentId, timelineCursor: document.timelineCursor,
      components: Object.fromEntries(Object.entries(document.components).filter(([id]) => components.has(id))),
      parameters, sketches, features,
    },
    focus: { componentIds: [...targets], sharedParameterUses, omittedFaces: Math.max(0, faces.length - 32) },
    bodies,
    faces: faces.slice(0, 32),
    diagnostics: diagnostics.slice(0, 32),
  };
}
