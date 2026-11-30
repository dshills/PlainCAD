import { useCadStore } from "../../state/useCadStore";
import { useProjectFile } from "../commands/projectFileCommand";

export function ProjectFileStatus() {
  const document = useCadStore(state => state.history.present);
  const session = useCadStore(state => state.documentSession);
  const baseline = useProjectFile(state => state.baseline?.session === session ? state.baseline : undefined);
  if (!baseline?.file) return null;
  const status = `${baseline.file.handle.name} · ${baseline.document === document ? "Saved" : "Unsaved changes"}`;
  return <span className="project-file-status" role="status" title={status}>{status}</span>;
}
