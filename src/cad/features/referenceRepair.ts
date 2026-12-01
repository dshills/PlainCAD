import { touchDocument } from "../document/CadDocument";
import { featureComponentId, sketchComponentId } from "../document/components";
import { documentTimeline, timelineItemId } from "../document/timelineOrdering";
import type { CadDocument, FacePlaneReference, SelectionRef, SketchPlaneReference, TopologyRef } from "../document/schema";
import { isNativeGeometrySource } from "../kernel/geometrySource";
import { transformPoint, type AvailableFace, type Point3 } from "../sketch/planes";
import type { AvailableEdge, AvailablePocketTreatmentEdge, RebuildResult } from "../worker/workerProtocol";
import { capOperationGeometry, individualCapOperationGeometry } from "./operationTargetGeometry";
import { createExtrudeEdgeRef, stableExtrudeEdgeId } from "./topologyRefs";

const MAX_REPAIR_CHOICES = 256;

interface RepairTarget {
  id: string;
  kind: "sketch" | "feature";
  name: string;
  componentId: string;
  references: { kind: "face" | "edge"; id: string; label: string; requiresReselection?: true }[];
  straightEdge?: boolean;
}

export type ReferenceRepairTarget = RepairTarget;

type Candidate =
  | { kind: "face"; id: string; label: string; face: AvailableFace }
  | { kind: "edge"; id: string; label: string; edge: AvailableEdge | AvailablePocketTreatmentEdge };

export type RepairCandidate = Candidate;
export interface RepairOutline {
  points: readonly Point3[];
  closed?: boolean;
}

function faceReference(face: AvailableFace): FacePlaneReference {
  return { type: "face", featureId: face.featureId, stableFaceId: face.id };
}

export function referenceRepairTarget(document: CadDocument, selection?: Pick<SelectionRef, "id" | "kind">): RepairTarget | undefined {
  if (selection?.kind === "sketch") {
    const sketch = Object.hasOwn(document.sketches, selection.id) ? document.sketches[selection.id] : undefined;
    if (!sketch) return;
    const plane = sketch.plane;
    const base = { id: sketch.id, kind: "sketch" as const, name: sketch.name, componentId: sketchComponentId(document, sketch.id) };
    if (plane.type === "angle") return { ...base, straightEdge: true, references: [{
      id: stableExtrudeEdgeId(plane.edge.featureId, plane.edge.role, plane.edge.sourceEntityId), kind: "edge", label: "Axis edge",
    }] };
    const faces = plane.type === "midplane" ? [plane.firstFace, plane.secondFace] :
      plane.type === "face" ? [plane] : plane.type === "offset" && typeof plane.base !== "string" ? [plane.base] : [];
    if (faces.length) return { ...base, references: faces.map((face, index) => ({
      id: face.stableFaceId, kind: "face", label: faces.length > 1 ? (index === 0 ? "First face" : "Second face") : "Support face",
      ...(face.lost ? { requiresReselection: true as const } : {}),
    })) };
  } else if (selection?.kind === "feature") {
    const feature = document.features.find(item => item.id === selection.id);
    if ((feature?.type === "fillet" || feature?.type === "chamfer") && !feature.suppressed && feature.targetEdgeRefs.length === 1) {
      const ref = feature.targetEdgeRefs[0];
      return {
        id: feature.id, kind: "feature", name: feature.name, componentId: featureComponentId(document, feature),
        references: [{ id: ref.stableHint ?? ref.transientId, kind: "edge", label: "Treatment edge",
          ...(ref.repairRequired ? { requiresReselection: true as const } : {}) }],
      };
    }
  }
}

/** Probe the native body at the consumer's authored position. Later modifiers
 * can consume a valid reference or create geometry the consumer cannot use. */
export function referenceRepairPrefix(document: CadDocument, target: RepairTarget): CadDocument {
  const timeline = documentTimeline(document);
  const step = timeline.findIndex(item => item.kind === target.kind && timelineItemId(item) === target.id);
  if (step < 0) throw new Error("The reference owner was lost from History.");
  const upstream = new Set(timeline.slice(0, step).map(timelineItemId));
  const features = document.features.filter(feature => upstream.has(feature.id));
  // Joint data is project-wide. Defer relationships whose mating geometry
  // has not been authored at this step. The full preview revalidates every joint.
  const hasMatingOwner = (id: string, componentId: string) => features.some(feature =>
    feature.type === "extrude" && feature.operation === "newBody" &&
    (!feature.termination || feature.termination.type === "distance") &&
    id.startsWith(`extrude:${feature.id}:`) && featureComponentId(document, feature) === componentId);
  const assemblyJoints = document.assemblyJoints?.filter(joint => joint.type === "screw"
    ? upstream.has(joint.screwFeatureId) && upstream.has(joint.nutFeatureId)
    : hasMatingOwner(joint.sourceFaceId, joint.childComponentId) &&
      hasMatingOwner(joint.targetFaceId, joint.parentComponentId));
  return {
    ...document,
    sketches: Object.fromEntries(Object.entries(document.sketches).filter(([id]) => upstream.has(id))),
    features,
    ...(assemblyJoints ? { assemblyJoints } : {}),
  };
}

export function assertReferenceRepairProof(result: RebuildResult, documentId: string, error: string) {
  if (result.documentId !== documentId || !result.success || result.errors.length ||
    result.meshes.some(mesh => !isNativeGeometrySource(mesh.geometrySource) ||
      !mesh.geometryAssertions?.valid || !Number.isFinite(mesh.geometryAssertions.volume) ||
      mesh.geometryAssertions.volume <= 0 || !Number.isInteger(mesh.geometryAssertions.solidCount) || mesh.geometryAssertions.solidCount < 1)) {
    throw new Error(result.errors.length ? `${error} ${result.errors.map(issue => issue.message).join(" ")}` : error);
  }
}

function limitChoices(choices: Candidate[], target: RepairTarget) {
  const originalIds = new Set(target.references.map(reference => reference.id));
  return [...choices.filter(choice => originalIds.has(choice.id)), ...choices.filter(choice => !originalIds.has(choice.id))]
    .slice(0, MAX_REPAIR_CHOICES);
}

export function referenceRepairChoices(document: CadDocument, target: RepairTarget, result: RebuildResult): Candidate[] {
  const owners = new Map(document.features.filter(feature => !feature.suppressed &&
    featureComponentId(document, feature) === target.componentId).map(feature => [feature.id, feature]));
  const nativeBodies = new Set(result.meshes.map(mesh => mesh.bodyId));
  if (target.references[0].kind === "face") {
    return limitChoices((result.availableFaces ?? []).flatMap(face => {
      if (!owners.has(face.featureId) || !nativeBodies.has(face.bodyId ?? `body:${face.featureId}`)) return [];
      return [{ kind: "face" as const, id: face.id, label: face.label, face }];
    }), target);
  }
  const cap = (result.availableEdges ?? []).flatMap(edge => {
    const owner = owners.get(edge.featureId);
    if (owner?.type !== "extrude" || !nativeBodies.has(edge.bodyId)) return [];
    const sketch = document.sketches[owner.sketchId];
    const source = edge.sourceEntityId && sketch?.entities[edge.sourceEntityId];
    if ((edge.sourceEntityId && !source) || (target.straightEdge && (!source || source.type !== "line"))) return [];
    const role = edge.role === "startCapPerimeter" ? "start cap" : "end cap";
    const index = source ? Object.values(sketch.entities).filter(item => item.type === source.type && !item.construction)
      .findIndex(item => item.id === source.id) : -1;
    return [{ kind: "edge" as const, id: stableExtrudeEdgeId(edge.featureId, edge.role, edge.sourceEntityId),
      label: `${owner.name} — ${role}, ${source ? `${source.type} ${index + 1}` : "entire perimeter"}`, edge }];
  });
  const pocket = target.straightEdge ? [] : (result.availablePocketTreatmentEdges ?? []).flatMap(edge =>
    owners.has(edge.featureId) && nativeBodies.has(edge.bodyId)
      ? [{ kind: "edge" as const, id: edge.id, label: edge.label, edge }] : []);
  return limitChoices([...cap, ...pocket], target);
}

export function repairReferenceOutlines(
  candidate: Candidate, prefix: CadDocument, result: RebuildResult,
): RepairOutline[] {
  if (candidate.kind === "face") {
    const bounds = result.meshes.find(mesh => mesh.bodyId ===
      (candidate.face.bodyId ?? `body:${candidate.face.featureId}`))?.bounds;
    // A small plane marker shows the verified frame without pretending to
    // recover the full face boundary from its support plane.
    const radius = bounds ? Math.max(...bounds.max.map((max, index) => max - bounds.min[index])) * 0.12 : 1;
    const points = [[-radius, -radius], [radius, -radius], [radius, radius], [-radius, radius]]
      .map(([x, y]) => transformPoint(candidate.face.transform, x, y));
    return [{ points, closed: true }];
  }
  const { edge } = candidate;
  if ("start" in edge) return [{ points: [edge.start, edge.end] }];
  const end = edge.role === "endCapPerimeter";
  const geometry = edge.sourceEntityId ? individualCapOperationGeometry(edge.featureId, end, edge.sourceEntityId, prefix, result) :
    capOperationGeometry(edge.featureId, end, prefix, result);
  return geometry.loops.map(points => ({ points, closed: geometry.closed ?? !edge.sourceEntityId }));
}

export function stageReferenceRepair(
  document: CadDocument, target: RepairTarget, candidates: readonly Candidate[], ids: readonly string[],
): CadDocument {
  if (ids.length !== target.references.length || new Set(ids).size !== ids.length)
    throw new Error("Choose one verified replacement per reference. Midplane faces must be distinct.");
  const selected = ids.map((id, index) => {
    const candidate = candidates.find(item => item.id === id && item.kind === target.references[index].kind);
    if (!candidate) throw new Error("The replacement was not verified at this History step. Reload the choices.");
    return candidate;
  });
  if (ids.every((id, index) => id === target.references[index].id && !target.references[index].requiresReselection))
    throw new Error("Choose a different face or edge before previewing.");
  const [first, second] = selected;
  if (target.kind === "sketch") {
    const sketch = document.sketches[target.id], original = sketch.plane;
    let plane: SketchPlaneReference;
    if (original.type === "angle" && first.kind === "edge" && !("start" in first.edge) && first.edge.sourceEntityId)
      plane = { ...original, edge: { featureId: first.edge.featureId, role: first.edge.role, sourceEntityId: first.edge.sourceEntityId } };
    else if (original.type === "midplane" && first.kind === "face" && second?.kind === "face")
      plane = { ...original, firstFace: faceReference(first.face), secondFace: faceReference(second.face) };
    else if (original.type === "offset" && first.kind === "face")
      plane = { ...original, base: faceReference(first.face) };
    else if (original.type === "face" && first.kind === "face")
      plane = faceReference(first.face);
    else throw new Error("The selected replacement does not match the sketch's saved reference type.");
    return touchDocument({ ...document, sketches: { ...document.sketches, [sketch.id]: { ...sketch, plane } } });
  }
  if (first.kind !== "edge") throw new Error("Choose a native treatment edge.");
  const { edge } = first;
  const replacement: TopologyRef = createExtrudeEdgeRef(edge.featureId, edge.role, edge.sourceEntityId, edge.bodyId);
  return touchDocument({
    ...document, features: document.features.map(feature => feature.id === target.id &&
      (feature.type === "fillet" || feature.type === "chamfer") ? { ...feature, targetEdgeRefs: [replacement] } : feature),
  });
}
