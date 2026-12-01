import { useEffect } from "react";
import { useShallow } from "zustand/react/shallow";
import { bodyDisplayNames } from "../../cad/document/bodyDisplayNames";
import { useCadStore } from "../../state/useCadStore";
import { useViewerState } from "../../state/viewerState";
import { useSplitBody } from "../commands/interactionDraftState";
import { cancelSplitBody, changeSplitBody, currentSplitBody, pickSplitBody, pickSplitPlane,
  previewSplitBody, splitBodies, splitPlaneChoices } from "../commands/splitBodyCommand";
import "./SketchSolidHandoffPanel.css";
import "./CombinePanel.css";

export function SplitBodyPanel() {
  const frame = useSplitBody(state => state.frame);
  const current = useCadStore(state => Boolean(frame && currentSplitBody(frame, state)));
  useViewerState(useShallow(state => [state.session, state.hiddenBodyIds, state.hiddenComponentIds, state.presentationMode]));
  useEffect(() => { if (frame && !current) cancelSplitBody(); }, [frame, current]);
  if (!frame || !current) return null;
  const bodies = splitBodies(), names = bodyDisplayNames(frame.document, bodies);
  const choices = splitPlaneChoices(frame);
  const complete = bodies.some(body => body.id === frame.targetBodyId) && choices.some(choice => choice.id === frame.planeChoice);
  return <section className="sketch-solid-handoff" aria-label="Split Body">
    <h2>Split Body</h2>
    <p role="status">{frame.pick === "body" ? "Pick a body in the viewport or from the list." :
      "Pick a shown plane in the viewport or from the list."}</p>
    <div className="combine-controls">
      <button type="button" aria-pressed={frame.pick === "body"} onClick={() => changeSplitBody({ pick: "body" })}>Pick split body</button>
      <label>Split target <select value={frame.targetBodyId ?? ""} onChange={event => pickSplitBody(event.target.value)}>
        <option value="">Choose body</option>
        {bodies.map(body => <option value={body.id} key={body.id}>{names[body.id]}</option>)}
      </select></label>
      <button type="button" disabled={!frame.targetBodyId} aria-pressed={frame.pick === "plane"} onClick={() => changeSplitBody({ pick: "plane" })}>Pick split plane</button>
      <label>Split plane <select disabled={!frame.targetBodyId} value={frame.planeChoice ?? ""} onChange={event => pickSplitPlane(event.target.value)}>
        <option value="">Choose plane</option>
        {choices.map(choice => <option value={choice.id} key={choice.id}>{choice.label}</option>)}
      </select></label>
      <label>Origin plane offset <input value={frame.offset} maxLength={2000}
        onChange={event => changeSplitBody({ offset: event.target.value })} /></label>
    </div>
    {frame.error ? <p role="alert">{frame.error}</p> : null}
    {frame.targetBodyId && !choices.some(choice => choice.plane.type === "origin") ?
      <p role="alert">Enter a valid origin offset length or choose a sketch plane.</p> : null}
    <div className="sketch-solid-actions">
      <button type="button" onClick={cancelSplitBody}>Cancel</button>
      <button type="button" disabled={!complete} onClick={() => void previewSplitBody()}>Preview both halves</button>
    </div>
  </section>;
}
