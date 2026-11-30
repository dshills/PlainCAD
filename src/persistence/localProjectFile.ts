import { PROJECT_IMPORT_LIMITS } from "./importSafety";

export type ProjectFileHandle = FileSystemFileHandle & {
  requestPermission(options: { mode: "readwrite" }): Promise<PermissionState>;
  createWritable(options: FileSystemCreateWritableOptions & { mode: "exclusive" }): Promise<FileSystemWritableFileStream>;
};

interface ProjectPickerOptions {
  types: { description: string; accept: Record<string, string[]> }[];
  excludeAcceptAllOption: boolean;
}

type ProjectPickerWindow = Window & {
  showOpenFilePicker?(options: ProjectPickerOptions): Promise<ProjectFileHandle[]>;
  showSaveFilePicker?(options: ProjectPickerOptions & { suggestedName: string }): Promise<ProjectFileHandle>;
};

const pickerOptions = {
  types: [{ description: "PlainCAD project", accept: { "application/json": [".pcaddoc", ".json"] } }],
  excludeAcceptAllOption: true,
};

export interface LocalProjectFile {
  handle: ProjectFileHandle;
  fingerprint: string;
}

export function projectFilePickers(): ProjectPickerWindow | undefined {
  return typeof window !== "undefined" && window.isSecureContext && window.crypto?.subtle
    ? window as ProjectPickerWindow : undefined;
}

export function pickProjectToOpen(): Promise<ProjectFileHandle[]> | undefined {
  return projectFilePickers()?.showOpenFilePicker?.(pickerOptions);
}

export function pickProjectToSave(suggestedName: string): Promise<ProjectFileHandle> | undefined {
  return projectFilePickers()?.showSaveFilePicker?.({ ...pickerOptions, suggestedName });
}

export async function fingerprintProjectFile(file: File): Promise<string> {
  if (file.size > PROJECT_IMPORT_LIMITS.maxBytes)
    throw new Error("The local project file exceeds the size limit. Choose a different file with Save As.");
  return fingerprint(await file.arrayBuffer());
}

async function fingerprint(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function writeProjectFile(
  handle: ProjectFileHandle,
  bytes: ArrayBuffer,
  previous: LocalProjectFile | undefined,
  current: () => boolean,
): Promise<LocalProjectFile> {
  if (bytes.byteLength > PROJECT_IMPORT_LIMITS.maxBytes)
    throw new Error("The project exceeds the size limit for reopening a local file.");
  if (await handle.requestPermission({ mode: "readwrite" }) !== "granted")
    throw new Error(`Write access to ${handle.name} was not granted. Use Save As or Download editable copy.`);
  const next = await fingerprint(bytes);
  const expected = previous && await handle.isSameEntry(previous.handle)
    ? previous.fingerprint : await fingerprintProjectFile(await handle.getFile());
  const checkCurrent = () => {
    if (!current()) throw new Error("Project changed while saving. Save the current project again.");
  };
  const checkDisk = async () => {
    if (await fingerprintProjectFile(await handle.getFile()) !== expected)
      throw new Error(`${handle.name} changed outside PlainCAD. Reopen it or use Save As to choose a different file.`);
    checkCurrent();
  };
  await checkDisk();
  const writer = await handle.createWritable({ mode: "exclusive" });
  try {
    checkCurrent();
    await writer.write(bytes);
    await checkDisk();
    await writer.close();
  } catch (error) {
    try { await writer.abort(); } catch { /* Preserve the original error even if the temporary stream closed. */ }
    throw error;
  }
  return { handle, fingerprint: next };
}
