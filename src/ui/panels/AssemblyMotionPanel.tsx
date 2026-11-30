import { bodyComponentId } from "../../cad/document/components";
import { useEffect, useMemo, useRef, useState } from "react";
import { leadJointMotion, matchingLeadJointFeatures, withJointMotion, withoutAssemblyJoint } from "../../cad/document/assemblyJoints";
import { leadScrewDimensions } from "../../cad/hardware/leadScrewSettings";
import { useCadStore } from "../../state/useCadStore";
import { ModalDialog } from "../ModalDialog";
import { ComponentPlacementControls } from "../../viewer/ComponentPlacementControls";
import { applyAssemblyPreview, cancelComponentPlacement, isCurrentComponentPlacement, previewAssemblyDocument, sampleAssemblyTravel, type AssemblyPoseSample, type ComponentPlacementFrame, type ComponentPlacementPreview } from "../commands/componentPlacementCommand";
import { CommitInput } from "./CommitInput";
export function AssemblyMotionPanel({ frame }: { frame: ComponentPlacementFrame }) {
  if (!frame.document.assemblyJoints?.length) return null;
  return <AssemblyMotionDraft key={frame.document.updatedAt} frame={frame} />;
}
function AssemblyMotionDraft({ frame }: { frame: ComponentPlacementFrame }) {
  const document = useCadStore(state => state.history.present), rebuild = useCadStore(state => state.rebuild), fileBusy = useCadStore(state => state.fileBusy), session = useCadStore(state => state.documentSession), activeComponentId = useCadStore(state => state.activeComponentId);
  const [id, setId] = useState(frame.document.assemblyJoints![0].id);
  const joint = frame.document.assemblyJoints!.find(item => item.id === id) ?? frame.document.assemblyJoints![0];
  const [value, setValue] = useState(joint.value), [detach, setDetach] = useState(false), [error, setError] = useState("");
  const [preview, setPreview] = useState<ComponentPlacementPreview>(), [busy, setBusy] = useState(false);
  const scanRequest = useRef<AbortController | undefined>(undefined);
  const [scan, setScan] = useState<{ candidate: ComponentPlacementPreview; samples?: AssemblyPoseSample[]; error?: string }>();
  const dimensions = useMemo(() => {
    if (joint.type !== "screw" || !frame.result.parameterValues) return;
    const { screw, nut } = matchingLeadJointFeatures(frame.document, joint);
    return leadScrewDimensions(screw, nut, frame.result.parameterValues);
  }, [frame, joint]);
  const range = dimensions ? leadJointMotion(dimensions, 0) : joint;
  const minimum = Math.max(range.minimum, joint.minimum), maximum = Math.min(range.maximum, joint.maximum);
  const unit = joint.type === "slider" ? "mm" : "deg";
  const candidate = useMemo(() => {
    if (detach) return withoutAssemblyJoint(frame.document, joint, frame.result.componentPlacements);
    return withJointMotion(frame.document, id, value);
  }, [frame, id, joint, value, detach]);
  const current = isCurrentComponentPlacement(frame);
  useEffect(() => { if (!isCurrentComponentPlacement(frame)) cancelComponentPlacement(); }, [frame, document, rebuild, fileBusy, session, activeComponentId]);
  useEffect(() => {
    setPreview(undefined); setError(""); setBusy(true); const controller = new AbortController();
    const timer = window.setTimeout(() => void previewAssemblyDocument(frame, candidate, controller.signal).then(result => { if (!controller.signal.aborted) setPreview(result); }).catch(failure => { if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : String(failure)); }).finally(() => { if (!controller.signal.aborted) setBusy(false); }), 150);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [frame, candidate]);
  useEffect(() => () => { scanRequest.current?.abort(); scanRequest.current = undefined; }, [candidate, frame]);
  const shown = preview?.document === candidate ? preview : undefined;
  const report = shown && scan?.candidate === shown ? scan : undefined;
  const scanning = Boolean(report && !report.samples && !report.error);
  const checkTravel = () => {
    if (!shown || scanning || detach) return;
    scanRequest.current?.abort();
    const controller = new AbortController();
    scanRequest.current = controller;
    setScan({ candidate: shown });
    void sampleAssemblyTravel(shown, id, controller.signal).then(samples => {
      if (!controller.signal.aborted && isCurrentComponentPlacement(frame)) setScan({ candidate: shown, samples });
    }).catch((failure: unknown) => {
      if (!controller.signal.aborted && isCurrentComponentPlacement(frame)) setScan({ candidate: shown, error: failure instanceof Error ? failure.message : String(failure) });
    }).finally(() => { if (scanRequest.current === controller) scanRequest.current = undefined; });
  };
  const result = shown?.result ?? frame.result, placed = result.componentPlacements?.[joint.childComponentId] ?? frame.placement;
  const bodyIds = frame.result.meshes.filter(mesh => bodyComponentId(frame.document, mesh.bodyId) === joint.childComponentId).map(mesh => mesh.bodyId);
  return <ModalDialog label="Assembly motion" className="file-dialog model-dialog extrude-dialog" onDismiss={cancelComponentPlacement}><section aria-label="Assembly joint controls">
    <h3>Assembly motion</h3>
    <label>Joint<select value={id} onChange={event => { const next = frame.document.assemblyJoints!.find(item => item.id === event.target.value)!; setId(next.id); setValue(next.value); setDetach(false); }}>{frame.document.assemblyJoints!.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
    <p>{frame.document.components[joint.childComponentId].name} follows {frame.document.components[joint.parentComponentId].name} · {joint.type}</p>
    {joint.type !== "rigid" ? <fieldset disabled={detach}>
      <legend>{joint.type === "screw" ? "Screw angle" : "Joint position"}</legend>
      <label>Motion ({unit})<input type="range" min={minimum} max={maximum} step="any" value={value} onChange={event => setValue(Number(event.target.value))} /></label>
      <label>Exact motion<CommitInput value={String(value)} onCommit={text => { const next = text.trim() ? Number(text) : NaN; if (!Number.isFinite(next) || next < minimum || next > maximum) { setError(`Enter motion between ${minimum} and ${maximum}.`); return; } setValue(next); setError(""); }} /></label>
      {dimensions ? <p>Lead {dimensions.lead.toFixed(3)} mm per turn · {dimensions.hand === 1 ? "right-hand" : "left-hand"} · nut travel {(leadJointMotion(dimensions, value).offset - leadJointMotion(dimensions, 0).offset).toFixed(3)} mm from zero.</p> : null}
    </fieldset> : <p>Rigid joint has no relative motion.</p>}
    <label><input type="checkbox" checked={detach} onChange={event => setDetach(event.target.checked)} />Detach joint and keep current position</label>
    <ComponentPlacementControls meshes={result.meshes} meshPlacement={placed} placement={placed} bodyIds={bodyIds} disabled onChange={() => {}} onDragging={() => {}} />
    <p role="status">{busy ? "Checking native motion and collisions…" : shown ? shown.result.assemblyCollisionStatus === "incomplete" ? `Collision analysis incomplete for this pose. ${shown.result.assemblyCollisions?.length ?? 0} confirmed native collision pairs.` : `${shown.result.assemblyCollisions?.length ?? 0} native collision pairs. Colliding bodies are orange.` : "Waiting for native preview."}</p>
    {error ? <p role="alert">{error}</p> : null}
    {joint.type !== "rigid" && !detach ? <section aria-label="Travel interference check">
      <button type="button" disabled={!current || !shown || scanning || Boolean(error) || value === joint.value} onClick={checkTravel}>Check travel</button>
      <div aria-live="polite">
        {scanning ? <p>Checking five positions…</p> : null}
        {report?.error ? <p>{report.error}</p> : null}
        {report?.samples ? <ul>{report.samples.map((sample, index) => <li key={index}>{Number(sample.value.toFixed(6))} {unit} · {sample.pairs.length} confirmed collision pairs{sample.complete ? "" : " · analysis incomplete"}</li>)}</ul> : null}
      </div>
      <p>Checks five discrete positions from the saved angle or distance to the preview. Interference can occur between samples.</p>
    </section> : null}
    <button type="button" disabled={!current || busy || !shown || scanning || Boolean(error) || (!detach && value === joint.value)} onClick={() => { if (shown) try { applyAssemblyPreview(shown); } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); } }}>Apply joint motion</button>
    <button type="button" onClick={cancelComponentPlacement}>Cancel motion</button>
    {joint.type === "hinge" ? <p>Hinges rotate about the selected parent face origin and normal.</p> : null}
  </section></ModalDialog>;
}
