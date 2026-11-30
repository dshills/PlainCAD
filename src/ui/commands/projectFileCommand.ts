import { create } from "zustand";
import type { CadDocument } from "../../cad/document/schema";
import { saveRecovery } from "../../persistence/autosave";
import { downloadProject, exportProject, projectFilename } from "../../persistence/exportProject";
import { beginFileJob, fileJobCurrent, finishFileJob } from "../../persistence/fileJobs";
import { pickProjectToSave, writeProjectFile, type LocalProjectFile } from "../../persistence/localProjectFile";
import { useCadStore, type CadStore } from "../../state/useCadStore";

interface ProjectFileBaseline {
  session: number;
  document: CadDocument;
  file?: LocalProjectFile;
}

export const useProjectFile = create<{ baseline?: ProjectFileBaseline }>(() => ({}));

export function markOpenedProject(state: CadStore, file?: LocalProjectFile) {
  useProjectFile.setState({ baseline: { session: state.documentSession, document: state.history.present, file } });
}

export function currentProjectFile(state: CadStore) {
  const baseline = useProjectFile.getState().baseline;
  return baseline?.session === state.documentSession ? baseline : undefined;
}

// Forget access to the previous project as soon as its session ends.
useCadStore.subscribe((state, previous) => {
  if (state.documentSession !== previous.documentSession) useProjectFile.setState({ baseline: undefined });
});

type SaveMode = "save" | "saveAs" | "download";

export async function persistEditableProject(state: CadStore, mode: SaveMode, current: () => boolean): Promise<string | undefined> {
  const document = state.history.present;
  const previous = currentProjectFile(state)?.file;
  const picker = mode === "saveAs" ? pickProjectToSave(projectFilename(document)) : undefined;
  const handle = picker ? await picker.catch(error => {
    if (isFilePickerCancellation(error)) return null;
    throw error;
  }) : mode === "save" ? previous?.handle : undefined;
  if (handle === null) return;
  if (!current()) throw new Error("Project changed while choosing where to save. Save the current project again.");
  if (!handle) {
    await downloadProject(document);
    return "Project download started";
  }
  const file = await writeProjectFile(handle, exportProject(document), previous, current);
  if (useCadStore.getState().documentSession === state.documentSession) {
    // If the project changed during the final disk commit, retain the baseline
    // for the bytes actually written so newer work stays visibly unsaved.
    useProjectFile.setState({ baseline: { session: state.documentSession, document, file } });
  }
  return `Saved ${handle.name}`;
}

export async function saveEditableProject(mode: SaveMode) {
  const state = useCadStore.getState();
  if (state.fileBusy) return;
  const document = state.history.present;
  const controller = beginFileJob("Saving editable project…");
  const current = () => {
    const live = useCadStore.getState();
    return fileJobCurrent(controller) && live.documentSession === state.documentSession && live.history.present === document;
  };
  state.setFileError(undefined);
  let outcome: string | undefined;
  try {
    outcome = await persistEditableProject(state, mode, current);
  } catch (error) {
    if (fileJobCurrent(controller))
      state.setFileError(error instanceof Error ? error.message : "Project save failed.");
  } finally {
    finishFileJob(controller);
  }
  if (!outcome) return;
  try {
    await saveRecovery(document, true);
    const live = useCadStore.getState();
    if (live.history.present === document && live.documentSession === state.documentSession && live.rebuild.status === "succeeded") {
      // A saved project never depends on its optional gallery cover.
      try {
        const { rememberGalleryProject } = await import("../../persistence/projectGallery");
        await rememberGalleryProject(document, live.rebuild.result);
      } catch { /* The editable project is already saved. */ }
    }
  } catch (error) {
    if (useCadStore.getState().documentSession === state.documentSession)
      state.setFileError(`${outcome}, but its recovery save marker could not be stored: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export function isFilePickerCancellation(error: unknown) {
  return error instanceof DOMException && error.name === "AbortError";
}
