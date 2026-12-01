import { useState } from "react";
import { executeCommand, isRegisteredCommandAvailable } from "../../commands/registry";
import type { CadCommandArguments } from "../../commands/cadCommandTypes";
import { sketchComponentId } from "../../cad/document/components";
import type { ExpressionRef, Sketch } from "../../cad/document/schema";
import type { SketchProfile } from "../../cad/sketch/profileDetection";
import { MAX_LOFT_SECTIONS } from "../../cad/document/loftSections";
import { circularSection, connectedSweepPath, rectangularSection } from "../../cad/features/profileSolids";
import { useCadStore } from "../../state/useCadStore";
import { useCommandPlan } from "../../state/commandPlanState";
import { useCommandEnablement } from "../commands/useCommandEnablement";
import { AuthoredUnitsNote } from "./AuthoredUnitsNote";

const originSketch = (sketch: Sketch) => !sketch.projections?.length && (sketch.plane.type === "origin" ||
  (sketch.plane.type === "offset" && typeof sketch.plane.base === "string"));
type ProfileOperation = "sweep" | "loft" | "circleLoft";
type SectionChoice = { sketchId: string; profileId: string };
const eligibleProfile = (profile: SketchProfile, mode: ProfileOperation) =>
  mode === "loft" ? Boolean(rectangularSection(profile)) : circularSection(profile);

export function ProfileSolidsPanel({ sketch }: { sketch: Sketch }) {
  const document = useCadStore(state => state.history.present);
  const rebuild = useCadStore(state => state.rebuild);
  const enabled = useCommandEnablement();
  const planning = useCommandPlan(state => Boolean(state.frame));
  const [mode, setMode] = useState<ProfileOperation>("sweep");
  const [rows, setRows] = useState<SectionChoice[]>([]);
  const [sourceId, setSourceId] = useState("");
  const [secondId, setSecondId] = useState("");
  const [selected, setSelected] = useState("");
  const [followPath, setFollowPath] = useState(false);
  const [hollow, setHollow] = useState(false);
  const [wall, setWall] = useState("1mm");
  const [error, setError] = useState("");
  const result = rebuild.status === "succeeded" && rebuild.result?.success && rebuild.result.documentId === document.id ? rebuild.result : undefined;
  const profiles = (result?.profiles?.[sketch.id] ?? []).filter(profile => eligibleProfile(profile, mode));
  const owner = sketchComponentId(document, sketch.id);
  const secondSketches = Object.values(document.sketches).filter(candidate => candidate.id !== sketch.id && originSketch(candidate) &&
    sketchComponentId(document, candidate.id) === owner && (mode === "sweep" ?
      Object.values(candidate.entities).some(entity => entity.type === "line" || entity.type === "arc") :
      result?.profiles?.[candidate.id]?.some(profile => eligibleProfile(profile, mode))));
  const second = secondSketches.find(candidate => candidate.id === secondId) ?? (secondSketches.length === 1 ? secondSketches[0] : undefined);
  const sources = mode === "sweep" ? Object.values(second?.entities ?? {}).filter(entity => entity.type === "line" || entity.type === "arc")
    .map((entity, index) => ({ id: entity.id, title: `${entity.type === "line" ? "Line" : "Arc"} ${index + 1}` })) :
    (result?.profiles?.[second?.id ?? ""] ?? []).filter(profile => eligibleProfile(profile, mode))
      .map((profile, index) => ({ id: profile.id, title: `${mode === "loft" ? "Rectangle" : "Circle"} ${index + 1}` }));
  const circularProfiles = (sketchId: string) => (result?.profiles?.[sketchId] ?? []).filter(circularSection);
  const middle = rows.map(row => {
    const profiles = circularProfiles(row.sketchId);
    return { ...row, profileId: profiles.find(profile => profile.id === row.profileId)?.id ??
      (profiles.length === 1 ? profiles[0].id : "") };
  });
  const middleReady = middle.every(row => row.sketchId && row.profileId && row.sketchId !== second?.id &&
    secondSketches.some(candidate => candidate.id === row.sketchId));
  const replaceRow = (index: number, row: SectionChoice) => {
    setRows(current => current.map((choice, position) => position === index ? row : choice));
    setError("");
  };
  const profileId = profiles.find(option => option.id === sourceId)?.id ?? (profiles.length === 1 ? profiles[0].id : undefined);
  const reference = sources.find(option => option.id === selected)?.id ?? (sources.length === 1 ? sources[0].id : undefined);
  const canFollowPath = sources.length > 1 && result?.sweepChainAvailable === true;
  const canHollow = result?.hollowSweepAvailable === true;
  const canPreview = Boolean(result && rebuild.kernelReady && (mode === "sweep" || result.loftAvailable) && enabled.editProject && !planning &&
    profileId && second && reference && (mode !== "sweep" || ((!followPath || canFollowPath) && (!hollow || canHollow && wall.trim()))) &&
    (mode !== "circleLoft" || middleReady) && isRegisteredCommandAvailable("plan.preview", "domain"));
  const preview = async () => {
    if (!canPreview || !profileId || !second || !reference) return;
    const state = useCadStore.getState();
    if (state.history.present !== document || state.rebuild.result !== result) return;
    setError("");
    const label = mode === "sweep" ? hollow ? "Hollow Sweep" : "Sweep" : "Loft";
    const base = { sketchId: sketch.id, profileId };
    let pathEntityIds = [reference];
    if (mode === "sweep" && followPath) {
      const path = result?.solvedSketches?.[second.id], pathPlane = result?.sketchPlanes?.[second.id];
      const sectionPlane = result?.sketchPlanes?.[sketch.id], section = profiles.find(profile => profile.id === profileId);
      if (!path || !pathPlane || !sectionPlane || !section) return;
      try { pathEntityIds = connectedSweepPath(path, pathPlane, reference, section, sectionPlane); }
      catch (error) { setError(error instanceof Error ? error.message : "Choose a connected path."); return; }
    }
    const step = mode === "sweep" ? { command: "cad.feature.sweep", arguments: { ...base, pathSketchId: second.id, pathEntityIds,
      ...(hollow ? { name: label, wallThickness: wall.trim() } : {}) } satisfies CadCommandArguments["cad.feature.sweep"] } :
      { command: "cad.feature.loft", arguments: { ...base, endSketchId: second.id, endProfileId: reference,
        ...(mode === "circleLoft" && middle.length ? { intermediateSections: middle } : {}) } satisfies CadCommandArguments["cad.feature.loft"] };
    const response = await executeCommand({ command: "plan.preview", session: state.documentSession, arguments: { label, steps: [step] } });
    if (!response.ok) setError(response.error.message);
    return response;
  };
  if ((!originSketch(sketch) && (sketch.plane.type !== "pathNormal" || sketch.projections?.length)) || !Object.values(document.sketches).some(candidate => candidate.id !== sketch.id && sketchComponentId(document, candidate.id) === owner)) return null;
  return <details className="inspector-form">
    <summary>Sweep and loft</summary>
    <fieldset disabled={planning || !enabled.editProject}>
    <legend>Profile and path</legend>
    <label>Solid operation<select value={mode} onChange={event => { setMode(event.target.value as ProfileOperation); setRows([]); setSourceId(""); setSecondId(""); setSelected(""); setFollowPath(false); setError(""); }}>
      <option value="sweep">Sweep circle along a path</option>
      {originSketch(sketch) && <>
        <option value="loft">Loft between rectangles</option>
        <option value="circleLoft">Loft between circles</option>
      </>}
    </select></label>
    <p className="muted">{mode === "sweep" ? "Center the circle at the path start on a perpendicular plane." : mode === "loft" ? "Use two rectangles on separate parallel planes in this component." : "Use coaxial circles on separate parallel planes. Add intermediate sections in order from start to end."}</p>
    <label>Starting profile<select value={profileId ?? ""} onChange={event => { setSourceId(event.target.value); setError(""); }}>
      {profiles.length !== 1 && <option value="">{profiles.length ? "Choose a profile" : "No supported profile"}</option>}
      {profiles.map((profile, index) => <option key={profile.id} value={profile.id}>{mode === "loft" ? "Rectangle" : "Circle"} {index + 1}</option>)}
    </select></label>
    <label>{mode === "sweep" ? "Path sketch" : "Ending sketch"}<select value={second?.id ?? ""} onChange={event => { setSecondId(event.target.value); setSelected(""); setFollowPath(false); setError(""); }}>
      {secondSketches.length !== 1 && <option value="">{secondSketches.length ? "Choose a sketch" : "No supported sketch"}</option>}
      {secondSketches.map(candidate => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}
    </select></label>
    <label>{mode === "sweep" ? "Path line or arc" : "Ending profile"}<select value={reference ?? ""} onChange={event => { setSelected(event.target.value); setError(""); }}>
      {sources.length !== 1 && <option value="">{sources.length ? "Choose a reference" : "No supported reference"}</option>}
      {sources.map(choice => <option key={choice.id} value={choice.id}>{choice.title}</option>)}
    </select></label>
    {mode === "circleLoft" && <div>
      {middle.map((row, index) => {
        const candidates = secondSketches.filter(candidate =>
          candidate.id !== second?.id && !middle.some((other, position) => position !== index && other.sketchId === candidate.id));
        const profiles = circularProfiles(row.sketchId);
        return <div key={index}>
          <label>Intermediate sketch {index + 1}
            <select value={row.sketchId} onChange={event => replaceRow(index, { sketchId: event.target.value, profileId: "" })}>
              <option value="">Choose a sketch</option>
              {candidates.map(candidate => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}
            </select>
          </label>
          {profiles.length > 1 && <label>Intermediate profile {index + 1}
            <select value={row.profileId} onChange={event => replaceRow(index, { ...row, profileId: event.target.value })}>
              <option value="">Choose a circle</option>
              {profiles.map((profile, index) => <option key={profile.id} value={profile.id}>Circle {index + 1}</option>)}
            </select>
          </label>}
          <button type="button" onClick={() => { setRows(current => current.filter((_, position) => position !== index)); setError(""); }}>Remove section {index + 1}</button>
        </div>;
      })}
      <button type="button" disabled={!second || rows.length >= Math.min(MAX_LOFT_SECTIONS - 2, secondSketches.length - 1)}
        onClick={() => { setRows(current => [...current, { sketchId: "", profileId: "" }]); setError(""); }}>Add intermediate section</button>
    </div>}
    {mode === "sweep" && (canFollowPath || followPath) && <label>
      <input type="checkbox" checked={followPath} onChange={event => { setFollowPath(event.target.checked); setError(""); }} />
      Follow connected path
    </label>}
    {mode === "sweep" && followPath && result && !canFollowPath && <p className="muted">Clear Follow connected path to sweep a single segment.</p>}
    {mode === "sweep" && (canHollow || hollow) && <label>
      <input type="checkbox" checked={hollow} disabled={!canHollow && !hollow}
        onChange={event => { setHollow(event.target.checked); setError(""); }} />
      Hollow tube
    </label>}
    {mode === "sweep" && hollow && <label>Wall thickness
      <input value={wall} onChange={event => { setWall(event.target.value); setError(""); }} />
    </label>}
    {mode === "sweep" && hollow && result && !canHollow && <p className="muted">Hollow Sweep requires the current PlainSolid kernel.</p>}
    <button type="button" disabled={!canPreview} onClick={preview}>Preview {mode === "sweep" ? "Sweep" : "Loft"}</button>
    </fieldset>
    {mode !== "sweep" && result && !result.loftAvailable && <p className="muted">Loft requires PlainSolid.</p>}
    {error && <p role="alert">{error}</p>}
  </details>;
}

export function SweepWallPanel({ featureId, wallThickness }: { featureId: string; wallThickness: ExpressionRef }) {
  const enabled = useCommandEnablement();
  const planning = useCommandPlan(state => Boolean(state.frame));
  const document = useCadStore(state => state.history.present);
  const rebuild = useCadStore(state => state.rebuild);
  const [wall, setWall] = useState(wallThickness.expression);
  const [error, setError] = useState("");
  const canPreview = enabled.editProject && !planning && rebuild.kernelReady && rebuild.result?.hollowSweepAvailable &&
    wall.trim() !== "" && wall.trim() !== wallThickness.expression && isRegisteredCommandAvailable("plan.preview", "domain");
  const preview = async () => {
    if (!canPreview) return;
    const state = useCadStore.getState();
    if (state.history.present !== document) return;
    setError("");
    const response = await executeCommand({ command: "plan.preview", session: state.documentSession, arguments: {
      label: "Edit Sweep wall", steps: [{ command: "cad.feature.update", arguments: { featureId, wallThickness: wall.trim() } }],
    } });
    if (!response.ok) setError(response.error.message);
    return response;
  };
  return <div className="inspector-form">
    <label>Wall thickness<input value={wall} disabled={planning || !enabled.editProject}
      onChange={event => { setWall(event.target.value); setError(""); }} /></label>
    <AuthoredUnitsNote expressions={[["Wall thickness", wallThickness]]} />
    <button type="button" disabled={!canPreview} onClick={preview}>Preview wall change</button>
    {error && <p role="alert">{error}</p>}
  </div>;
}
