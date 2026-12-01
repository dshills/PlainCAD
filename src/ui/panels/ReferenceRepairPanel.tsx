import { useMemo, useState } from "react";
import { repairReferenceOutlines } from "../../cad/features/referenceRepair";
import { invokeCommand } from "../../commands/registry";
import { ExtrudePreview, type PreviewOutline } from "../../viewer/ExtrudePreview";
import { ModalDialog } from "../ModalDialog";
import { useReferenceRepair, type ReferenceRepairContext, type ReferenceRepairFrame } from "../commands/referenceRepairState";

const originalColor = "#ef61bd";
const replacementColor = "#23d0e9";

export function ReferenceRepairPanel() {
  const { frame, context, error } = useReferenceRepair();
  if (!frame) return null;
  const close = () => invokeCommand("referenceRepair.cancel", "domain", [{}]);
  return <ModalDialog label="Repair model reference" className="file-dialog model-dialog extrude-dialog" onDismiss={close}>
    <h2>Repair model reference</h2>
    <p>{frame.target.name}</p>
    {context ? <RepairChoices frame={frame} context={context} /> :
      error ? <p role="alert">{error}</p> : <p role="status">Checking native geometry before this History step…</p>}
    <button type="button" onClick={close}>Cancel repair</button>
  </ModalDialog>;
}

function RepairChoices({ frame, context }: { frame: ReferenceRepairFrame; context: ReferenceRepairContext }) {
  const [localError, setLocalError] = useState<string>();
  const { ids, preview, busy, error } = useReferenceRepair();
  const shown = preview?.ids.every((id, index) => id === ids[index]) ? preview : undefined;
  const originalStatus = context.originals.length
    ? "Available original reference locations are highlighted in magenta."
    : "Original location unavailable. Choose a verified replacement from this History step.";
  const changed = ids.some((id, index) => id !== frame.target.references[index].id || frame.target.references[index].requiresReselection);
  const usable = ids.every(Boolean) && new Set(ids).size === ids.length && changed;
  const outlines = useMemo<PreviewOutline[]>(() => {
    const original = context.originals.map(outline => ({ ...outline, color: originalColor }));
    return [...original, ...ids.flatMap((id, index) => {
      const candidate = context.choices.find(item => item.id === id);
      if (!candidate || (id === frame.target.references[index].id && !frame.target.references[index].requiresReselection)) return [];
      try { return repairReferenceOutlines(candidate, context.prefix, context.result).map(outline => ({ ...outline, color: replacementColor })); }
      catch { return []; }
    })];
  }, [context, frame, ids]);
  const meshes = shown?.result.meshes ?? context.result.meshes;
  const run = async (command: "preview" | "apply") => {
    try {
      setLocalError(undefined);
      await invokeCommand(`referenceRepair.${command}`, "domain", [command === "preview" ? { ids } : {}]);
    } catch (cause) { setLocalError(cause instanceof Error ? cause.message : String(cause)); }
  };

  return <div className="extrude-dialog-layout">
    <div>
      <p>Choices were checked on native geometry immediately before this History step.</p>
      <p>{originalStatus}</p>
      {changed && ids.some(Boolean) ? <p>Replacement location is shown in cyan when available.</p> : null}
      {!context.choices.length ? <p>No supported native replacement exists at this step. Repair the upstream geometry first.</p> : null}
      {frame.target.references.map((reference, index) =>
        <label key={reference.label}>
          {reference.label}
          <select value={ids[index]} onChange={event => {
            const id = event.target.value;
            try {
              setLocalError(undefined);
              invokeCommand("referenceRepair.select", "domain", [{ ids: ids.map((value, item) => item === index ? id : value) }]);
            } catch (cause) { setLocalError(cause instanceof Error ? cause.message : String(cause)); }
          }} disabled={busy || !context.choices.length}>
            <option value="">Choose a verified {reference.kind}</option>
            {context.choices.map(candidate => <option key={candidate.id} value={candidate.id}>{candidate.label}</option>)}
          </select>
        </label>
      )}
      <button type="button" disabled={!usable || busy} onClick={() => void run("preview")}>Preview repair and downstream geometry</button>
      <button type="button" disabled={!shown || busy} onClick={() => void run("apply")}>Apply reference repair</button>
      {localError || error ? <p role="alert">{localError ?? error}</p> : null}
    </div>
    <div>
      <ExtrudePreview meshes={meshes} outlines={outlines} label="Native reference repair preview" />
      <p role="status" className={shown ? "preview-ready" : "preview-pending"}>
        {busy ? "Rebuilding downstream geometry…" : shown ?
          `Native repair preview ready · ${shown.result.meshes.length} bodies · ${shown.result.meshes.reduce((total, mesh) => total + (mesh.geometryAssertions?.volume ?? 0), 0).toFixed(3)} mm³` :
          "Geometry at the reference’s History step"}
      </p>
    </div>
  </div>;
}
