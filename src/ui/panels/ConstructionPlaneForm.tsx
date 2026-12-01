import { useMemo, useState } from "react";
import type { ConstructionPlaneReference, Sketch } from "../../cad/document/schema";
import { constructionEdgeKey, constructionPlaneChoices, constructionPlaneNames } from "../../cad/sketch/constructionPlaneChoices";
import type { ConstructionPlaneInput } from "../../commands/cadCommandTypes";
import { useCadStore } from "../../state/useCadStore";

export function ConstructionPlaneForm({ componentId, sketch, plane, apply }: {
  componentId: string;
  sketch?: Sketch;
  plane?: ConstructionPlaneReference;
  apply: (input: ConstructionPlaneInput) => void;
}) {
  const document = useCadStore(state => state.history.present);
  const rebuild = useCadStore(state => state.rebuild);
  const result = (rebuild.status === "succeeded" || rebuild.status === "failed") && rebuild.result?.documentId === document.id ? rebuild.result : undefined;
  const choices = useMemo(() => constructionPlaneChoices(document, componentId, result, sketch), [document, componentId, result, sketch]);
  const [type, setType] = useState<ConstructionPlaneInput["type"]>(plane?.type ?? "angle");
  const [edge, setEdge] = useState(plane?.type === "angle" ? constructionEdgeKey(plane.edge) : "");
  const [angle, setAngle] = useState(plane?.type === "angle" ? plane.angle.expression : "45deg");
  const [first, setFirst] = useState(plane?.type === "midplane" ? plane.firstFace.stableFaceId : "");
  const [second, setSecond] = useState(plane?.type === "midplane" ? plane.secondFace.stableFaceId : "");
  const [path, setPath] = useState(plane?.type === "pathNormal" ? plane.pathEntityId : "");
  const [error, setError] = useState("");
  const edgeChoice = choices.edges.find(choice => choice.id === edge);
  const firstFace = choices.faces.find(face => face.id === first);
  const secondFace = choices.faces.find(face => face.id === second);
  const pathChoice = choices.paths.find(choice => choice.id === path);
  const face = (choice: NonNullable<typeof firstFace>) => ({ featureId: choice.featureId, stableFaceId: choice.stableFaceId });
  let input: ConstructionPlaneInput | undefined;
  if (type === "angle" && edgeChoice && angle.trim()) input = { type, edge: edgeChoice.ref, angle };
  if (type === "midplane" && firstFace && secondFace && first !== second) input = { type, firstFace: face(firstFace), secondFace: face(secondFace) };
  if (type === "pathNormal" && pathChoice) input = { type, pathSketchId: pathChoice.pathSketchId, pathEntityId: pathChoice.pathEntityId };
  const select = (label: string, current: string, options: { id: string; label: string }[], set: (value: string) => void) => (
    <label>{label}
      <select value={options.some(choice => choice.id === current) ? current : ""} onChange={event => { set(event.target.value); setError(""); }}>
        <option value="">{options.length ? "Choose a reference" : "No supported references"}</option>
        {options.map(choice => <option key={choice.id} value={choice.id}>{choice.label}</option>)}
      </select>
    </label>
  );
  return <div className="inspector-form">
    <label>Construction plane type
      <select value={type} onChange={event => { setType(event.target.value as ConstructionPlaneInput["type"]); setError(""); }}>
        {Object.entries(constructionPlaneNames).map(([kind, name]) => <option key={kind} value={kind}>{name}</option>)}
      </select>
    </label>
    {type === "angle" && <>
      {select("Straight cap edge", edge, choices.edges, setEdge)}
      <label>Plane angle<input value={angle} onChange={event => { setAngle(event.target.value); setError(""); }} /></label>
    </>}
    {type === "midplane" && <>
      {select("First planar face", first, choices.faces, setFirst)}
      {select("Second planar face", second, choices.faces.filter(face => face.id !== first), setSecond)}
    </>}
    {type === "pathNormal" && select("Path start line or arc", path, choices.paths, setPath)}
    <button type="button" disabled={!input} onClick={() => {
      if (!input) return;
      try { apply(input); setError(""); }
      catch (error) { setError(error instanceof Error ? error.message : String(error)); }
    }}>{sketch ? "Apply construction plane" : "Sketch on construction plane"}</button>
    {error && <p role="alert">{error}</p>}
  </div>;
}
