import { operationDraftBusy } from "./operationDropCommand";
import { create } from "zustand";
import { createEmptyDocument } from "../../cad/document/CadDocument";
import type { CadDocument } from "../../cad/document/schema";
import { useCadStore, type CadStore } from "../../state/useCadStore";
import { saveRecovery } from "../../persistence/autosave";
import { importProjectFile } from "../../persistence/importProject";
import { fingerprintProjectFile, pickProjectToOpen, type LocalProjectFile } from "../../persistence/localProjectFile";
import { currentProjectFile, isFilePickerCancellation, markOpenedProject, persistEditableProject } from "./projectFileCommand";
import {
  beginFileJob,
  fileJobCurrent,
  finishFileJob,
  useFileJobs,
} from "../../persistence/fileJobs";
import { useSketchCanvas } from "./sketchCanvasCommand";
import { useExtrudeDraft } from "./extrudeCommand";
import { useHoleDraft } from "./holeCommand";
import { useModelingDraft } from "./modelingDraftCommand";
import { useProjectWorkflow } from "./projectWorkflowCommand";
import { useGuidedHole } from "./guidedHoleCommand";

type ProjectFileSource = "file" | "gallery-example";

interface PendingProjectDrop {
  document: CadDocument;
  previous: CadDocument;
  session: number;
  filename: string;
  source: ProjectFileSource;
  localFile?: LocalProjectFile;
}
export const useProjectDrop = create<{
  pending?: PendingProjectDrop;
  saving: boolean;
}>(() => ({ saving: false }));

function openReplacement(document: CadDocument, source: ProjectFileSource, localFile?: LocalProjectFile) {
  const previous = useCadStore.getState();
  previous.setDocument(document);
  const current = useCadStore.getState();
  if ((source === "gallery-example" || localFile) && previous.documentSession !== current.documentSession)
    markOpenedProject(current, localFile);
}

function activeModelingTask() {
  return Boolean(
    operationDraftBusy() ||
    useSketchCanvas.getState().active ||
    useExtrudeDraft.getState().draft ||
    useHoleDraft.getState().draft ||
    useModelingDraft.getState().draft ||
    useProjectWorkflow.getState().active ||
    useGuidedHole.getState().draft,
  );
}
export function projectDropBlockedReason(): string | undefined {
  if (useCadStore.getState().fileBusy)
    return "Wait for the current file operation before opening a dropped project.";
  if (useProjectDrop.getState().pending)
    return "Finish the current project replacement first.";
  if (activeModelingTask())
    return "Finish or cancel the current modeling task before opening a dropped project.";
}

export function isCurrentProjectDrop(
  pending: PendingProjectDrop,
  state: CadStore = useCadStore.getState(),
) {
  return (
    state.history.present === pending.previous &&
    state.documentSession === pending.session &&
    !state.fileBusy &&
    !activeModelingTask()
  );
}

export async function prepareProjectDrop(file?: File, source: ProjectFileSource = "file") {
  const state = useCadStore.getState();
  const blocked = projectDropBlockedReason();
  if (blocked) {
    state.setFileError(blocked);
    return;
  }
  const previous = state.history.present,
    session = state.documentSession;
  const controller = beginFileJob(file ? "Validating dropped project…" : "Opening local project…");
  state.setFileError(undefined);
  try {
    let localFile: LocalProjectFile | undefined;
    if (!file) {
      const handles = await pickProjectToOpen()?.catch(error => {
        if (isFilePickerCancellation(error)) return [];
        throw error;
      });
      if (!fileJobCurrent(controller) || !handles?.length) return;
      const [handle] = handles;
      file = await handle.getFile();
      localFile = { handle, fingerprint: await fingerprintProjectFile(file) };
    }
    if (!/\.(pcaddoc|json)$/i.test(file.name))
      throw new Error("Choose one .pcaddoc or .json project file. Other file formats cannot be opened.");
    const document = await importProjectFile(
      file,
      controller.signal,
      (message) => {
        if (fileJobCurrent(controller)) useFileJobs.setState({ message });
      },
    );
    if (!fileJobCurrent(controller)) return;
    const current = useCadStore.getState();
    if (
      current.history.present !== previous ||
      current.documentSession !== session ||
      activeModelingTask()
    )
      throw new Error(
        "Project changed while validating the file. Open it again.",
      );
    // Keep the existing protection for work that did not come from a built-in
    // example, including nonempty templates and recovery copies.
    const comparable = (document: CadDocument) => {
      const {
        id: _id,
        createdAt: _createdAt,
        updatedAt: _updatedAt,
        rootComponentId: _root,
        components,
        ...data
      } = document;
      return {
        ...data,
        components: Object.values(components).map(
          ({ id: _componentId, ...component }) => component,
        ),
      };
    };
    const hasWork =
      current.history.past.length > 0 ||
      JSON.stringify(comparable(previous)) !==
        JSON.stringify(comparable(createEmptyDocument()));
    const clean = currentProjectFile(current)?.document === previous;
    if (hasWork && !clean)
      useProjectDrop.setState({
        pending: { document, previous, session, filename: file.name, source, localFile },
      });
    else openReplacement(document, source, localFile);
  } catch (error) {
    if (fileJobCurrent(controller))
      state.setFileError(
        error instanceof Error
          ? error.message
          : "Dropped project could not be opened.",
      );
  } finally {
    finishFileJob(controller);
  }
}

export function cancelProjectDrop() {
  if (useProjectDrop.getState().saving) return;
  useProjectDrop.setState({ pending: undefined });
}

export function replaceWithDroppedProject() {
  const pending = useProjectDrop.getState().pending;
  if (!pending) return;
  if (!isCurrentProjectDrop(pending)) {
    useCadStore
      .getState()
      .setFileError(
        "Project changed after the dropped file was validated. Keep the current project and drop the file again.",
      );
    return;
  }
  openReplacement(pending.document, pending.source, pending.localFile);
  useProjectDrop.setState({ pending: undefined });
}

/** The current file must save or its portable download start before replacement. */
export async function saveAndReplaceDroppedProject() {
  const pending = useProjectDrop.getState().pending;
  if (!pending || useProjectDrop.getState().saving) return;
  const state = useCadStore.getState();
  if (!isCurrentProjectDrop(pending)) {
    state.setFileError(
      "Project changed after validation. Keep it and drop the file again.",
    );
    return;
  }
  let controller: AbortController | undefined;
  try {
    useProjectDrop.setState({ saving: true });
    const job = beginFileJob("Saving current project before replacement…");
    controller = job;
    state.setFileError(undefined);
    await persistEditableProject(state, "save", () => {
      const live = useCadStore.getState();
      return fileJobCurrent(job) && useProjectDrop.getState().pending === pending &&
        live.documentSession === pending.session && live.history.present === pending.previous;
    });
    await saveRecovery(pending.previous, true);
    const savedFile = currentProjectFile(state)?.file;
    const reopenedSameFile = pending.localFile && savedFile && await savedFile.handle.isSameEntry(pending.localFile.handle);
    if (!fileJobCurrent(controller)) {
      state.setFileError(
        "Saving was interrupted. The current project has not been replaced.",
      );
      return;
    }
    finishFileJob(controller);
    controller = undefined;
    if (
      useProjectDrop.getState().pending !== pending ||
      !isCurrentProjectDrop(pending)
    )
      throw new Error(
        "Project changed while saving. Keep the current project and drop the file again.",
      );
    // The earlier import snapshot predates the write to the same file.
    if (reopenedSameFile) useProjectDrop.setState({ pending: undefined });
    else replaceWithDroppedProject();
  } catch (error) {
    state.setFileError(
      error instanceof Error
        ? error.message
        : "The current project could not be saved. It has not been replaced.",
    );
  } finally {
    if (controller) finishFileJob(controller);
    useProjectDrop.setState({ saving: false });
  }
}
