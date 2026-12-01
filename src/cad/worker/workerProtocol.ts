import type { ComponentPlacement, FacePlaneReference, PocketEdgeRole, StraightPlaneEdgeReference } from "../document/schema";
import type { SketchProfile } from "../sketch/profileDetection";
import type { ResolvedSketch } from "../sketch/SketchSolver";
import type { AvailableFace, Point3, SketchPlaneTransform } from "../sketch/planes";
import { RenderMesh, type AvailableCapEdge } from "../kernel/KernelAdapter";
import type { Quantity } from "../parameters/units";
import type { NativeStepExport } from "../kernel/nativeStep";
import type { NativeDrawingGeometry } from "../kernel/nativeDrawing";
import type { DisplayMesh } from "../kernel/displayMesh";

export interface CadBody {
  id: string;
  name: string;
  featureId?: string;
  triangleCount?: number;
  bounds?: RenderMesh["bounds"];
}

export interface AvailableEdge extends AvailableCapEdge {
  featureId: string;
  bodyId: string;
}

/** Current complete native circle, valid for measurement only. */
export interface AvailableHoleRim {
  id: string;
  featureId: string;
  bodyId: string;
  label: string;
  plane: SketchPlaneTransform;
  radius: number;
}

export interface AvailablePocketEdge {
  id: string;
  bodyId: string;
  label: string;
  start: Point3;
  end: Point3;
}

export interface AvailablePocketTreatmentEdge extends AvailablePocketEdge {
  featureId: string;
  role: PocketEdgeRole;
  sourceEntityId: string;
}

export interface ConstructionPlaneProof {
  edge?: StraightPlaneEdgeReference;
  faces?: Array<Pick<FacePlaneReference, "featureId" | "stableFaceId">>;
}

export interface RebuildResult {
  documentId: string;
  success: boolean;
  bodies: CadBody[];
  meshes: RenderMesh[];
  errors: RebuildError[];
  warnings: RebuildWarning[];
  durationMs: number;
  componentPlacements?: Record<string, ComponentPlacement>;
  assemblyCollisions?: [string, string][];
  assemblyCollisionStatus?: "complete" | "incomplete";
  metrics?: RebuildMetrics;
  /** Runtime-only result of an explicit scope probe, never used by ordinary rebuilds. */
  capturedTargetBodyIds?: string[];
  parameterValues?: Record<string, Quantity>;
  solvedSketches?: Record<string, ResolvedSketch>;
  profiles?: Record<string, SketchProfile[]>;
  sketchPlanes?: Record<string, SketchPlaneTransform>;
  /** Native-validated current faces, without kernel handles. Never persisted. */
  availableFaces?: AvailableFace[];
  /** Native-validated current sharp authored edges, never persisted. */
  availableEdges?: AvailableEdge[];
  /** Each original reference independently proved at its existing sketch's timeline position. */
  constructionPlaneProofs?: Record<string, ConstructionPlaneProof>;
  availableHoleRims?: AvailableHoleRim[];
  availablePocketEdges?: AvailablePocketEdge[];
  availablePocketTreatmentEdges?: AvailablePocketTreatmentEdge[];
  /** Actual loaded native STEP bindings; not inferred from optional adapter types. */
  stepExportAvailable?: boolean;
  stepExportDiagnostic?: string;
  /** Actual loaded reader, native bounds and filesystem support, even in an empty project. */
  stepImportAvailable?: boolean;
  stepImportDiagnostic?: string;
  /** Actual loaded native thick-solid bindings. */
  shellAvailable?: boolean;
  threadsAvailable?: boolean;
  /** Exact planar Loft reader support in the current native provider. */
  /** Native planar Split Body is available in the current kernel. */
  splitAvailable?: boolean;
  loftAvailable?: boolean;
  /** Native operation available in the current kernel. */
  sweepChainAvailable?: boolean;
  hollowSweepAvailable?: boolean;
  /** Explicit STEP export rebuilds only; native handles never cross the worker. */
  nativeStepExport?: NativeStepExport;
  /** Explicit disposable drawing rebuild only; native handles never cross workers. */
  nativeDrawingGeometry?: NativeDrawingGeometry;
  /** Viewer-only refinement request. Accepted and fabrication meshes stay separate. */
  displayMeshes?: DisplayMesh[];
}

export interface RebuildMetrics {
  parameterEvaluationMs: number;
  sketchSolveMs: number;
  profileDetectionMs: number;
  featureRebuildMs: number;
  nativeEdgeProofMs?: number;
  nativeEdgeProofCacheHits?: number;
  nativeEdgeProofCacheMisses?: number;
  nativeFeatureCacheHits?: number;
  nativeFeatureCacheMisses?: number;
  nativeFeatureCacheEntries?: number;
  nativeFeatureCacheShapes?: number;
  nativeFeatureCacheBytes?: number;
  nativeFeatureCacheDisposalFailures?: number;
  operationCount: number;
  cacheSize: number;
  disposalFailures: number;
  shapeDisposalAttempts: number;
  shapeDisposalFailures: number;
  scopedHandles: { registered: number; disposed: number; released: number; alreadyDeleted: number; failures: number };
  wasmHeapCapacityBytes?: number;
}

export interface RebuildError {
  id: string;
  source: "parameter" | "sketch" | "feature" | "kernel" | "export";
  sourceId?: string;
  message: string;
  details?: unknown;
}

export interface RebuildWarning {
  id: string;
  source: "parameter" | "sketch" | "feature" | "kernel" | "export";
  sourceId?: string;
  message: string;
}

export type WorkerRequest =
  | { type: "initialize"; requestId: number; epoch: number }
  | { type: "rebuild"; requestId: number; epoch: number; document: unknown }
  | { type: "exportStl"; requestId: number; epoch: number; document: unknown };

export type WorkerResponse =
  | { type: "initialized"; requestId: number; epoch: number }
  | {
      type: "heartbeat";
      requestId: number;
      epoch: number;
      stage: string;
      elapsedMs: number;
    }
  | { type: "skipped"; requestId: number; epoch: number; reason: string }
  | {
      type: "rebuildResult";
      requestId: number;
      epoch: number;
      result: RebuildResult;
    }
  | {
      type: "exportResult";
      requestId: number;
      epoch: number;
      bytes: ArrayBuffer;
    }
  | { type: "error"; requestId: number; epoch: number; message: string };
