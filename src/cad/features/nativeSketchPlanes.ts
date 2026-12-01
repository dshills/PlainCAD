import { isConstructionPlane, planeFaceReferences } from "../document/constructionPlaneReferences";
import { NativeEdgeProofCache } from "./nativeEdgeProofCache";
import type { CadDocument, FacePlaneReference } from "../document/schema";
import { documentTimeline, timelineItemId } from "../document/timelineOrdering";
import { stableBodyIdForFeature } from "./featureGraph";
import { faceReferenceBodyId } from "../document/faceReferences";
import { PocketFloorMismatchError, type KernelAdapter, type KernelShape, type RenderMesh } from "../kernel/KernelAdapter";
import type { ConstructionPlaneProof, RebuildError } from "../worker/workerProtocol";
import { importedPlanePrefix } from "../sketch/importedPlanes";
import { trackPocketTreatmentEdges } from "./pocketEdgeTreatment";
import type { AvailableFace, resolveDocumentPlanes } from "../sketch/planes";

type PlaneResolution = ReturnType<typeof resolveDocumentPlanes>;

function validateFace(kernel: KernelAdapter, shape: KernelShape, face: AvailableFace, profiles: PlaneResolution["pocketFloorProfiles"]) {
  if (face.role === "pocketFloor") {
    const profile = profiles?.get(face.id);
    if (!profile || !kernel.validatePocketFloor) throw new Error("Pocket floor reference validation is unavailable. Reselect a supported upstream face.");
    kernel.validatePocketFloor(shape, face.transform, profile);
  } else {
    if (!kernel.validatePlanarFace) throw new Error("Native face reference validation is unavailable.");
    kernel.validatePlanarFace(shape, face.transform);
  }
}

function validateRetainedFace(kernel: KernelAdapter, shape: KernelShape, face: AvailableFace, profiles: PlaneResolution["pocketFloorProfiles"], retainedFloors?: ReadonlyMap<string, KernelShape>) {
  if (face.role === "pocketFloor") {
    const proved = retainedFloors?.get(face.id);
    if (!proved) throw new Error("Pocket floor was not created by its owner cut. Use a blind cut or reselect a supported upstream face.");
    if (proved === shape) return;
  }
  validateFace(kernel, shape, face, profiles);
}

// Plane metadata is resolved before modeling. Confirm references against the
// actual upstream shape at each sketch's timeline position, including sketches
// without a downstream feature. A later modifier does not invalidate an earlier sketch.
export function nativeSketchPlaneValidator(
  document: CadDocument,
  planes: PlaneResolution,
  kernel: KernelAdapter,
  bodies: ReadonlyMap<string, { shape: KernelShape; mesh?: RenderMesh }>,
  failedBodies: ReadonlySet<string>,
  errors: RebuildError[],
  edgeProofCache = new NativeEdgeProofCache(),
) {
  const timeline = documentTimeline(document);
  const rank = new Map(
    timeline.map((item, index) => [timelineItemId(item), index]),
  );
  const pending = timeline
    .flatMap((item) => (item.kind === "sketch" ? [item.sketch] : []))
    .filter(sketch => isConstructionPlane(sketch.plane) || planeFaceReferences(sketch.plane).length > 0);
  const invalidSketchIds = new Set<string>();
  const constructionProofs = new Map<string, ConstructionPlaneProof>();
  const pocketEdges = trackPocketTreatmentEdges(document, planes, kernel);
  const retainedFloors = new Map<string, KernelShape>(), lostFloorErrors = new Map<string, string>();
  const floors = planes.faces.filter(face => face.role === "pocketFloor");
  const floorsByOwner = new Map(floors.map(face => [face.featureId, face]));
  const floorsById = new Map(floors.map(face => [face.id, face]));
  let pocketInput: { featureId: string; shape: KernelShape } | undefined;
  let next = 0;
  const proveFace = (ref: FacePlaneReference) => {
    const bodyId = faceReferenceBodyId(document, ref),
      body = bodyId && bodies.get(bodyId),
      face = planes.faces.find(
        (face) =>
          face.id === ref.stableFaceId && face.featureId === ref.featureId,
      );
    if (!bodyId || !body || failedBodies.has(bodyId) || !face)
      throw new Error(
        "Sketch plane owner failed to build or was absorbed. Reselect a surviving upstream planar face.",
      );
    const lostFloor = lostFloorErrors.get(face.id);
    if (lostFloor) throw new Error(lostFloor);
    const imported = importedPlanePrefix(ref.featureId);
    if (face.id.startsWith(imported)) {
      if (body.mesh?.kernelOperation !== "stepImport")
        throw new Error("The original imported solid was modified before this sketch. Reselect a supported upstream face.");
      const plane = kernel.inspectPlanarFace?.(body.shape, face.transform.origin, face.transform.normal);
      const coordinates = plane && [plane.origin.x, plane.origin.y, plane.origin.z, plane.normal.x, plane.normal.y, plane.normal.z];
      if (!coordinates || imported + coordinates.join(",") !== face.id)
        throw new Error("Imported STEP plane identity changed. Reselect a supported planar face.");
    } else {
      validateRetainedFace(kernel, body.shape, face, planes.pocketFloorProfiles, retainedFloors);
    }
  };
  const validateUntil = (limit: number) => {
    while (next < pending.length && rank.get(pending[next].id)! < limit) {
      const sketch = pending[next++], plane = sketch.plane;
      try {
        const metadataError = planes.errors.get(sketch.id);
        if (metadataError && !isConstructionPlane(plane))
          continue; // Already reported during the initial plane resolution.
        if (plane.type === "pathNormal" && invalidSketchIds.has(plane.pathSketchId))
          throw new Error("The path sketch plane failed native validation. Repair the path or reselect it.");
        if (plane.type === "angle") {
          const id = stableBodyIdForFeature(plane.edge.featureId), body = bodies.get(id);
          if (!body || failedBodies.has(id) || !edgeProofCache.read(kernel, body.shape).some(edge =>
            edge.role === plane.edge.role && edge.sourceEntityId === plane.edge.sourceEntityId))
            throw new Error(metadataError ?? "The selected straight edge was lost, split or absorbed. Reselect a surviving upstream edge.");
          constructionProofs.set(sketch.id, { edge: plane.edge });
        }
        let faceError: unknown;
        for (const ref of planeFaceReferences(plane)) {
          try {
            proveFace(ref);
            if (plane.type === "midplane") {
              const faces = constructionProofs.get(sketch.id)?.faces ?? [];
              faces.push({ featureId: ref.featureId, stableFaceId: ref.stableFaceId });
              constructionProofs.set(sketch.id, { faces });
            }
          } catch (error) {
            faceError ??= error;
          }
        }
        if (metadataError) throw new Error(metadataError);
        if (faceError) throw faceError;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        invalidSketchIds.add(sketch.id);
        planes.transforms.delete(sketch.id);
        planes.errors.set(sketch.id, message);
        errors.push({
          id: `sketch:${sketch.id}:native-plane`,
          source: "sketch",
          sourceId: sketch.id,
          message,
        });
      }
    }
  };
  return {
    invalidSketchIds,
    constructionProofs,
    retainedFloors,
    pocketEdges,
    afterFeature: (id: string, affectedBodyIds: readonly string[]) => {
      pocketEdges.retained(affectedBodyIds, bodies);
      // Once a successful modifier destroys a floor, a later lookalike cannot
      // revive its identity. Earlier sketches have already been validated.
      for (const [floorId, previous] of retainedFloors) {
        const floor = floorsById.get(floorId);
        if (!floor?.bodyId || !affectedBodyIds.includes(floor.bodyId)) continue;
        const current = bodies.get(floor.bodyId)?.shape;
        if (current === previous) continue;
        try {
          if (!current) throw new Error("Pocket floor target was removed or absorbed. Reselect a supported upstream face.");
          validateFace(kernel, current, floor, planes.pocketFloorProfiles);
          retainedFloors.set(floorId, current);
        } catch (error) {
          retainedFloors.delete(floorId);
          lostFloorErrors.set(floorId, error instanceof Error ? error.message : "Pocket floor was lost. Reselect a supported upstream face.");
        }
      }
      const face = floorsByOwner.get(id);
      const body = face?.bodyId ? bodies.get(face.bodyId) : undefined;
      const previous = pocketInput?.featureId === id ? pocketInput.shape : undefined;
      if (!face || !body || !previous || previous === body.shape) return;
      try {
        // Re-prove at this exact stage even when the cut shape came from the native cache.
        validateFace(kernel, body.shape, face, planes.pocketFloorProfiles);
      } catch { return; /* Through-depth and incomplete cuts do not create a usable floor. */ }
      try {
        validateFace(kernel, previous, face, planes.pocketFloorProfiles);
        lostFloorErrors.set(face.id, "This pocket floor already existed before its cut. Reselect the original supported face.");
      } catch (error) {
        // A definite mismatch establishes creation. Ambiguity, resource limits
        // and incomplete native inspection cannot authorize a new identity.
        if (error instanceof PocketFloorMismatchError) {
          retainedFloors.set(face.id, body.shape);
          pocketEdges.created(face, previous, body.shape);
        } else lostFloorErrors.set(face.id, "Could not verify that this cut created the pocket floor. Reselect a supported upstream face.");
      }
    },
    beforeFeature: (id: string) => {
      const position = rank.get(id);
      if (position !== undefined) validateUntil(position);
      const bodyId = floorsByOwner.get(id)?.bodyId;
      const shape = bodyId && !failedBodies.has(bodyId) ? bodies.get(bodyId)?.shape : undefined;
      // This wrapper remains owned by the rebuild, including on cache hits.
      pocketInput = shape ? { featureId: id, shape } : undefined;
    },
    finish: () => validateUntil(Infinity),
  };
}

export function currentNativeFaces(
  faces: AvailableFace[],
  kernel: KernelAdapter,
  bodies: ReadonlyMap<string, { shape: KernelShape }>,
  failedBodies: ReadonlySet<string>,
  profiles?: PlaneResolution["pocketFloorProfiles"],
  retainedFloors?: ReadonlyMap<string, KernelShape>,
): AvailableFace[] {
  if (!kernel.validatePlanarFace) return [];
  return faces.filter((face) => {
    const id = face.bodyId ?? stableBodyIdForFeature(face.featureId),
      body = bodies.get(id);
    if (!body || failedBodies.has(id)) return false;
    try {
      validateRetainedFace(kernel, body.shape, face, profiles, retainedFloors);
      return true;
    } catch {
      // Lost or ambiguous faces are not offered for selection.
      return false;
    }
  });
}
