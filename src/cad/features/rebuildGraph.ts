import { isConstructionPlane } from "../document/constructionPlaneReferences";
import { buildSplitBody, splitOriginPlane } from "./splitBody";
import { buildCombine, combineScope } from "./combineBodies";
import { isNativeGeometrySource } from "../kernel/geometrySource";
import { createFittedPartShape, followFittedPlacements } from "./fittedPart";
import { matchingLeadJointFeatures, resolveAssemblyPlacements } from "../document/assemblyJoints";
import { assemblyCollisions } from "./assemblyCollisions";
import { NativeFeatureCache } from "./nativeFeatureCache";
import { refineNativeDisplayMeshes, type DisplayMeshRequest } from "../kernel/displayMesh";
import type { NativeStepExport } from "../kernel/nativeStep";
import { applyComponentPlacements } from "./componentPlacement";
import { attachDisplayEdges } from "./displayEdges";
import { placedPoint, placedVector, placementTransform } from "../document/componentPlacement";
import { bodyComponentId } from "../document/components";
import { nativeFeatureSignature } from "./nativeFeatureSignature";
import { currentNativePocketEdges } from "./nativePocketEdges";
import { currentImportedPlanes } from "../sketch/importedPlanes";
import { currentNativeEdges } from "./nativeEdgeTargets";
import { NativeEdgeProofCache } from "./nativeEdgeProofCache";
import { materializeSketchProjections } from "../sketch/sketchProjection";
import { documentTimeline } from "../document/timelineOrdering";
import { nativeProjectionValidator } from "./nativeProjectionValidator";
import { currentNativeFaces, nativeSketchPlaneValidator } from "./nativeSketchPlanes";
import { currentNativeHoleRims } from "./nativeHoleRims";
import { resolveThreadDimensions } from "../hardware/threadSettings";
import { leadScrewDimensions } from "../hardware/leadScrewSettings";
import { faceReferenceBodyId } from "../document/faceReferences";
import { absorbedBodyIds, createsBody, isPocketEdgeRole, targetBodyIds } from "../document/bodyScopes";
import { extrusionSweep, throughAllDistance } from "./extrusionSweep";
import { MODEL_RESOURCE_LIMITS } from "../resourceLimits";
import { assertProjectJsonShape } from "../../persistence/importSafety";
import { refreshBoundNames, validateParameterBindings } from "../parameters/expressionBindings";
import {
  CadBody,
  RebuildError,
  RebuildResult,
  RebuildWarning,
} from "../worker/workerProtocol";
import {
  CadDocument,
  ChamferFeature,
  ExtrudeFeature,
  FilletFeature,
  HoleFeature,
  RevolveFeature,
} from "../document/schema";
import { evaluateExpressionRef } from "../parameters/expressionEvaluator";
import { solveSketch } from "../sketch/SketchSolver";
import { detectProfiles } from "../sketch/profileDetection";
import { NativeKernel } from "../kernel/NativeKernel";
import { evaluateParameters } from "../parameters/expressionEvaluator";
import { validateDocument } from "../document/validate";
import {
  HoleScopeError,
  KernelAdapter,
  KernelShape,
  RenderMesh,
} from "../kernel/KernelAdapter";
import { TESSELLATION_LOD } from "../kernel/tessellationCache";
import { getDisposableScopeMetrics } from "../kernel/disposableScope";
import { placeDocumentPlanes, resolveDocumentPlanes, SketchPlaneTransform } from "../sketch/planes";
import { planFeatureGraph, stableBodyIdForFeature } from "./featureGraph";
import { resolveRevolveAxis } from "./revolveAxis";
import { circularSection, loftCircularSections, loftRectangles, sweepCircle } from "./profileSolids";
import { loftSections } from "../document/loftSections";
import { treatPocketEdge, type trackPocketTreatmentEdges } from "./pocketEdgeTreatment";
import { resolveSupportedEdgeRefs } from "./topologyRefs";
import { featurePatternTransforms, patternSource, patternToolBounds, patternBoundsMayOverlap, MAX_FEATURE_PATTERN_COUNT } from "./featurePattern";
import type { FeaturePatternFeature } from "../document/schema";

const kernel = new NativeKernel();
const edgeProofCache = new NativeEdgeProofCache();
const liveHandleLimit = NativeKernel.liveHandleLimit;
const nativeFeatureCache = new NativeFeatureCache(liveHandleLimit === undefined ? {} : { shapes: Math.floor(liveHandleLimit / 2) });

export function clearNativeFeatureCache() { nativeFeatureCache.clear(); }
let seedDocumentId: string | undefined;
const sketchSeeds = new Map<
  string,
  { signature: string; solved: ReturnType<typeof solveSketch> }
>();

interface RebuildOptions {
  includeDisplayEdges?: boolean;
  /** Worker heartbeat between bounded synchronous modeling operations. */
  onNativeProgress?: (stage: string) => void;
    /** Disposable viewer job only. Native handles remain owned by this rebuild. */
    displayMeshRequest?: DisplayMeshRequest["bodies"];
    /** Export current world-positioned native solids before their ownership ends. */
    exportStepBodyIds?: readonly string[];
    captureDrawingBodyId?: string;
    exportUnion?: boolean;
    exportBodyIds?: readonly string[];
    captureTargetScopeFeatureId?: string;
    /** Worker session boundary; old-session native handles must not survive. */
    epoch?: number;
    /** Controlled cold/native validation; ordinary rebuilds reuse successful outputs. */
    reuseNativeFeatures?: boolean;
  }
export function rebuildDocument(document: CadDocument, options: RebuildOptions = {}): RebuildResult {
  try { return rebuildDocumentInternal(document, options); }
  catch (error) { nativeFeatureCache.finish(false); throw error; }
}
function rebuildDocumentInternal(document: CadDocument, options: RebuildOptions): RebuildResult {
  const started = performance.now();
  const shellAvailable = NativeKernel.shellAvailable();
  const disposableMetricsStarted = getDisposableScopeMetrics();
  nativeFeatureCache.begin(document.id, kernel, options.epoch);
  const errors: RebuildError[] = [];
  const warnings: RebuildWarning[] = [];
  let operationCount = 0;
  try {
    assertProjectJsonShape(document);
  } catch (error) {
    return {
      documentId: document.id,
      shellAvailable,
      success: false,
      bodies: [],
      meshes: [],
      errors: [
        {
          id: "document:limits",
          source: "feature",
          message: error instanceof Error ? error.message : String(error),
        },
      ],
      warnings: [],
      durationMs: performance.now() - started,
    };
  }
  const validation = validateDocument(document);
  if (!validation.length) validation.push(...validateParameterBindings(document, true));
  for (const issue of validation) {
    errors.push({
      id: `validation:${issue.sourceId ?? issue.message}`,
      source: issue.source === "document" ? "feature" : issue.source,
      sourceId: issue.sourceId,
      message: issue.message,
    });
  }
  if (validation.length)
    return {
      documentId: document.id,
      shellAvailable,
      success: false,
      bodies: [],
      meshes: [],
      errors,
      warnings,
      durationMs: performance.now() - started,
    };
  document = refreshBoundNames(document);
  const graphPlan = planFeatureGraph(document);
  for (const issue of graphPlan.errors) {
    errors.push({
      id: issue.id,
      source: issue.source,
      sourceId: issue.sourceId,
      message: issue.message,
    });
  }
  for (const issue of graphPlan.warnings) {
    warnings.push({
      id: issue.id,
      source: issue.source,
      sourceId: issue.sourceId,
      message: issue.message,
    });
  }

  const parameterStarted = performance.now();
  const evaluated = evaluateParameters(document.parameters);
  const parameterEvaluationMs = performance.now() - parameterStarted;
  for (const error of evaluated.errors) {
    errors.push({
      id: `parameter:${error.parameterName}`,
      source: "parameter",
      sourceId: error.parameterName,
      message: error.message,
    });
  }

  if (seedDocumentId !== document.id) {
    sketchSeeds.clear();
    seedDocumentId = document.id;
  }
  for (const id of sketchSeeds.keys())
    if (!document.sketches[id]) sketchSeeds.delete(id);
  let sketchSolveMs = 0, profileDetectionMs = 0;

  const solvedSketches = new Map<string, ReturnType<typeof solveSketch>>();
  const profilesBySketch = new Map<string, ReturnType<typeof detectProfiles>>();
  for (const item of documentTimeline(document)) {
    if (item.kind !== "sketch") continue;
    let sketch = item.sketch;
    try {
      sketch = materializeSketchProjections(document, sketch, solvedSketches, profilesBySketch, evaluated.values);
      if (sketch !== item.sketch) document = { ...document, sketches: { ...document.sketches, [sketch.id]: sketch } };
    } catch (error) {
      errors.push({ id: `sketch:${sketch.id}:projection`, source: "sketch", sourceId: sketch.id, message: error instanceof Error ? error.message : String(error) });
      continue;
    }
    const signature = JSON.stringify([
      sketch.solveRevision ?? 0,
      sketch.entities,
    ]);
    const previous = sketchSeeds.get(sketch.id);
    const solveStarted = performance.now();
    const solved = solveSketch(sketch, evaluated.values, {
      seed: previous?.signature === signature ? previous.solved : undefined,
    });
    sketchSolveMs += performance.now() - solveStarted;
    if (!solved.errors.length)
      sketchSeeds.set(sketch.id, { signature, solved });
    solvedSketches.set(sketch.id, solved);
    for (const [index, error] of solved.errors.entries()) {
      errors.push({
        id: `sketch:${sketch.id}:${error.entityId ?? error.constraintId ?? sketch.id}:${index}`,
        source: "sketch",
        sourceId: sketch.id,
        details: { entityId: error.entityId, constraintId: error.constraintId },
        message: error.message,
      });
    }
    if (solved.errors.length) continue;
    if (sketch.solveMode !== "validate" && solved.degreesOfFreedom > 0)
      warnings.push({
        id: `sketch:${sketch.id}:dof`,
        source: "sketch",
        sourceId: sketch.id,
        message: `Underconstrained sketch: ${solved.degreesOfFreedom} degrees of freedom remain.`,
      });
    const profileStarted = performance.now();
    const detected = detectProfiles(solved);
    profileDetectionMs += performance.now() - profileStarted;
    profilesBySketch.set(sketch.id, detected);
    for (const message of detected.errors) {
      warnings.push({
        id: `profile:${sketch.id}:${message}`,
        source: "sketch",
        sourceId: sketch.id,
        message,
      });
    }
  }
  const nativeReferences = NativeKernel.isInitialized() && typeof kernel.validatePlanarFace === "function";
  const splitAvailable = nativeReferences && (kernel as KernelAdapter).splitAvailable === true;
  const loftAvailable = nativeReferences && String(NativeKernel.source) === "plainsolid";
  const sweepChainAvailable = nativeReferences && "sweepChainAvailable" in kernel && kernel.sweepChainAvailable === true;
  const hollowSweepAvailable = nativeReferences && "hollowSweepAvailable" in kernel && kernel.hollowSweepAvailable === true;
  const planes = resolveDocumentPlanes(
    document,
    evaluated.values,
    solvedSketches,
    nativeReferences,
  );
  for (const [id, message] of planes.errors) {
    if (nativeReferences && isConstructionPlane(document.sketches[id].plane)) continue;
    errors.push({
      id: `sketch:${id}:plane`,
      source: "sketch",
      sourceId: id,
      message,
    });
  }

  const bodies: CadBody[] = [];
  const meshes = [];
  const shapesToDispose = new Set<KernelShape>();
  const runtimeBodies = new Map<string, RuntimeBody>();
  let disposalFailures = 0, shapeDisposalAttempts = 0;
  const dispose = (shape: KernelShape) => {
    if (!shapesToDispose.delete(shape)) return;
    shapeDisposalAttempts += 1;
    try { kernel.disposeShape?.(shape); }
    catch { disposalFailures += 1; }
  };
  const releaseInactiveShapes = () => {
    if (liveHandleLimit === undefined) return;
    const active = new Set([...runtimeBodies.values()].map(body => body.shape));
    for (const shape of shapesToDispose) if (!active.has(shape)) dispose(shape);
  };
  const bodyVersions = new Map<string, number>();
  const canReuseNative = nativeReferences && typeof kernel.cloneShape === "function" && options.reuseNativeFeatures !== false && !options.captureTargetScopeFeatureId;
  let beforePresetHole: NonNullable<RebuildResult["nativeDrawingGeometry"]>["beforePresetHole"];
  let capturedTargetBodyIds: string[] | undefined;
  const captureTargets: ScopeCapture = (tools, targets) => {
    const hasCommon = kernel.hasCommonVolume?.bind(kernel);
    if (!hasCommon) throw new Error("Scope capture requires a native kernel.");
    capturedTargetBodyIds = targets
      .filter(target => tools.some(tool => hasCommon(target.shape, tool)))
      .map(target => target.bodyId);
  };
  const featureStarted = performance.now();
  const failedBodies = new Set<string>();
  edgeProofCache.begin(document.id, kernel);
  const nativePlanes = nativeReferences
    ? nativeSketchPlaneValidator(document, planes, kernel, runtimeBodies, failedBodies, errors, edgeProofCache)
    : undefined;
  const nativeProjections = nativeProjectionValidator(document, kernel, runtimeBodies, failedBodies, errors, nativeReferences, edgeProofCache);

  // Any sketch/parameter/validation error blocks feature execution, including unsupported planes.
  if (errors.length === 0) {
    for (const feature of graphPlan.orderedFeatures) {
      nativePlanes?.beforeFeature(feature.id);
      nativeProjections.beforeFeature(feature.id);
      if (feature.suppressed) continue;
      const affectedIds = [...targetBodyIds(feature), ...(createsBody(feature) ? [stableBodyIdForFeature(feature.id)] : [])];
      const capture = options.captureTargetScopeFeatureId === feature.id ? captureTargets : undefined;
      const errorsBefore: number = errors.length;
      let cacheKey: string | undefined;
      let reused = false;
      let beforeBodies: Map<string, RuntimeBody> | undefined;
      try {
        if (liveHandleLimit !== undefined) {
          // Reserve room for all simultaneous tools and results before an
          // atomic operation starts. Keep additional room for transient proofs.
          const tools = feature.type === "hole" ? feature.centerPointIds.length :
            feature.type === "pattern" ? MAX_FEATURE_PATTERN_COUNT : feature.type === "split" ? 2 : 1;
          const reserve = tools + Math.max(1, affectedIds.length) + 8;
          nativeFeatureCache.trimShapes(liveHandleLimit - shapesToDispose.size - reserve);
        }
        if (options.captureDrawingBodyId && affectedIds.includes(options.captureDrawingBodyId)) {
          beforePresetHole = undefined;
          if (feature.type === "hole" && feature.preset && affectedIds.length === 1) {
            const target = runtimeBodies.get(options.captureDrawingBodyId);
            if (target && kernel.nativeDrawingGeometry) {
              try {
                const prior = kernel.nativeDrawingGeometry(target.shape);
                if (!prior.warnings.length) beforePresetHole = { featureId: feature.id, bores: prior.bores };
              } catch {
                // The drawing still works without an optional preset callout.
              }
            }
          }
        }
        if (affectedIds.some(id => failedBodies.has(id)) || (feature.type === "combine" && failedBodies.has(feature.toolBodyId))) {
          errors.push({
            id: `feature:${feature.id}:upstream`,
            source: "feature",
            sourceId: feature.id,
            message:
              "An upstream operation on this body failed. Repair or suppress it before rebuilding downstream features.",
          });
          continue;
        }
        if ("sketchId" in feature) {
          if (nativeProjections.invalidSketchIds.has(feature.sketchId)) {
            errors.push({ id: `feature:${feature.id}:invalid-projection`, source: "feature", sourceId: feature.id, message: "Sketch has an invalid linked projection. Repair its cap boundary reference or remove the projection before rebuilding this feature." });
            continue;
          }
          if (nativePlanes?.invalidSketchIds.has(feature.sketchId)) {
            errors.push({ id: `feature:${feature.id}:invalid-plane`, source: "feature", sourceId: feature.id, message: "Sketch plane failed native validation. Repair the plane reference before rebuilding this feature." });
            continue;
          }
          const plane = document.sketches[feature.sketchId]?.plane;
          const owner =
            plane?.type === "face"
              ? plane
              : plane?.type === "offset" && typeof plane.base !== "string"
                ? plane.base
                : undefined;
          const ownerBodyId = owner && faceReferenceBodyId(document, owner);
          if (
            owner &&
            (!ownerBodyId || !runtimeBodies.has(ownerBodyId) || failedBodies.has(ownerBodyId))
          ) {
            errors.push({
              id: `feature:${feature.id}:plane-owner`,
              source: "sketch",
              sourceId: feature.sketchId,
              message:
                "Sketch plane owner failed to build. Repair the upstream feature before rebuilding this sketch.",
            });
            continue;
          }
        }
        if (createsBody(feature) && runtimeBodies.size >= MODEL_RESOURCE_LIMITS.maxBodies) {
          errors.push({
            id: `feature:${feature.id}:body-limit`,
            source: "kernel",
            sourceId: feature.id,
            message:
              "Model exceeds the body resource limit. Suppress bodies before rebuilding.",
          });
          continue;
        }
        // A joint or Follow source position can change effective placement
        // without editing an authored component pose or an upstream body.
        if (feature.type === "combine") combineScope(document, feature.targetBodyId, feature.toolBodyId);
        if (canReuseNative) {
          const pocketRefs = feature.type === "fillet" || feature.type === "chamfer" ? feature.targetEdgeRefs.filter(ref => isPocketEdgeRole(ref.role)) : [];
          if (pocketRefs.every(ref => nativePlanes?.pocketEdges.find(ref)))
            cacheKey = nativeFeatureSignature(feature, document, solvedSketches, profilesBySketch, planes.transforms, evaluated.values, bodyVersions);
          if (cacheKey) {
            let cached: ReturnType<typeof nativeFeatureCache.read>;
            try { cached = nativeFeatureCache.read(cacheKey); }
            catch (error) { warnings.push({ id: `feature:${feature.id}:cache`, source: "kernel", sourceId: feature.id, message: `Native feature reuse was skipped: ${error instanceof Error ? error.message : String(error)}` }); }
            if (cached) {
              const prospective = new Map(runtimeBodies);
              for (const id of cached.removedIds) prospective.delete(id);
              for (const [id, body] of cached.bodies) {
                shapesToDispose.add(body.shape);
                prospective.set(id, { ...body, name: document.features.find(item => item.id === body.featureId)?.name ?? body.name });
              }
              assertRuntimeTriangleCount([...prospective.values()].reduce((sum, body) => sum + (body.mesh?.indices.length ?? 0) / 3, 0));
              runtimeBodies.clear();
              for (const [id, body] of prospective) runtimeBodies.set(id, body);
              for (const id of cached.removedIds) bodyVersions.delete(id);
              for (const [id] of cached.bodies) bodyVersions.set(id, cached.version);
              reused = true;
              continue;
            }
          }
          beforeBodies = new Map(runtimeBodies);
        }
        operationCount += 1;
        options.onNativeProgress?.("native_feature");
        if (feature.type === "split") {
          const id = feature.targetBodyId, target = runtimeBodies.get(id);
          if (!splitAvailable) throw new Error("Split Body requires the current PlainSolid kernel.");
          if (!target) throw new Error("Split target is unavailable at this step. Restore its upstream body.");
          const plane = feature.plane.type === "origin"
            ? splitOriginPlane(feature.plane, evaluated.values)
            : !nativePlanes?.invalidSketchIds.has(feature.plane.sketchId) && planes.transforms.get(feature.plane.sketchId);
          if (!plane) throw new Error("The split plane sketch could not be resolved. Repair the upstream sketch plane.");
          const halves = buildSplitBody(kernel, target, plane, shapesToDispose);
          const retained = feature.keep === "positive" ? halves.positive : halves.negative;
          const prepared = [{ ...target, bodyId: id, ...retained, mesh: withStableBodyId(retained.mesh, id) }];
          if (feature.keep === "both") {
            const bodyId = stableBodyIdForFeature(feature.id);
            prepared.push({ bodyId, featureId: feature.id, name: feature.name, planeKey: "", ...halves.positive,
              mesh: withStableBodyId(halves.positive.mesh, bodyId) });
          }
          publishPreparedBodies(runtimeBodies, prepared, []);
          continue;
        }
        if (feature.type === "combine") {
          const id = feature.targetBodyId, target = runtimeBodies.get(id), tool = runtimeBodies.get(feature.toolBodyId);
          if (!target || !tool) throw new Error("Combine target or tool is unavailable at this step. Restore both upstream bodies or move Combine after them.");
          const { shape, mesh } = buildCombine(document, feature, kernel, target, tool, shapesToDispose);
          publishPreparedBodies(runtimeBodies, [{ ...target, bodyId: id, shape, mesh: withStableBodyId(mesh, id) }], absorbedBodyIds(feature));
          continue;
        }
        if (feature.type === "linkedPart") {
          const sourceId = stableBodyIdForFeature(feature.sourceFeatureId);
          const source = runtimeBodies.get(sourceId), proof = source?.mesh?.geometryAssertions;
          if (!kernel.cloneShape || !source || failedBodies.has(sourceId) || !isNativeGeometrySource(source.mesh?.geometrySource) ||
              !proof?.valid || proof.solidCount !== 1 || !Number.isFinite(proof.volume) || proof.volume <= 0)
            throw new Error("Linked part requires an available single native source solid. Restore the source or suppress the link.");
          const shape = kernel.cloneShape(source.shape);
          shapesToDispose.add(shape);
          const bodyId = stableBodyIdForFeature(feature.id);
          const mesh = withStableBodyId(kernel.tessellate(shape, TESSELLATION_LOD.default), bodyId);
          const copy = mesh.geometryAssertions;
          if (!isNativeGeometrySource(mesh.geometrySource) || !copy?.valid || copy.solidCount !== 1 ||
              !Number.isFinite(copy.volume) || Math.abs(copy.volume - proof.volume) > Math.max(1e-9, proof.volume * 1e-10))
            throw new Error("Linked native copy does not match the source solid's volume and count. Rebuild the source.");
          setRuntimeBody(runtimeBodies, bodyId, { shape, mesh, featureId: feature.id, name: feature.name, planeKey: "" });
          continue;
        }
        if (feature.type === "stepImport") {
          try {
            if (!kernel.importStep) throw new Error("STEP import requires the native STEP reader.");
            const shape = kernel.importStep(feature.stepSource);
            shapesToDispose.add(shape);
            const bodyId = stableBodyIdForFeature(feature.id);
            const mesh = withStableBodyId(kernel.tessellate(shape, TESSELLATION_LOD.default), bodyId);
            setRuntimeBody(runtimeBodies, bodyId, { shape, mesh, featureId: feature.id, name: feature.name, planeKey: "" });
          } catch (error) {
            errors.push({ id: `feature:${feature.id}:step-import`, source: "feature", sourceId: feature.id,
              message: error instanceof Error ? error.message : "The geometry kernel rejected the STEP geometry. Re-export the source solid." });
          }
          continue;
        }
        if (feature.type === "sweep" || feature.type === "loft") {
          try {
            const sourceId = feature.sketchId, secondId = feature.type === "sweep" ? feature.pathSketchId : feature.endSketchId;
            const requireProfileSketch = (id: string, allowPathNormal = false) => {
              const sketch = document.sketches[id], solved = solvedSketches.get(id), plane = planes.transforms.get(id);
              if (!sketch || !solved || solved.errors.length || !plane || sketch.projections?.length ||
                  !(sketch.plane.type === "origin" || (sketch.plane.type === "offset" && typeof sketch.plane.base === "string") ||
                    (allowPathNormal && sketch.plane.type === "pathNormal")))
                throw new Error(allowPathNormal
                  ? "Choose a solved origin, origin-offset or path-normal section without linked projections."
                  : "Choose solved origin or origin-offset sketches without linked projections.");
              return { solved, plane };
            };
            const profile = (id: string, profileId: string) => {
              const selected = profilesBySketch.get(id)?.profiles.find(item => item.id === profileId || item.alternateIds?.includes(profileId));
              if (!selected) throw new Error("A source profile was lost. Restore its closed sketch or choose another profile.");
              return selected;
            };
            if (feature.type === "loft" && !loftAvailable) throw new Error("Loft requires the PlainSolid geometry worker.");
            if (!nativeReferences) throw new Error("Sweep requires a native geometry worker.");
            const start = requireProfileSketch(sourceId, feature.type === "sweep"), second = requireProfileSketch(secondId);
            const section = profile(sourceId, feature.profileId);
            let thickness: number | undefined;
            if (feature.type === "sweep" && feature.wallThickness !== undefined) {
              const evaluatedWall = evaluateExpressionRef(feature.wallThickness, { parameters: evaluated.values });
              if (evaluatedWall.error || evaluatedWall.quantity?.dimension !== "length")
                throw new Error(evaluatedWall.error ?? "Sweep wall thickness requires a positive length.");
              thickness = evaluatedWall.quantity.value;
            }
            const { shape, volume } = feature.type === "sweep"
              ? sweepCircle(kernel, section, start.plane, second.solved, second.plane, feature.pathEntityIds, thickness)
              : feature.intermediateSections?.length || circularSection(section)
                ? loftCircularSections(kernel, loftSections(feature).map(item => ({
                    profile: profile(item.sketchId, item.profileId),
                    plane: requireProfileSketch(item.sketchId).plane,
                  })))
                : loftRectangles(kernel, section, start.plane, profile(secondId, feature.endProfileId), second.plane);
            shapesToDispose.add(shape);
            const bodyId = stableBodyIdForFeature(feature.id);
            const mesh = withStableBodyId(kernel.tessellate(shape, TESSELLATION_LOD.default), bodyId);
            const proof = mesh.geometryAssertions;
            if (!isNativeGeometrySource(mesh.geometrySource) || !proof?.valid || proof.solidCount !== 1 || !(proof.volume > 0) ||
                Math.abs(proof.volume - volume) > Math.max(1e-7, volume * 1e-8))
              throw new Error("Native result does not match the expected solid volume. Check the profile and path geometry.");
            setRuntimeBody(runtimeBodies, bodyId, { shape, mesh: { ...mesh, kernelOperation: feature.type }, featureId: feature.id, name: feature.name, planeKey: "" });
          } catch (error) {
            errors.push({ id: `feature:${feature.id}:${feature.type}`, source: "feature", sourceId: feature.id,
              message: kernelErrorMessage(feature.type, error) });
          }
          continue;
        }
        if (feature.type === "fit") {
          try {
            const source = runtimeBodies.get(feature.sourceBodyId);
            if (!source || failedBodies.has(feature.sourceBodyId)) throw new Error("Fitted part source was lost, suppressed or failed. Select a surviving upstream body.");
            const fitted = createFittedPartShape(feature, source.shape, kernel, evaluated.values, shapesToDispose);
            const shape = fitted.shape, bodyId = stableBodyIdForFeature(feature.id), mesh = withStableBodyId(fitted.mesh, bodyId);
            setRuntimeBody(runtimeBodies, bodyId, { shape, mesh, featureId: feature.id, name: feature.name, planeKey: "" });
          } catch (error) { errors.push({ id: `feature:${feature.id}:fit`, source: "feature", sourceId: feature.id, message: error instanceof Error ? error.message : String(error) }); }
          continue;
        }
        if (feature.type === "shell") {
          const id = stableBodyIdForFeature(feature.sourceFeatureId), target = runtimeBodies.get(id);
          try {
            if (!target)
              throw new Error("Shell source was not found upstream. Place Shell after its source extrusion and before any join that absorbs it.");
            if (target.featureId !== feature.sourceFeatureId || target.mesh?.kernelOperation !== "extrusion")
              throw new Error("Shell opening requires its unmodified upstream extrusion. Move intervening edits after Shell or suppress them.");
            const wall = evaluateExpressionRef(feature.wallThickness, { parameters: evaluated.values });
            if (wall.error || wall.quantity?.dimension !== "length" ||
                !Number.isFinite(wall.quantity.value) || wall.quantity.value <= 0)
              throw new Error(wall.error ?? "Shell wall thickness requires a positive length.");
            const shape = kernel.shell(target.shape, feature.opening, wall.quantity.value);
            shapesToDispose.add(shape);
            const mesh = withStableBodyId(kernel.tessellate(shape, TESSELLATION_LOD.default), id);
            setRuntimeBody(runtimeBodies, id, { ...target, shape, mesh });
          } catch (error) {
            errors.push({ id: `feature:${feature.id}:shell`, source: "feature", sourceId: feature.id, message: kernelErrorMessage("Shell", error) });
          }
          continue;
        }
        if (feature.type === "thread") {
          const target = runtimeBodies.get(feature.targetBodyId);
          try {
            options.onNativeProgress?.("thread");
            if (!target || !kernel.thread) throw new Error("Select a surviving upstream body and wait for the native thread kernel.");
            const dimensions = resolveThreadDimensions(feature, evaluated.values);
            const shape = kernel.thread(target.shape, feature, dimensions);
            shapesToDispose.add(shape);
            const mesh = withStableBodyId(kernel.tessellate(shape, TESSELLATION_LOD.default), feature.targetBodyId);
            setRuntimeBody(runtimeBodies, feature.targetBodyId, { ...target, shape, mesh });
          } catch (error) {
            errors.push({ id: `feature:${feature.id}:thread`, source: "feature", sourceId: feature.id, message: kernelErrorMessage("Thread", error) });
          }
          continue;
        }
        if (feature.type === "leadScrew" || feature.type === "leadNut") {
          try {
            const nut = feature.type === "leadNut" ? feature : undefined;
            const screw = feature.type === "leadScrew" ? feature : document.features.find(item => item.id === feature.screwFeatureId);
            if (screw?.type !== "leadScrew" || screw.suppressed || !kernel.leadPart || !kernel.assertLeadPair)
              throw new Error("Restore the upstream lead screw and wait for the native helical kernel.");
            const source = nut ? runtimeBodies.get(stableBodyIdForFeature(screw.id)) : undefined;
            if (nut && (!source || failedBodies.has(stableBodyIdForFeature(screw.id))))
              throw new Error("Matching nut requires a successful upstream lead screw.");
            const dimensions = leadScrewDimensions(screw, nut, evaluated.values);
            const shape = kernel.leadPart(dimensions, Boolean(nut), options.onNativeProgress);
            shapesToDispose.add(shape);
            if (nut && source) kernel.assertLeadPair(source.shape, shape, dimensions, options.onNativeProgress);
            const bodyId = stableBodyIdForFeature(feature.id);
            options.onNativeProgress?.("lead_tessellation");
            const mesh = withStableBodyId(kernel.tessellate(shape, TESSELLATION_LOD.default), bodyId);
            setRuntimeBody(runtimeBodies, bodyId, { shape, mesh, featureId: feature.id, name: feature.name, planeKey: "" });
          } catch (error) {
            errors.push({ id: `feature:${feature.id}:lead`, source: "feature", sourceId: feature.id, message: kernelErrorMessage(feature.name, error) });
          }
          continue;
        }
        if (feature.type === "pattern") {
          rebuildPatternFeature(feature, document, profilesBySketch, solvedSketches, planes.transforms, evaluated.values, runtimeBodies, shapesToDispose, errors);
          continue;
        }
        if (feature.type === "revolve") {
          rebuildRevolveFeature(
            feature,
            document,
            profilesBySketch,
            solvedSketches,
            planes.transforms,
            evaluated.values,
            runtimeBodies,
            shapesToDispose,
            errors,
            capture,
          );
          continue;
        }
        if (feature.type === "hole") {
          rebuildHoleFeature(
            feature,
            document,
            solvedSketches,
            planes.transforms,
            evaluated.values,
            runtimeBodies,
            shapesToDispose,
            errors,
            capture,
          );
          continue;
        }
        if (feature.type === "fillet" || feature.type === "chamfer") {
          rebuildEdgeTreatmentFeature(
            feature,
            document,
            evaluated.values,
            runtimeBodies,
            shapesToDispose,
            errors,
            nativePlanes?.pocketEdges,
          );
          continue;
        }
        if (feature.direction !== "positive" && feature.termination?.type === "toFace") {
          errors.push({
            id: `feature:${feature.id}:direction`,
            source: "feature",
            sourceId: feature.id,
            message: "To-face termination currently requires positive extrusion. Use distance/through-all or change direction to positive.",
          });
          continue;
        }
        const profileResult = profilesBySketch.get(feature.sketchId);
        const profile = profileResult?.profiles.find(
          (item) =>
            item.id === feature.profileId ||
            item.alternateIds?.includes(feature.profileId),
        );
        if (!profile) {
          errors.push({
            id: `feature:${feature.id}:profile`,
            source: "feature",
            sourceId: feature.id,
            message: `Extrude failed: profile "${feature.profileId}" was not found in sketch "${feature.sketchId}".`,
          });
          continue;
        }
        const sketch = document.sketches[feature.sketchId];
        if (!sketch) {
          errors.push({
            id: `feature:${feature.id}:sketch`,
            source: "feature",
            sourceId: feature.id,
            message: "Extrude references a missing sketch.",
          });
          continue;
        }
        const errorCountBeforeTargets = errors.length;
        const targetBodies = resolveTargetBodies(
          feature,
          runtimeBodies,
          errors,
        );
        if (errors.length > errorCountBeforeTargets) continue;
        const targetMeshes = targetBodies
          .map(body => body.mesh)
          .filter((mesh): mesh is RenderMesh => Boolean(mesh));
        const sweepMeshes = capture && feature.termination?.type === "throughAll"
          ? targetMeshes.filter(mesh => throughAllDistance(mesh.bounds, planes.transforms.get(sketch.id)!, feature.direction) !== undefined)
          : targetMeshes;
        if (capture && feature.termination?.type === "throughAll" && !sweepMeshes.length) {
          capturedTargetBodyIds = [];
          continue;
        }
        const distance = feature.termination?.type === "toFace"
          ? undefined
          : resolveExtrudeDistance(feature, evaluated.values, sweepMeshes, planes.transforms.get(sketch.id)!);
        if (distance && (distance.error || distance.value <= 0)) {
          errors.push({
            id: `feature:${feature.id}:distance`,
            source: "feature",
            sourceId: feature.id,
            message:
              distance.error ?? "Extrude distance must be greater than zero.",
          });
          continue;
        }
        try {
          let shape: KernelShape;
          if (feature.termination?.type === "toFace") {
            const ref = feature.termination.faceRef;
            const face = planes.faces.find(
              (f) =>
                f.featureId === ref.featureId &&
                f.id === (ref.stableHint ?? ref.transientId),
            );
            const owner = runtimeBodies.get(
              stableBodyIdForFeature(ref.featureId),
            );
            if (
              ref.kind !== "face" ||
              ref.repairRequired ||
              !face ||
              face.role === "pocketFloor" ||
              !owner ||
              failedBodies.has(stableBodyIdForFeature(ref.featureId))
            )
              throw new Error(
                "Extrude to face reference was lost, failed, or is not upstream. Reselect a supported feature-owned planar face.",
              );
            shape = kernel.extrudeToFace(
              profile,
              planes.transforms.get(sketch.id)!,
              owner.shape,
              face.transform,
            );
          } else {
            if (!distance)
              throw new Error("Extrude distance could not be resolved.");
            shape = kernel.extrudeProfile(
              profile,
              distance.value,
              extrusionSweep(planes.transforms.get(sketch.id)!, distance.value, feature.direction),
            );
          }
          shapesToDispose.add(shape);
          const bodyId = stableBodyIdForFeature(feature.id);
          if (capture) {
            capture([shape], targetBodies);
            continue;
          }
          const outputs = applyExtrudeOperation(
            kernel, feature, shape, targetBodies, bodyId, shapesToDispose,
          );
          publishOperationOutputs(
            kernel, runtimeBodies, outputs,
            feature.operation === "newBody" ? sketchPlaneKey(sketch) : undefined,
            absorbedBodyIds(feature),
          );
        } catch (error) {
          errors.push({
            id: `kernel:${feature.id}`,
            source: "kernel",
            sourceId: feature.id,
            message: kernelErrorMessage(feature.type, error),
          });
        }
      } finally {
        // Pocket-floor proof can inspect the original and new shapes. Run it
        // before disposing replaced bodies or admitting cached copies.
        if (errors.length > errorsBefore) {
          for (const id of affectedIds) if (id) failedBodies.add(id);
        } else if (!capture) nativePlanes?.afterFeature(feature.id, feature.type === "combine" ? [...affectedIds, ...absorbedBodyIds(feature)] : affectedIds);
        releaseInactiveShapes();
        // Publish cache deltas only after the feature's atomic native publication.
        if (!reused && beforeBodies && errors.length === errorsBefore) {
          const changed = [...runtimeBodies].filter(([id, body]) => beforeBodies!.get(id) !== body);
          const removed = [...beforeBodies.keys()].filter(id => !runtimeBodies.has(id));
          for (const id of removed) bodyVersions.delete(id);
          for (const [id] of changed) bodyVersions.delete(id);
          if (cacheKey && changed.length) {
            try {
              const version = nativeFeatureCache.stage(cacheKey, changed, removed);
              if (version !== undefined) for (const [id] of changed) bodyVersions.set(id, version);
            } catch (error) {
              warnings.push({ id: `feature:${feature.id}:cache`, source: "kernel", sourceId: feature.id, message: `Native feature reuse was skipped: ${error instanceof Error ? error.message : String(error)}` });
            }
          }
        }
      }
    }
    nativePlanes?.finish();
    nativeProjections.finish();
  }
  let collisions: [string, string][] = [];
  let assemblyCollisionStatus: "complete" | "incomplete" = document.assemblyJoints?.length ? "incomplete" : "complete";
  if (!errors.length && document.assemblyJoints?.length) {
    try {
      if (!nativeReferences) throw new Error("Assembly joints require native solid geometry.");
      document = resolveAssemblyPlacements(document, currentNativeFaces(planes.faces.filter(face => face.id.startsWith(`extrude:${face.featureId}:`) && face.role !== "pocketFloor"), kernel, runtimeBodies, failedBodies), joint => {
        const { screw, nut } = matchingLeadJointFeatures(document, joint);
        const shaft = runtimeBodies.get(stableBodyIdForFeature(screw.id));
        const follower = runtimeBodies.get(stableBodyIdForFeature(nut.id));
        if (!shaft || !follower || !kernel.assertLeadPair)
          throw new Error(`${joint.name}: both original native lead parts must survive the feature timeline.`);
        const dimensions = leadScrewDimensions(screw, nut, evaluated.values);
        kernel.assertLeadPair(shaft.shape, follower.shape, dimensions, options.onNativeProgress);
        return dimensions;
      });
    } catch (error) { errors.push({ id: "assembly:joints", source: "kernel", message: error instanceof Error ? error.message : String(error) }); }
  }
  if (!errors.length) {
    try { document = followFittedPlacements(document); }
    catch (error) { errors.push({ id: "fit:placement", source: "kernel", message: error instanceof Error ? error.message : String(error) }); }
  }
  if (nativeReferences && !errors.length) {
    const imports = document.features.filter(feature => feature.type === "stepImport");
    const importIds = new Set(imports.map(feature => feature.id));
    // Stored references belong to the upstream timeline stage. Publish only
    // fresh native candidates on currently unmodified imported solids.
    planes.faces = planes.faces.filter(face => !importIds.has(face.featureId));
    for (const feature of imports) {
      if (feature.suppressed) continue;
      const body = runtimeBodies.get(stableBodyIdForFeature(feature.id));
      if (body?.mesh?.kernelOperation !== "stepImport" || !body.mesh.geometryAssertions?.valid) continue;
      planes.faces.push(...currentImportedPlanes(feature, body.shape, body.mesh, kernel));
    }
  }
  const placedPlanes = placeDocumentPlanes(document, planes);
  if (!errors.length && options.includeDisplayEdges) attachDisplayEdges(kernel, runtimeBodies.values(), warnings);
  if (!errors.length) {
    try { applyComponentPlacements(document, kernel, runtimeBodies, shapesToDispose); }
    catch (error) {
      errors.push({ id: "component:placement", source: "kernel", message: `Component placement failed: ${error instanceof Error ? error.message : String(error)}` });
      for (const id of runtimeBodies.keys()) failedBodies.add(id);
    }
    releaseInactiveShapes();
  }
  if (!errors.length && document.assemblyJoints?.length) {
    try {
      const report = assemblyCollisions(document, kernel, runtimeBodies);
      collisions = report.pairs;
      assemblyCollisionStatus = report.complete ? "complete" : "incomplete";
      if (!report.complete) warnings.push({ id: "assembly:collision-limit", source: "kernel", message: report.incompletePair
        ? `Collision analysis incomplete: no native intersection result for ${report.incompletePair.join(" and ")}. Review confirmed pairs and inspect unchecked geometry.`
        : "Collision analysis incomplete: exceeded 256 overlapping body-pair probes. Simplify the assembly; clearance is not verified." });
      const affected = new Set(collisions.flat());
      for (const [id, body] of runtimeBodies) if (affected.has(id) && body.mesh) body.mesh = { ...body.mesh, color: "#e96848", assemblyCollision: true };
      for (const [a, b] of collisions) warnings.push({ id: `assembly:collision:${a}:${b}`, source: "kernel", sourceId: a, message: `Native collision between ${a} and ${b}. Move the joint or adjust its clearance.` });
    } catch (error) { assemblyCollisionStatus = "incomplete"; warnings.push({ id: "assembly:collision", source: "kernel", message: `Collision analysis incomplete: ${error instanceof Error ? error.message : String(error)} Clearance is not verified.` }); }
  }
  if (options.exportUnion && options.exportBodyIds && !errors.length) {
    const ids = options.exportBodyIds;
    if (!ids.length || ids.length > MODEL_RESOURCE_LIMITS.maxBodies || new Set(ids).size !== ids.length || ids.some((id) => !runtimeBodies.has(id))) {
      errors.push({ id: "export:selection", source: "export", message: "STL body selection is empty, duplicated, or no longer available. Select export bodies again." });
    } else {
      const selected = new Set(ids);
      for (const id of runtimeBodies.keys()) if (!selected.has(id)) runtimeBodies.delete(id);
    }
  }
  if (options.exportUnion && !errors.length && runtimeBodies.size > 1) {
    try {
      const current = [...runtimeBodies.values()];
      let merged = current[0].shape;
      for (const body of current.slice(1)) {
        const previous = merged;
        merged = kernel.unionForExport(previous, body.shape);
        shapesToDispose.add(merged);
        if (liveHandleLimit !== undefined && previous !== current[0].shape && previous !== merged) dispose(previous);
      }
      const mesh = withStableBodyId(
        kernel.tessellate(merged, TESSELLATION_LOD.default),
        "body:export-union",
      );
      const replacement = new Map<string, RuntimeBody>();
      setRuntimeBody(replacement, mesh.bodyId, {
        shape: merged,
        mesh,
        name: document.name,
        featureId: current[0].featureId,
        planeKey: current[0].planeKey,
      });
      runtimeBodies.clear();
      for (const [id, body] of replacement) runtimeBodies.set(id, body);
    } catch (error) {
      errors.push({
        id: "export:union",
        source: "export",
        message: `Native export union failed: ${error instanceof Error ? error.message : String(error)}. Use separate STL files instead.`,
      });
    }
  }
  const featureRebuildMs = performance.now() - featureStarted;

  for (const body of runtimeBodies.values()) {
    if (!body.mesh) continue;
    const mesh = sanitizeTriangleMesh(body.mesh);
    if (mesh !== body.mesh) {
      warnings.push({
        id: `mesh:${body.mesh.bodyId}:indices`,
        source: "kernel",
        sourceId: body.mesh.bodyId,
        message: "Mesh index buffer length is not divisible by 3.",
      });
    }
    meshes.push(mesh);
    bodies.push({
      id: mesh.bodyId,
      name: body.name,
      featureId: body.featureId,
      triangleCount: Math.floor(mesh.indices.length / 3),
      bounds: mesh.bounds,
    });
  }

  if (
    meshes.reduce((total, mesh) => total + mesh.indices.length / 3, 0) >
    MODEL_RESOURCE_LIMITS.maxTriangles
  )
    errors.push({
      id: "model:triangles",
      source: "kernel",
      message:
        "Model exceeds the total triangle resource limit. Simplify or suppress bodies.",
    });
  const availableFaces = nativeReferences ? currentNativeFaces(placedPlanes.faces, kernel, runtimeBodies, failedBodies, placedPlanes.pocketFloorProfiles, nativePlanes?.retainedFloors) : undefined;
  const availablePocketEdges = availableFaces && placedPlanes.pocketFloorProfiles && !errors.length
    ? currentNativePocketEdges(document, availableFaces, placedPlanes.pocketFloorProfiles) : undefined;
  const availablePocketTreatmentEdges = !errors.length
    ? nativePlanes?.pocketEdges.placed(document).filter(edge => runtimeBodies.has(edge.bodyId)) : undefined;
  const availableHoleRims = nativeReferences && !errors.length ? currentNativeHoleRims(document, kernel, runtimeBodies, failedBodies, solvedSketches, placedPlanes.transforms, evaluated.values) : undefined;
  const edgeProofStarted = performance.now();
  const constructionPlaneProofs = nativePlanes?.constructionProofs;
  const availableEdges = nativeReferences ? currentNativeEdges(document, kernel, runtimeBodies, failedBodies, warnings, edgeProofCache) : undefined;
  const nativeEdgeProofMs = performance.now() - edgeProofStarted;
  let nativeStepExport: NativeStepExport | undefined;
  let nativeDrawingGeometry: RebuildResult["nativeDrawingGeometry"];
  if (options.captureDrawingBodyId && !errors.length) {
    try {
      const body = runtimeBodies.get(options.captureDrawingBodyId);
      if (!body || !kernel.nativeDrawingGeometry) throw new Error("Drawing source is lost or the kernel cannot supply native drawing measurements. Reselect a current part.");
      nativeDrawingGeometry = kernel.nativeDrawingGeometry(body.shape);
      if (beforePresetHole) {
        const placement = placementTransform(document.components[bodyComponentId(document, options.captureDrawingBodyId) ?? ""]?.placement);
        nativeDrawingGeometry.beforePresetHole = {
          featureId: beforePresetHole.featureId,
          bores: beforePresetHole.bores.map(bore => {
            const start = placedPoint(placement, { x: bore.start[0], y: bore.start[1], z: bore.start[2] });
            const axis = placedVector(placement, { x: bore.direction[0], y: bore.direction[1], z: bore.direction[2] });
            return { ...bore, start: [start.x, start.y, start.z], direction: [axis.x, axis.y, axis.z] };
          }),
        };
      }
    } catch (error) { errors.push({ id: "export:drawing", source: "export", message: error instanceof Error ? error.message : "Native drawing inspection failed." }); }
  }
  if (options.exportStepBodyIds && !errors.length) {
    try {
      const ids = options.exportStepBodyIds;
      if (!ids.length || ids.length > MODEL_RESOURCE_LIMITS.maxBodies || new Set(ids).size !== ids.length || ids.some(id => !runtimeBodies.has(id))) throw new Error("STEP body selection is empty, duplicated or no longer available. Select export bodies again.");
      if (!kernel.exportStep) throw new Error("The active kernel does not support native STEP export.");
      nativeStepExport = kernel.exportStep(ids.map(id => runtimeBodies.get(id)!.shape));
    } catch (error) {
      errors.push({ id: "export:step", source: "export", message: error instanceof Error ? error.message : "Native STEP export failed." });
    }
  }
  let displayMeshes: RebuildResult["displayMeshes"];
  if (options.displayMeshRequest && !errors.length) {
    try { displayMeshes = refineNativeDisplayMeshes(kernel, runtimeBodies, options.displayMeshRequest); }
    catch (error) { errors.push({ id: "display:detail", source: "kernel", message: error instanceof Error ? error.message : "Fine display tessellation failed." }); }
  }
  shapesToDispose.forEach(dispose);

  nativeFeatureCache.finish(errors.length === 0);
  const disposableMetricsFinished = getDisposableScopeMetrics();
  const stepDiagnostic = NativeKernel.stepExportDiagnostic();
  const stepImportDiagnostic = NativeKernel.stepImportDiagnostic();

  return {
    documentId: document.id,
    success: errors.length === 0,
    bodies,
    meshes,
    errors,
    warnings,
    durationMs: performance.now() - started,
    assemblyCollisions: collisions,
    assemblyCollisionStatus,
    componentPlacements: Object.fromEntries(Object.values(document.components).map(component => [component.id, component.placement ?? { translation: [0, 0, 0], rotation: [0, 0, 0] }])),
    solvedSketches: Object.fromEntries(solvedSketches),
    profiles: Object.fromEntries(
      [...profilesBySketch].map(([id, detected]) => [id, detected.profiles]),
    ),
    sketchPlanes: Object.fromEntries(placedPlanes.transforms),
    ...(availableFaces !== undefined ? { availableFaces } : {}),
    ...(availableEdges !== undefined ? { availableEdges } : {}),
    ...(constructionPlaneProofs?.size ? { constructionPlaneProofs: Object.fromEntries(constructionPlaneProofs) } : {}),
    ...(availableHoleRims?.length ? { availableHoleRims } : {}),
    ...(availablePocketEdges?.length ? { availablePocketEdges } : {}),
    ...(availablePocketTreatmentEdges?.length ? { availablePocketTreatmentEdges } : {}),
    parameterValues: evaluated.values,
    stepExportAvailable: nativeReferences && !stepDiagnostic,
    shellAvailable,
    threadsAvailable: nativeReferences && NativeKernel.threadsAvailable(),
    splitAvailable,
    loftAvailable,
    sweepChainAvailable,
    hollowSweepAvailable,
    ...(stepDiagnostic ? { stepExportDiagnostic: stepDiagnostic } : {}),
    stepImportAvailable: nativeReferences && !stepImportDiagnostic,
    ...(stepImportDiagnostic ? { stepImportDiagnostic } : {}),
    ...(nativeStepExport ? { nativeStepExport } : {}),
    ...(nativeDrawingGeometry ? { nativeDrawingGeometry } : {}),
    ...(displayMeshes ? { displayMeshes } : {}),
    ...(capturedTargetBodyIds !== undefined ? { capturedTargetBodyIds } : {}),
    metrics: {
      parameterEvaluationMs,
      sketchSolveMs,
      profileDetectionMs,
      featureRebuildMs,
      nativeEdgeProofMs,
      nativeEdgeProofCacheHits: edgeProofCache.hits,
      nativeEdgeProofCacheMisses: edgeProofCache.misses,
      nativeFeatureCacheHits: nativeFeatureCache.hits,
      nativeFeatureCacheMisses: nativeFeatureCache.misses,
      nativeFeatureCacheEntries: nativeFeatureCache.size,
      nativeFeatureCacheShapes: nativeFeatureCache.retainedShapes,
      nativeFeatureCacheBytes: nativeFeatureCache.retainedBytes,
      nativeFeatureCacheDisposalFailures: nativeFeatureCache.disposalFailures,
      operationCount,
      cacheSize: runtimeBodies.size,
      wasmHeapCapacityBytes: kernel.getWasmHeapCapacityBytes?.(),
      shapeDisposalAttempts,
      shapeDisposalFailures: disposalFailures,
      scopedHandles: {
        registered: disposableMetricsFinished.registered - disposableMetricsStarted.registered,
        disposed: disposableMetricsFinished.disposed - disposableMetricsStarted.disposed,
        released: disposableMetricsFinished.released - disposableMetricsStarted.released,
        alreadyDeleted: disposableMetricsFinished.alreadyDeleted - disposableMetricsStarted.alreadyDeleted,
        failures: disposableMetricsFinished.failures - disposableMetricsStarted.failures,
      },
      disposalFailures:
        disposalFailures + nativeFeatureCache.disposalFailures +
        (disposableMetricsFinished.failures -
          disposableMetricsStarted.failures),
    },
  };
}

function rebuildPatternFeature(
  feature: FeaturePatternFeature,
  document: CadDocument,
  profiles: Map<string, ReturnType<typeof detectProfiles>>,
  solvedSketches: Map<string, ReturnType<typeof solveSketch>>,
  planes: Map<string, SketchPlaneTransform>,
  parameters: Parameters<typeof evaluateExpressionRef>[1]["parameters"],
  runtimeBodies: Map<string, RuntimeBody>,
  ownedShapes: Set<KernelShape>,
  errors: RebuildError[],
) {
  try {
    if (!NativeKernel.isInitialized() || !kernel.cutScope || !kernel.hasCommonVolume)
      throw new Error("Feature patterns require native solid geometry; fallback meshes cannot repeat cuts.");
    const source = patternSource(document, feature.sourceFeatureId),
      plane = planes.get(source.sketchId),
      solved = solvedSketches.get(source.sketchId);
    if (!plane || !solved || solved.errors.length) throw new Error("Pattern source sketch or plane was lost. Repair it first.");
    const targets = feature.targetBodyIds.map(bodyId => ({ bodyId, body: runtimeBodies.get(bodyId) }));
    if (!targets.length || targets.some(target => !target.body?.mesh || !isNativeGeometrySource(target.body.mesh.geometrySource)))
      throw new Error("Pattern targets were lost or are not current native solids. Restore the source body scope.");
    const transforms = featurePatternTransforms(feature.pattern, plane, parameters);
    let depth: number;
    let profile: ReturnType<typeof detectProfiles>["profiles"][number];
    if (source.type === "hole") {
      const diameter = evaluateExpressionRef(source.diameter, { parameters }),
        center = solved.points[source.centerPointIds[0]];
      if (!center || diameter.error || diameter.quantity?.dimension !== "length" || diameter.quantity.value <= 0)
        throw new Error("Pattern source Hole center or diameter is invalid. Repair the source Hole.");
      profile = circleToolProfile(feature.id, source.centerPointIds[0], center.x, center.y, diameter.quantity.value / 2);
      const depths = source.depth === "throughAll"
        ? targets.map(target => throughAllDistance(target.body!.mesh!.bounds, plane, source.direction ?? "positive"))
        : [evaluateHoleDepth(source.depth, parameters)];
      if (depths.some(value => value === undefined || value <= 0)) throw new Error("Pattern source Hole depth cannot reach the target bodies.");
      depth = Math.max(...depths as number[]);
    } else {
      const found = profiles.get(source.sketchId)?.profiles.find(item => item.id === source.profileId || item.alternateIds?.includes(source.profileId));
      if (!found) throw new Error("Pattern source pocket profile was lost. Repair the source Cut Extrude.");
      profile = found;
      const distance = resolveExtrudeDistance(source, parameters, targets.map(target => target.body!.mesh!), plane);
      if (distance.error || distance.value <= 0) throw new Error(distance.error ?? "Pattern source pocket depth must be positive.");
      depth = distance.value;
    }
    const tools: KernelShape[] = [];
    const bounds: ReturnType<typeof patternToolBounds>[] = [];
    for (const [index, transform] of transforms.entries()) {
      const sweep = extrusionSweep(transform, depth, source.direction ?? "positive"), toolBounds = patternToolBounds(profile, sweep, depth);
      const tool = kernel.extrudeProfile(profile, depth, sweep);
      ownedShapes.add(tool);
      for (const [previousIndex, previous] of tools.entries())
        if (patternBoundsMayOverlap(bounds[previousIndex], toolBounds) && kernel.hasCommonVolume(previous, tool))
          throw new Error(`Pattern instance ${index + 1} overlaps instance ${previousIndex + 1}. Increase spacing, adjust sweep/center, or reduce count.`);
      tools.push(tool);
      bounds.push(toolBounds);
    }
    let cuts: KernelShape[];
    try {
      // The original already exists; validate every additional tool and every target atomically.
      cuts = kernel.cutScope(targets.map(target => target.body!.shape), tools.slice(1));
    } catch (error) {
      if (error instanceof HoleScopeError)
        throw new Error(error.scope === "center"
          ? `Pattern instance ${error.index + 2} does not remove new material. Move it onto the target or reduce count. ${error.message}`
          : `Pattern target ${targets[error.index].body!.name} does not lose material. Restore the source target scope. ${error.message}`);
      throw error;
    }
    cuts.forEach(shape => ownedShapes.add(shape));
    publishOperationOutputs(kernel, runtimeBodies, cuts.map((shape, index) => ({ ...targets[index].body!, bodyId: targets[index].bodyId, shape })));
  } catch (error) {
    errors.push({ id: `kernel:${feature.id}`, source: "kernel", sourceId: feature.id, message: kernelErrorMessage("pattern", error) });
  }
}

function rebuildRevolveFeature(
  feature: RevolveFeature,
  document: CadDocument,
  profilesBySketch: Map<string, ReturnType<typeof detectProfiles>>,
  solvedSketches: Map<string, ReturnType<typeof solveSketch>>,
  transforms: Map<string, SketchPlaneTransform>,
  parameters: Parameters<typeof evaluateExpressionRef>[1]["parameters"],
  runtimeBodies: Map<string, RuntimeBody>,
  shapesToDispose: Set<KernelShape>,
  errors: RebuildError[],
  capture?: ScopeCapture,
) {
  const sketch = document.sketches[feature.sketchId];
  const profile = profilesBySketch
    .get(feature.sketchId)
    ?.profiles.find(
      (item) =>
        item.id === feature.profileId ||
        item.alternateIds?.includes(feature.profileId),
    );
  if (!sketch || !profile) {
    errors.push({
      id: `feature:${feature.id}:profile`,
      source: "feature",
      sourceId: feature.id,
      message: "Revolve references a missing sketch profile.",
    });
    return;
  }
  const angle = evaluateExpressionRef(feature.angle, { parameters });
  if (
    angle.error ||
    !angle.quantity ||
    angle.quantity.dimension !== "angle" ||
    angle.quantity.value <= 0
  ) {
    errors.push({
      id: `feature:${feature.id}:angle`,
      source: "feature",
      sourceId: feature.id,
      message: angle.error ?? "Revolve angle must be a positive angle.",
    });
    return;
  }
  try {
    const transform = transforms.get(sketch.id),
      solved = solvedSketches.get(sketch.id);
    if (!transform || !solved)
      throw new Error(
        "Revolve sketch or plane could not be resolved. Repair its sketch and plane references.",
      );
    const resolvedAxis = resolveRevolveAxis(
      feature.axis,
      solved,
      transform,
      profile,
      angle.quantity.value,
    );
    const errorsBefore = errors.length;
    const targets = resolveTargetBodies(feature, runtimeBodies, errors);
    if (errors.length > errorsBefore) return;
    const shape = kernel.revolveProfile(
      profile,
      feature.axis,
      angle.quantity.value,
      transform,
      resolvedAxis,
    );
    shapesToDispose.add(shape);
    if (capture) {
      capture([shape], targets);
      return;
    }
    const outputs = applyExtrudeOperation(
      kernel,
      feature,
      shape,
      targets,
      stableBodyIdForFeature(feature.id),
      shapesToDispose,
    );
    publishOperationOutputs(
      kernel,
      runtimeBodies,
      outputs,
      feature.operation === "newBody" ? sketchPlaneKey(sketch) : undefined,
      absorbedBodyIds(feature),
    );
  } catch (error) {
    errors.push({
      id: `kernel:${feature.id}`,
      source: "kernel",
      sourceId: feature.id,
      message: kernelErrorMessage(feature.type, error),
    });
  }
}

function rebuildHoleFeature(
  feature: HoleFeature,
  document: CadDocument,
  solvedSketches: Map<string, ReturnType<typeof solveSketch>>,
  planeTransforms: Map<string, SketchPlaneTransform>,
  parameters: Parameters<typeof evaluateExpressionRef>[1]["parameters"],
  runtimeBodies: Map<string, RuntimeBody>,
  shapesToDispose: Set<KernelShape>,
  errors: RebuildError[],
  capture?: ScopeCapture,
) {
  const ids = targetBodyIds(feature);
  const targets = ids.map((bodyId) => ({
    bodyId,
    body: runtimeBodies.get(bodyId),
  }));
  const sketch = document.sketches[feature.sketchId];
  const solved = solvedSketches.get(feature.sketchId);
  const missing = targets.find((target) => !target.body?.mesh);
  if (!ids.length || missing) {
    errors.push({
      id: `feature:${feature.id}:target`,
      source: "feature",
      sourceId: feature.id,
      message: `Hole target body ${missing ? `"${missing.bodyId}" ` : ""}was not found. Reselect a surviving upstream body.`,
    });
    return;
  }
  if (!sketch || !solved) {
    errors.push({
      id: `feature:${feature.id}:sketch`,
      source: "feature",
      sourceId: feature.id,
      message: "Hole references a missing sketch.",
    });
    return;
  }
  if (!feature.centerPointIds.length) {
    errors.push({
      id: `feature:${feature.id}:centers`,
      source: "feature",
      sourceId: feature.id,
      message:
        "Hole requires at least one explicit center point. Select centers in the Inspector.",
    });
    return;
  }
  const diameter = evaluateExpressionRef(feature.diameter, {
    parameters,
  });
  if (
    diameter.error ||
    !diameter.quantity ||
    diameter.quantity.dimension !== "length" ||
    diameter.quantity.value <= 0
  ) {
    errors.push({
      id: `feature:${feature.id}:diameter`,
      source: "feature",
      sourceId: feature.id,
      message: diameter.error ?? "Hole diameter must be a positive length.",
    });
    return;
  }
  const planeTransform = planeTransforms.get(sketch.id);
  if (!planeTransform) {
    errors.push({
      id: `feature:${feature.id}:plane`,
      source: "sketch",
      sourceId: sketch.id,
      message:
        "Hole sketch plane could not be resolved. Repair its reference first.",
    });
    return;
  }
  const depths =
    feature.depth === "throughAll"
      ? targets.map((target) =>
          throughAllDistance(
            target.body!.mesh!.bounds,
            planeTransform,
            feature.direction ?? "positive",
          ),
        )
      : [evaluateHoleDepth(feature.depth, parameters)];
  const usableDepths = capture
    ? depths.filter(
        (value): value is number => value !== undefined && value > 0,
      )
    : depths;
  if (capture && feature.depth === "throughAll" && !usableDepths.length) {
    capture([], targets.map(target => ({...target.body!,bodyId:target.bodyId})));
    return;
  }
  const depth =
    usableDepths.length &&
    usableDepths.every((value) => value !== undefined && value > 0)
      ? Math.max(...(usableDepths as number[]))
      : undefined;
  if (!depth || depth <= 0) {
    errors.push({
      id: `feature:${feature.id}:depth`,
      source: "feature",
      sourceId: feature.id,
      message:
        "Hole depth must resolve along the selected sketch normal direction.",
    });
    return;
  }
  const tools: KernelShape[] = [];
  try {
    for (const pointId of feature.centerPointIds) {
      const point = solved.points[pointId];
      if (!point) {
        errors.push({
          id: `feature:${feature.id}:center`,
          source: "feature",
          sourceId: feature.id,
          message: `Hole center point "${pointId}" was not found.`,
        });
        return;
      }
      const profile = circleToolProfile(
        feature.id,
        pointId,
        point.x,
        point.y,
        diameter.quantity.value / 2,
      );
      const tool = kernel.extrudeProfile(
        profile,
        depth,
        extrusionSweep(planeTransform, depth, feature.direction ?? "positive"),
      );
      shapesToDispose.add(tool);
      tools.push(tool);
    }
    if (capture) {
      capture(
        tools,
        targets.map((target) => ({ ...target.body!, bodyId: target.bodyId })),
      );
      return;
    }
    // The fallback remains single-target. Native scope validation allows each
    // center to hit a different body, while rejecting unused centers and targets.
    const native = targets.every(
      (target) => isNativeGeometrySource(target.body!.mesh!.geometrySource),
    );
    if (targets.length > 1 && (!kernel.cutScope || !native))
      throw new Error("Multi-body holes require native solid geometry.");
    const cuts =
      native && kernel.cutScope
        ? kernel.cutScope(
            targets.map((target) => target.body!.shape),
            tools,
          )
        : targets.map((target) => kernel.cutAll(target.body!.shape, tools));
    for (const cut of cuts) shapesToDispose.add(cut);
    publishOperationOutputs(
      kernel,
      runtimeBodies,
      cuts.map((shape, index) => ({
        ...targets[index].body!,
        bodyId: targets[index].bodyId,
        shape,
      })),
    );
  } catch (error) {
    errors.push({
      id: `kernel:${feature.id}`,
      source: "kernel",
      sourceId: feature.id,
      message:
        error instanceof HoleScopeError
          ? `${error.message} ${
              error.scope === "target"
                ? `Target body "${targets[error.index].body!.name}" (${targets[error.index].bodyId}).`
                : `Center point "${feature.centerPointIds[error.index]}".`
            }`
          : kernelErrorMessage(feature.type, error),
    });
    return;
  }
}

function rebuildEdgeTreatmentFeature(
  feature: FilletFeature | ChamferFeature,
  document: CadDocument,
  parameters: Parameters<typeof evaluateExpressionRef>[1]["parameters"],
  runtimeBodies: Map<string, RuntimeBody>,
  shapesToDispose: Set<KernelShape>,
  errors: RebuildError[],
  pocketEdges?: ReturnType<typeof trackPocketTreatmentEdges>,
) {
  const resolved = resolveSupportedEdgeRefs(document, feature.targetEdgeRefs);
  if ("error" in resolved) {
    errors.push({
      id: `feature:${feature.id}:edge-ref`,
      source: "feature",
      sourceId: feature.id,
      message: resolved.error,
    });
    return;
  }
  const { bodyId: targetBodyId, ref } = resolved[0];
  const pocket = isPocketEdgeRole(ref.role);
  const target = runtimeBodies.get(targetBodyId);
  if (!target?.mesh) {
    errors.push({
      id: `feature:${feature.id}:target`,
      source: "feature",
      sourceId: feature.id,
      message: "Edge treatment target body was not found.",
    });
    return;
  }
  const expression =
    feature.type === "fillet" ? feature.radius : feature.distance;
  const evaluated = evaluateExpressionRef(expression, { parameters });
  if (
    evaluated.error ||
    !evaluated.quantity ||
    evaluated.quantity.dimension !== "length" ||
    evaluated.quantity.value <= 0
  ) {
    errors.push({
      id: `feature:${feature.id}:size`,
      source: "feature",
      sourceId: feature.id,
      message:
        evaluated.error ?? `${feature.type} size must be a positive length.`,
    });
    return;
  }
  const operation =
    feature.type === "fillet"
      ? kernel.fillet?.bind(kernel)
      : kernel.chamfer?.bind(kernel);
  if (!pocket && !operation) {
    errors.push({
      id: `kernel:${feature.id}`,
      source: "kernel",
      sourceId: feature.id,
      message: `${feature.type} is not supported by the active kernel.`,
    });
    return;
  }
  try {
    const edge = pocket ? pocketEdges?.find(ref) : undefined;
    if (pocket && !edge)
      throw new Error("The pocket edge was lost, changed, or cannot be proved on the active kernel. Reselect a current upstream edge.");
    const treatment = edge ? treatPocketEdge(kernel, { shape: target.shape, mesh: target.mesh }, edge, feature.type, evaluated.quantity.value) : undefined;
    const shape = treatment?.shape ?? operation!(target.shape, feature.targetEdgeRefs, evaluated.quantity.value);
    shapesToDispose.add(shape);
    const mesh = withStableBodyId(kernel.tessellate(shape, TESSELLATION_LOD.default), targetBodyId);
    if (treatment && edge) {
      const proof = mesh.geometryAssertions;
      if (!isNativeGeometrySource(mesh.geometrySource) || !proof?.valid || proof.solidCount !== 1 ||
          !Number.isFinite(proof.volume) || proof.volume <= 0 ||
          Math.abs(proof.volume - treatment.expectedVolume) > treatment.volumeTolerance ||
          (kernel as KernelAdapter).hasSharpStraightEdge?.(shape, edge.start, edge.end))
        throw new Error("The pocket treatment did not make the expected solid change. Reduce its size or choose another edge.");
      mesh.kernelOperation = feature.type;
    }
    setRuntimeBody(runtimeBodies, targetBodyId, {
      ...target,
      shape,
      mesh,
      featureId: feature.id,
      name: feature.name,
    });
  } catch (error) {
    errors.push({
      id: `kernel:${feature.id}`,
      source: "kernel",
      sourceId: feature.id,
      message: kernelErrorMessage(feature.type, error),
    });
  }
}

function evaluateHoleDepth(
  depth: HoleFeature["depth"],
  parameters: Parameters<typeof evaluateExpressionRef>[1]["parameters"],
): number | undefined {
  if (depth === "throughAll") return undefined;
  const value = evaluateExpressionRef(depth, { parameters });
  return value.error || !value.quantity || value.quantity.dimension !== "length"
    ? undefined
    : value.quantity.value;
}

function circleToolProfile(
  featureId: string,
  pointId: string,
  x: number,
  y: number,
  radius: number,
): ReturnType<typeof detectProfiles>["profiles"][number] {
  const entityId = `${featureId}:circle:${pointId}`;
  return {
    id: `${featureId}:hole-tool:${pointId}`,
    sketchId: `${featureId}:hole-sketch`,
    outerLoop: {
      entityIds: [entityId],
      type: "circle",
      role: "outer",
      lineageIds: [entityId],
    },
    innerLoops: [],
    holes: [],
    bounds: {
      minX: x - radius,
      maxX: x + radius,
      minY: y - radius,
      maxY: y + radius,
    },
    signature: `${featureId}:hole-tool`,
  };
}

interface RuntimeBody {
  shape: KernelShape;
  featureId: string;
  name: string;
  mesh?: RenderMesh;
  planeKey: string;
}

function setRuntimeBody(
  bodies: Map<string, RuntimeBody>,
  id: string,
  body: RuntimeBody,
) {
  let triangles = body.mesh ? body.mesh.indices.length / 3 : 0;
  for (const [otherId, other] of bodies)
    if (otherId !== id) triangles += (other.mesh?.indices.length ?? 0) / 3;
  assertRuntimeTriangleCount(triangles);
  bodies.set(id, body);
}

function assertRuntimeTriangleCount(triangles: number) {
  if (triangles > MODEL_RESOURCE_LIMITS.maxTriangles) throw new Error("Model exceeds the total triangle resource limit. Simplify or suppress bodies.");
}

function resolveTargetBodies(
  feature: ExtrudeFeature | RevolveFeature,
  runtimeBodies: Map<string, RuntimeBody>,
  errors: RebuildError[],
): Array<{ bodyId: string } & RuntimeBody> {
  if (feature.operation === "newBody") return [];
  if (!feature.targetBodyIds || feature.targetBodyIds.length === 0) {
    errors.push({
      id: `feature:${feature.id}:target:none`,
      source: "feature",
      sourceId: feature.id,
      message: `${feature.operation} ${feature.type} requires a selected target body.`,
    });
    return [];
  }
  const targets = feature.targetBodyIds.map((bodyId) => ({
    bodyId,
    body: runtimeBodies.get(bodyId),
  }));
  const missing = targets.find((target) => !target.body);
  if (missing) {
    errors.push({
      id: `feature:${feature.id}:target:lost`,
      source: "feature",
      sourceId: feature.id,
      message: `Target body "${missing.bodyId}" was not found for ${feature.operation} ${feature.type}. Reselect a surviving upstream body.`,
    });
    return [];
  }
  return targets.map((target) => ({ bodyId: target.bodyId, ...target.body! }));
}

function resolveExtrudeDistance(
  feature: ExtrudeFeature,
  parameters: Parameters<typeof evaluateExpressionRef>[1]["parameters"],
  targetMeshes: RenderMesh[],
  transform: SketchPlaneTransform,
): { value: number; error?: string } {
  const termination = feature.termination ?? {
    type: "distance" as const,
    distance: feature.distance,
  };
  if (termination.type === "toFace")
    throw new Error(
      "To-face termination uses native face geometry, not a scalar distance.",
    );
  if (termination.type === "throughAll") {
    if (targetMeshes.length === 0)
      return {
        value: 0,
        error: "Through-all termination requires a target body.",
      };
    const throughAllDistances = targetMeshes.map((mesh) =>
      throughAllDistance(mesh.bounds, transform, feature.direction),
    );
    if (throughAllDistances.some((distance) => distance === undefined))
      return {
        value: 0,
        error:
          `Through-all termination requires the target body to extend in the ${feature.direction} extrusion direction.`,
      };
    const targetDepth = throughAllDistances
      .filter((distance): distance is number => distance !== undefined)
      .reduce((max, distance) => Math.max(max, distance), 0);
    if (targetDepth > 0) return { value: targetDepth };
    return {
      value: 0,
      error: "Through-all termination could not resolve a target distance.",
    };
  }
  const expression =
    termination.type === "distance"
      ? (termination.distance ?? feature.distance)
      : feature.distance;
  const distance = evaluateExpressionRef(expression, { parameters });
  if (distance.error || !distance.quantity)
    return {
      value: 0,
      error: distance.error ?? "Extrude distance expression is invalid.",
    };
  if (distance.quantity.dimension !== "length")
    return { value: 0, error: "Extrude distance must resolve to a length." };
  return { value: distance.quantity.value };
}

type OperationOutput = { bodyId: string } & RuntimeBody;
type ScopeCapture = (tools: KernelShape[], targets: OperationOutput[]) => void;

function applyExtrudeOperation(
  activeKernel: KernelAdapter,
  feature: ExtrudeFeature | RevolveFeature,
  tool: KernelShape,
  targets: OperationOutput[],
  newBodyId: string,
  shapesToDispose: Set<KernelShape>,
): OperationOutput[] {
  if (feature.operation === "newBody")
    return [{ bodyId: newBodyId, shape: tool, featureId: feature.id, name: feature.name, planeKey: "" }];
  if (feature.operation === "join") {
    if (targets.length > 1 && !activeKernel.joinAll)
      throw new Error("Multi-body join is not supported by the active kernel.");
    const shape = targets.length > 1
      ? activeKernel.joinAll!(targets.map((target) => target.shape), tool)
      : activeKernel.fuse(targets[0].shape, tool);
    shapesToDispose.add(shape);
    return [{ ...targets[0], shape }];
  }
  return targets.map((target) => {
    try {
      const shape = activeKernel.cut(target.shape, tool);
      // Register immediately: a later target or tessellation may fail.
      shapesToDispose.add(shape);
      return { ...target, shape };
    } catch (error) {
      throw new Error(`${feature.name}: target "${target.name}" (${target.bodyId}): ${kernelErrorMessage(feature.type, error)}`);
    }
  });
}

// Publish only when every boolean, tessellation and final resource check succeeds.
function publishOperationOutputs(
  activeKernel: KernelAdapter,
  bodies: Map<string, RuntimeBody>,
  outputs: OperationOutput[],
  newPlaneKey?: string,
  removedBodyIds: string[] = [],
) {
  const prepared = outputs.map((output) => ({
    ...output,
    mesh: withStableBodyId(activeKernel.tessellate(output.shape, TESSELLATION_LOD.default), output.bodyId),
    planeKey: newPlaneKey ?? output.planeKey,
  }));
  publishPreparedBodies(bodies, prepared, removedBodyIds);
}

function publishPreparedBodies(bodies: Map<string, RuntimeBody>, prepared: OperationOutput[], removedBodyIds: string[]) {
  const prospective = new Map(bodies);
  for (const id of removedBodyIds) prospective.delete(id);
  for (const output of prepared) prospective.set(output.bodyId, output);
  // Check the final aggregate, not an intermediate subset of body replacements.
  assertRuntimeTriangleCount([...prospective.values()].reduce((sum, body) => sum + (body.mesh?.indices.length ?? 0) / 3, 0));
  for (const id of removedBodyIds) bodies.delete(id);
  for (const output of prepared) bodies.set(output.bodyId, output);
}

function withStableBodyId(mesh: RenderMesh, bodyId: string): RenderMesh {
  return { ...mesh, id: bodyId, bodyId };
}

function sanitizeTriangleMesh(mesh: RenderMesh): RenderMesh {
  const remainder = mesh.indices.length % 3;
  if (remainder === 0) return mesh;
  const end = mesh.indices.length - remainder;
  const indices = mesh.indices.slice(0, end);
  return { ...mesh, indices };
}

function sketchPlaneKey(sketch: CadDocument["sketches"][string]): string {
  const plane = sketch.plane;
  if (plane.type === "origin") return `origin:${plane.plane}`;
  if (plane.type === "face") return `face:${plane.featureId}:${plane.stableFaceId}`;
  return JSON.stringify(plane);
}

function kernelErrorMessage(type: string, error: unknown): string {
  if (error instanceof Error) return error.message;
  return `${type} failed: The geometry kernel rejected the geometry (${String(error)}). Adjust the feature size, axis, or references.`;
}
