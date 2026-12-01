import { featureComponentId, sketchComponentId } from "../document/components";
import type { CadDocument, ConstructionPlaneReference, Sketch, StraightPlaneEdgeReference } from "../document/schema";
import type { RebuildResult } from "../worker/workerProtocol";

export const constructionEdgeKey = (edge: StraightPlaneEdgeReference) => JSON.stringify([edge.featureId, edge.role, edge.sourceEntityId]);

export function constructionPlaneChoices(document: CadDocument, componentId: string, rebuild?: RebuildResult, consumer?: Sketch) {
  const upstream = (source: { timelineStep?: number }) => !consumer || (source.timelineStep ?? Infinity) < (consumer.timelineStep ?? -Infinity);
  const features = new Map(document.features.filter(feature => !feature.suppressed && upstream(feature) && featureComponentId(document, feature) === componentId)
    .map(feature => [feature.id, feature]));
  const original = consumer ? rebuild?.constructionPlaneProofs?.[consumer.id] : undefined;
  const faces = (rebuild?.availableFaces ?? []).filter(face => features.has(face.featureId)).map(face => ({
    id: face.id, label: face.label, featureId: face.featureId, stableFaceId: face.id,
  }));
  for (const face of original?.faces ?? []) {
    const owner = features.get(face.featureId);
    if (owner && !faces.some(choice => choice.id === face.stableFaceId)) faces.push({
      id: face.stableFaceId, label: `${owner.name} — reference at the sketch step`, ...face,
    });
  }
  const nativeEdges = (rebuild?.availableEdges ?? []).filter(edge => edge.sourceEntityId !== undefined);
  const edgeChoices = original?.edge ? [...nativeEdges, original.edge] : nativeEdges;
  const edgeIds = new Set<string>();
  const lineOrders = new Map<string, Map<string, number>>();
  const edges = edgeChoices.flatMap(edge => {
    const owner = features.get(edge.featureId);
    if (owner?.type !== "extrude" || !edge.sourceEntityId) return [];
    if (!lineOrders.has(owner.sketchId)) {
      const lines = Object.values(document.sketches[owner.sketchId]?.entities ?? {}).filter(entity => entity.type === "line" && !entity.construction);
      lineOrders.set(owner.sketchId, new Map(lines.map((line, index) => [line.id, index + 1])));
    }
    const index = lineOrders.get(owner.sketchId)?.get(edge.sourceEntityId);
    if (index === undefined) return [];
    const ref = { featureId: owner.id, role: edge.role, sourceEntityId: edge.sourceEntityId };
    const cap = edge.role === "startCapPerimeter" ? "start cap" : "end cap";
    const id = constructionEdgeKey(ref);
    if (edgeIds.has(id)) return [];
    edgeIds.add(id);
    return [{ id, label: `${owner.name} — ${cap}, line ${index}`, ref }];
  });
  const paths = Object.values(document.sketches).filter(sketch => sketch.id !== consumer?.id && upstream(sketch) &&
    !sketch.projections?.length && sketchComponentId(document, sketch.id) === componentId).flatMap(sketch =>
      Object.values(sketch.entities).filter(entity => (entity.type === "line" || entity.type === "arc") && !entity.construction)
        .map((entity, index) => ({
          id: entity.id, label: `${sketch.name} — ${entity.type} ${index + 1}`,
          pathSketchId: sketch.id, pathEntityId: entity.id,
        })),
    );
  return { faces, edges, paths };
}

export const constructionPlaneNames: Record<ConstructionPlaneReference["type"], string> = {
  angle: "Plane at angle",
  midplane: "Midplane",
  pathNormal: "Perpendicular to path",
};
