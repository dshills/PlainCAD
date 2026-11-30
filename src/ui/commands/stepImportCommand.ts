import { upsertFeature } from "../../cad/document/CadDocument";
import { addComponent } from "../../cad/document/components";
import { createId } from "../../cad/document/ids";
import { STEP_IMPORT_MAX_BYTES } from "../../cad/document/stepImportSource";
import { partitionStepImportSource } from "../../cad/document/partitionStepImportSource";
import { validateDocument } from "../../cad/document/validate";
import { stableBodyIdForFeature } from "../../cad/features/featureGraph";
import { previewModeling } from "../../cad/worker/extrudePreviewClient";
import { beginFileJob, fileJobCurrent, finishFileJob, useFileJobs } from "../../persistence/fileJobs";
import { serializeProject } from "../../persistence/exportProject";
import { PROJECT_IMPORT_LIMITS } from "../../persistence/importSafety";
import { useCadStore, type CadStore } from "../../state/useCadStore";
import { assertNativeSolidPreview } from "./modelingDraftCommand";
import { canApplyStepImport, canOpenStepImport, consumeStepImportPreview, issueStepImportPreview, stepImportFrameCurrent } from "./stepImportAvailability";
import { stepImportSourceMatches, useStepImport, type StepImportFrame, type StepImportPreview } from "./stepImportState";

let activeImport: AbortController | undefined;

export function stepImportCurrent(frame: StepImportFrame, state = useCadStore.getState()) {
  return stepImportFrameCurrent(frame, state, Boolean(activeImport && fileJobCurrent(activeImport)));
}

export async function beginStepImport(file: File | undefined, expected: CadStore) {
  const state = useCadStore.getState();
  if (state.history.present !== expected.history.present || state.documentSession !== expected.documentSession ||
      state.rebuild.result !== expected.rebuild.result)
    throw new Error("Project changed before starting STEP import. Open the tool again.");
  if (!canOpenStepImport(state)) throw new Error(state.rebuild.result?.stepImportDiagnostic ??
    "Wait for a current native rebuild and finish other tasks before importing STEP.");
  useStepImport.setState({
    frame: { source: state.history.present, sourceResult: state.rebuild.result, session: state.documentSession, busy: false },
  });
  if (file) await readStepImport(file);
}

export function cancelStepImport() {
  const controller = activeImport;
  activeImport = undefined;
  useStepImport.setState({ frame: undefined });
  if (controller && fileJobCurrent(controller)) useFileJobs.getState().cancel();
  controller?.abort();
}

useCadStore.subscribe(state => {
  const frame = useStepImport.getState().frame;
  if (frame && !stepImportSourceMatches(frame, state)) cancelStepImport();
});

export async function readStepImport(file: File) {
  const frame = useStepImport.getState().frame;
  if (!frame || frame.busy || !stepImportCurrent(frame)) throw new Error("Open a current STEP import task first.");
  const name = file.name.replace(/\.(step|stp)$/i, "").replace(/[\u0000-\u001f\u007f/\\]/g, " ").trim().slice(0, 120) || "Imported solid";
  const running: StepImportFrame = { ...frame, busy: true, error: undefined, preview: undefined };
  useStepImport.setState({ frame: running });
  const controller = beginFileJob("Validating STEP geometry…");
  activeImport = controller;
  let finished: StepImportFrame = { ...running, busy: false };
  try {
    if (file.size > STEP_IMPORT_MAX_BYTES) throw new Error("STEP source exceeds the 512 KiB import limit. Export fewer or simpler solids.");
    const source = await file.text();
    if (!stepImportCurrent(running) || controller.signal.aborted) throw new Error("STEP import was canceled or became stale.");
    const sources = partitionStepImportSource(source);
    const parts: StepImportPreview["parts"] = [];
    let candidate = frame.source;
    for (const [index, stepSource] of sources.entries()) {
      const suffix = sources.length > 1 ? ` · solid ${index + 1}` : "";
      const partName = name.slice(0, 120 - suffix.length) + suffix;
      const { document, component } = addComponent(candidate, partName);
      const featureId = createId("feature");
      candidate = upsertFeature(document, {
        type: "stepImport", operation: "newBody", id: featureId,
        componentId: component.id, name: partName, stepSource,
      });
      parts.push({ name: partName, componentId: component.id, bodyId: stableBodyIdForFeature(featureId) });
    }
    const issue = validateDocument(candidate)[0];
    if (issue) throw new Error(issue.message);
    if (new TextEncoder().encode(serializeProject(candidate)).byteLength > PROJECT_IMPORT_LIMITS.maxBytes)
      throw new Error("This import would exceed the editable project file size limit.");
    const result = await previewModeling(candidate, controller.signal);
    if (!stepImportCurrent(running) || controller.signal.aborted) throw new Error("STEP import was canceled or became stale.");
    assertNativeSolidPreview(result, candidate.id);
    for (const part of parts) {
      const mesh = result.meshes.find(item => item.bodyId === part.bodyId);
      const proof = mesh?.geometryAssertions;
      if (mesh?.kernelOperation !== "stepImport" || proof?.solidCount !== 1 ||
          !Number.isFinite(proof.volume) ||
          !Number.isFinite(proof.surfaceArea) || proof.surfaceArea <= 0)
        throw new Error(`${part.name} did not produce a validated native solid.`);
    }
    const preview = { document: candidate, result, parts };
    issueStepImportPreview(preview);
    finished = { ...finished, preview };
  } catch (failure) {
    const error = failure instanceof Error ? failure.message : "STEP source could not be read.";
    finished = { ...finished, error };
    throw new Error(error);
  } finally {
    finishFileJob(controller);
    if (activeImport === controller) activeImport = undefined;
    if (useStepImport.getState().frame === running)
      useStepImport.setState({ frame: finished });
  }
}

export function applyStepImport(expected: StepImportFrame | undefined) {
  const state = useCadStore.getState();
  const frame = useStepImport.getState().frame;
  if (!frame?.preview || frame !== expected || !canApplyStepImport(state))
    throw new Error("Wait for a current validated STEP preview.");
  const { document, parts: [first] } = frame.preview;
  state.updateDocument(current => current === frame.source ? document : current);
  if (useCadStore.getState().history.present === frame.source)
    throw new Error("STEP geometry could not be added. Review project diagnostics.");
  consumeStepImportPreview(frame.preview);
  cancelStepImport();
  useCadStore.getState().activateComponent(first.componentId);
  useCadStore.getState().select({ kind: "body", id: first.bodyId, documentId: document.id });
}
