import { useEffect } from "react";
import { useShallow } from "zustand/react/shallow";
import { bodyDisplayNames } from "../../cad/document/bodyDisplayNames";
import { useCadStore } from "../../state/useCadStore";
import { useViewerState } from "../../state/viewerState";
import { cancelCombine, changeCombine, combineBodies, currentCombine, pickCombineBody, previewCombine } from "../commands/combineCommand";
import { useCombine } from "../commands/interactionDraftState";
import "./SketchSolidHandoffPanel.css";
import "./CombinePanel.css";

export function CombinePanel() {
  const frame = useCombine(state => state.frame);
  const current = useCadStore(state => Boolean(frame && currentCombine(frame, state)));
  useViewerState(useShallow(state => [state.session, state.hiddenBodyIds, state.hiddenComponentIds, state.presentationMode]));
  useEffect(() => { if (frame && !current) cancelCombine(); }, [frame, current]);
  if (!frame || !current) return null;
  const bodies = combineBodies(), names = bodyDisplayNames(frame.document, bodies);
  const complete = bodies.some(body => body.id === frame.targetBodyId) && bodies.some(body => body.id === frame.toolBodyId);
  return <section className="sketch-solid-handoff" aria-label="Combine solids">
    <h2>Combine solids</h2>
    <p role="status">{complete ? "Target and tool selected. Preview the native result." :
      `Click the ${frame.pick === "targetBodyId" ? "target" : "tool"} in the viewport or choose from the lists.`}</p>
    <div className="combine-controls">
      <button type="button" aria-pressed={frame.pick === "targetBodyId"} onClick={() => changeCombine({ pick: "targetBodyId" })}>Pick target</button>
      <label>Target body <select value={frame.targetBodyId ?? ""} onChange={event => pickCombineBody(event.target.value, "targetBodyId")}>
        <option value="">Choose target</option>
        {bodies.filter(body => body.id !== frame.toolBodyId).map(body => <option value={body.id} key={body.id}>{names[body.id]}</option>)}
      </select></label>
      <button type="button" aria-pressed={frame.pick === "toolBodyId"} onClick={() => changeCombine({ pick: "toolBodyId" })}>Pick tool</button>
      <label>Tool body <select value={frame.toolBodyId ?? ""} onChange={event => pickCombineBody(event.target.value, "toolBodyId")}>
        <option value="">Choose tool</option>
        {bodies.filter(body => body.id !== frame.targetBodyId).map(body => <option value={body.id} key={body.id}>{names[body.id]}</option>)}
      </select></label>
      <label>Operation <select value={frame.operation} onChange={event => changeCombine({ operation: event.target.value === "join" ? "join" : "cut" })}>
        <option value="cut">Cut</option><option value="join">Join</option>
      </select></label>
      <label><input type="checkbox" checked={frame.keepTool} onChange={event => changeCombine({ keepTool: event.target.checked })} /> Keep tool body</label>
    </div>
    {frame.error ? <p role="alert">{frame.error}</p> : null}
    <div className="sketch-solid-actions">
      <button type="button" onClick={cancelCombine}>Cancel</button>
      <button type="button" disabled={!complete} onClick={() => void previewCombine()}>Preview Combine</button>
    </div>
  </section>;
}
