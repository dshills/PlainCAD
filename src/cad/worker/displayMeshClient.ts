import PreviewWorker from "./extrudePreviewWorker?worker";
import { backgroundJob } from "../../persistence/backgroundJob";
import type { DisplayMesh, DisplayMeshRequest } from "../kernel/displayMesh";

export const DISPLAY_MESH_TIMEOUT_MS = 40_000;

export function requestDisplayMeshes(request: DisplayMeshRequest, signal: AbortSignal) {
  // Detail tessellation is optional and synchronous in both native kernels.
  // It must never occupy the authoritative modeling worker: aborting a queued
  // promise cannot interrupt native work already running on that worker.
  // A cold rebuild plus helical tessellation can exceed 20 seconds. The
  // accepted mesh stays visible, and replacement still cancels native work.
  return backgroundJob<DisplayMeshRequest, DisplayMesh[]>(PreviewWorker, request, signal, undefined, DISPLAY_MESH_TIMEOUT_MS);
}
