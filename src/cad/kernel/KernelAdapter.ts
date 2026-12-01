import type { GeometrySource } from "./geometrySource";
import { ComponentPlacement, RevolveAxisReference, ShellFeature, ThreadFeature, TopologyRef } from "../document/schema";
import type { ThreadDimensions } from "../hardware/threadSettings";
import type { LeadScrewDimensions } from "../hardware/leadScrewSettings";
import { Point3, SketchPlaneTransform } from "../sketch/planes";
import { SketchProfile } from "../sketch/profileDetection";
import type { NativeStepExport } from "./nativeStep";
import type { NativeDrawingGeometry } from "./nativeDrawing";

export interface KernelShape {
  id: string;
  kernelHandle: unknown;
  metadata?: Record<string, unknown>;
}

export interface TessellationOptions {
  linearDeflection: number;
  angularDeflection: number;
  analyticNormals?: boolean;
}

export interface GeometryAssertions {
  valid: true;
  volume: number;
  surfaceArea: number;
  solidCount: number;
}

export interface ResolvedRevolveAxis {
  origin: Point3;
  direction: Point3;
}

export interface RenderMesh {
  id: string;
  bodyId: string;
  positions: ArrayLike<number>;
  normals: ArrayLike<number>;
  indices: number[];
  color?: string;
  /** Runtime-only exact assembly collision highlight. */
  assemblyCollision?: boolean;
  geometrySource?: GeometrySource;
  kernelOperation?:
    | "box"
    | "extrusion"
    | "revolve"
    | "sweep"
    | "loft"
    | "split"
    | "cut"
    | "fuse"
    | "fillet"
    | "chamfer"
    | "shell"
    | "thread"
    | "leadScrew"
    | "leadNut"
    | "toFace"
    | "stepImport";
  geometryAssertions?: GeometryAssertions;
  /** Display-only BRep line pairs in the same frame as the vertices. */
  nativeEdgeSegments?: Float32Array;
  bounds: BoundingBox;
}

export interface BoundingBox {
  min: [number, number, number];
  max: [number, number, number];
}

/** Native-validated original extrusion boundary; no topology handles cross workers. */
export interface AvailableCapEdge {
  role: "startCapPerimeter" | "endCapPerimeter";
  sourceEntityId?: string;
}

export interface SweepPathPiece {
  start: Point3;
  end: Point3;
  arc?: { center: Point3; angle: number };
}

export interface KernelAdapter {
  readonly splitAvailable?: boolean;
  splitBody?(shape: KernelShape, plane: SketchPlaneTransform): { negative: KernelShape; positive: KernelShape };
  readonly sweepChainAvailable?: boolean;
  sweepChain?(normal: Point3, radius: number, path: readonly SweepPathPiece[], wallThickness?: number): KernelShape;
  readonly hollowSweepAvailable?: boolean;
  /** Independent native shape ownership; copied history contains no retained handles. */
  cloneShape?(shape: KernelShape): KernelShape;
  /** Rigidly position a complete component with independent native ownership. */
  placeShape?(shape: KernelShape, placement: ComponentPlacement): KernelShape;
  inspectPlanarFace?(shape: KernelShape, origin: Point3, normal: Point3): { origin: Point3; normal: Point3 };
  nativeBounds?(shape: KernelShape): BoundingBox;
  nativeDisplayEdges?(shape: KernelShape, maxSegments: number, budget?: import("./nativeDisplayEdges").DisplayEdgeBudget): Float32Array;
  nativeDrawingGeometry?(shape: KernelShape): NativeDrawingGeometry;
  createBox(width: number, height: number, depth: number): KernelShape;
  extrudeProfile(
    profile: SketchProfile,
    distance: number,
    transform?: SketchPlaneTransform,
  ): KernelShape;
  // resolvedAxis is authoritative for native geometry; axis identifies only the legacy fallback.
  revolveProfile(
    profile: SketchProfile,
    axis: RevolveAxisReference,
    angle: number,
    transform: SketchPlaneTransform,
    resolvedAxis: ResolvedRevolveAxis,
  ): KernelShape;
  extrudeToFace?(
    profile: SketchProfile,
    transform: SketchPlaneTransform,
    target: KernelShape,
    face: SketchPlaneTransform,
  ): KernelShape;
  /** Require one finite native planar face matching an authored plane role. */
  validatePlanarFace?(shape: KernelShape, plane: SketchPlaneTransform): void;
  validatePocketFloor?(shape: KernelShape, plane: SketchPlaneTransform, profile: SketchProfile): void;
  hasSharpStraightEdge?(shape: KernelShape, start: Point3, end: Point3): boolean;
  measureHoleRim?(shape: KernelShape, center: Point3, outward: Point3, radius: number): { center: Point3; radius: number } | undefined;
  /** Only complete, unique, sharp original cap edges are returned. */
  availableExtrudeCapEdges?(shape: KernelShape): AvailableCapEdge[];
  /** Exact construction inputs for reusable proofs; absent for unsupported histories. No native handles. */
  edgeProofSignature?(shape: KernelShape): string | undefined;
  cut(base: KernelShape, tool: KernelShape): KernelShape;
  cutAll(base: KernelShape, tools: KernelShape[]): KernelShape;
  /** Each tool must hit some target, and every target must lose volume; outputs publish atomically. */
  cutScope?(targets: KernelShape[], tools: KernelShape[]): KernelShape[];
  fuse(a: KernelShape, b: KernelShape): KernelShape;
  hasCommonVolume?(base: KernelShape, tool: KernelShape): boolean;
  /** Atomic connected union; the tool must add volume beyond the union of targets. */
  joinAll?(targets: KernelShape[], tool: KernelShape): KernelShape;
  fillet?(
    shape: KernelShape,
    edgeRefs: TopologyRef[],
    radius: number,
  ): KernelShape;
  chamfer?(
    shape: KernelShape,
    edgeRefs: TopologyRef[],
    distance: number,
  ): KernelShape;
  shell?(shape: KernelShape, opening: ShellFeature["opening"], wall: number): KernelShape;
  thread?(shape: KernelShape, settings: Pick<ThreadFeature, "side" | "hand">, dimensions: ThreadDimensions): KernelShape;
  leadPart?(dimensions: LeadScrewDimensions, nut: boolean, progress?: (stage: string) => void): KernelShape;
  assertLeadPair?(screw: KernelShape, nut: KernelShape, dimensions: LeadScrewDimensions, progress?: (stage: string) => void): void;
  tessellate(shape: KernelShape, options: TessellationOptions): RenderMesh;
  exportStl(shape: KernelShape): ArrayBuffer;
  disposeShape?(shape: KernelShape): void;
  /** Allocated WASM memory capacity, not live allocations or process memory. */
  getWasmHeapCapacityBytes?(): number | undefined;
  importStep?(source: string): KernelShape;
  exportStep?(shapes: readonly KernelShape[]): NativeStepExport;
}

/** A completed native probe definitively found no exact matching floor. */
export class PocketFloorMismatchError extends Error {}

export class HoleScopeError extends Error {
  constructor(
    readonly scope: "center" | "target",
    readonly index: number,
    reason: string,
  ) {
    super(`Hole ${scope} ${index + 1}: ${reason}`);
    this.name = "HoleScopeError";
  }
}
