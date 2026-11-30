import { useCadStore } from "../../state/useCadStore";
import { ExtrudePreview } from "../../viewer/ExtrudePreview";
import { ModalDialog } from "../ModalDialog";
import { runCommand } from "../commands/commandRegistry";
import { readStepImport, stepImportCurrent } from "../commands/stepImportCommand";
import { useStepImport } from "../commands/stepImportState";
import { useCommandEnablement } from "../commands/useCommandEnablement";

export function StepImportPanel() {
  const frame = useStepImport(state => state.frame);
  const current = useCadStore(state => Boolean(frame && stepImportCurrent(frame, state)));
  const { applyStepImport } = useCommandEnablement();
  if (!frame) return null;
  const preview = current ? frame.preview : undefined;
  const count = preview?.parts.length ?? 0;
  return <ModalDialog label="Import STEP" className="file-dialog model-dialog extrude-dialog" onDismiss={() => void runCommand("file.cancelStepImport")}>
    <h2>Import STEP</h2>
    <p>Add each solid as a separate component at its original position. STEP imports contain geometry only.</p>
    <label>STEP file<input type="file" accept=".step,.stp" disabled={frame.busy || !current} onChange={event => {
      const file = event.currentTarget.files?.[0];
      event.currentTarget.value = "";
      if (file) void readStepImport(file).catch(() => { /* The task reports the source error. */ });
    }} /></label>
    {preview ? <ExtrudePreview meshes={preview.result.meshes} label="Native STEP preview" /> : null}
    <p role="status">{frame.busy ? "Validating STEP geometry…" : preview
      ? count === 1 ? "Native solid ready." : `${count} native solids ready.`
      : "Choose a STEP file with one closed solid or independent solids from PlainCAD."}</p>
    {preview ? <ul aria-label="Imported solids">{preview.parts.map(part => {
      const volume = preview.result.meshes.find(mesh => mesh.bodyId === part.bodyId)?.geometryAssertions?.volume;
      return <li key={part.bodyId}>{part.name} · {volume?.toFixed(3)} mm³</li>;
    })}</ul> : null}
    {frame.error ? <p role="alert">{frame.error}</p> : null}
    <button type="button" disabled={!preview || !applyStepImport} onClick={() => void runCommand("file.applyStepImport")}>{count > 1 ? `Add ${count} STEP solids` : "Add STEP solid"}</button>
    <button type="button" onClick={() => void runCommand("file.cancelStepImport")}>Cancel STEP import</button>
  </ModalDialog>;
}
