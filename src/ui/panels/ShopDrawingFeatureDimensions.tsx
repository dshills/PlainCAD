import { useState } from "react";
import {
  drawingFeatureDimensionKey, drawingHoleKey, MAX_DRAWING_FEATURE_DIMENSIONS, SHOP_DRAWING_VIEWS,
  type DrawingFeatureDimension, type ShopDrawingDimensionAxis, type ShopDrawingLayout, type ShopDrawingView,
} from "../../cad/document/shopDrawingLayouts";
import { drawingFeaturePickKey, type DrawingFeaturePick } from "../../cad/inspection/drawingFeaturePicks";
import { currentDrawingFrame, type DrawingPreview } from "../commands/shopDrawingCommand";

type DimensionKind = DrawingFeatureDimension["kind"];
type HolePick = Extract<DrawingFeaturePick, { kind: "hole" }>;
const dimensionLabels: Record<DimensionKind, string> = {
  "hole-location": "Hole location",
  "hole-spacing": "Hole spacing",
  "pocket-width": "Pocket width",
  "pocket-depth": "Pocket depth",
};
const viewLabels: Record<ShopDrawingView, string> = { top: "Top", front: "Front", right: "Right" };
const pickKind = (kind: DimensionKind) => kind === "hole-location" || kind === "hole-spacing" ? "hole" : kind;

type Selection = {
  kind: DimensionKind;
  view: ShopDrawingView;
  axis: ShopDrawingDimensionAxis;
  replacing?: DrawingFeatureDimension;
  first?: { pick: HolePick; preview: DrawingPreview };
};

export function ShopDrawingFeatureDimensions({ layout, preview, onEdit }: {
  layout: ShopDrawingLayout;
  preview?: DrawingPreview;
  onEdit: (layout: ShopDrawingLayout) => void;
}) {
  const [selection, select] = useState<Selection>();
  const [message, setMessage] = useState("");
  const dimensions = layout.featureDimensions ?? [];
  const issues = preview?.drawing.dimensionIssues ?? [];
  const sheet = preview?.drawing.sheet;
  const first = selection?.first?.preview === preview ? selection?.first?.pick : undefined;
  const picks = selection ? preview?.drawing.featurePicks?.filter(pick =>
    pick.view === selection.view && pick.kind === pickKind(selection.kind)) ?? [] : [];

  function changeSelection(next: Selection | undefined) {
    select(next);
    setMessage("");
  }

  function replaceDimensions(next: DrawingFeatureDimension[]) {
    onEdit({ ...layout, featureDimensions: next.length ? next : undefined });
  }

  function pickGeometry(pick: DrawingFeaturePick) {
    if (!preview || !selection || !currentDrawingFrame(preview.frame) || !picks.includes(pick)) return;
    const { kind, axis, view, replacing } = selection;
    const placement = { view, offset: replacing?.offset ?? 0.3, tolerance: replacing?.tolerance };
    let dimension: DrawingFeatureDimension;
    if (kind === "hole-location" && pick.kind === "hole") {
      dimension = { ...placement, kind, axis, hole: pick.hole };
    } else if (kind === "hole-spacing" && pick.kind === "hole") {
      if (!first || drawingHoleKey(first.hole) === drawingHoleKey(pick.hole)) {
        changeSelection({ ...selection, first: first ? undefined : { preview, pick } });
        return;
      }
      dimension = { ...placement, kind, first: first.hole, second: pick.hole };
    } else if (kind === "pocket-width" && pick.kind === "pocket-width") {
      dimension = { ...placement, kind, edgeId: pick.edgeId };
    } else if (kind === "pocket-depth" && pick.kind === "pocket-depth") {
      dimension = { ...placement, kind, featureId: pick.featureId };
    } else return;

    const key = drawingFeatureDimensionKey(dimension);
    if (dimensions.some(item => item !== replacing && drawingFeatureDimensionKey(item) === key)) {
      setMessage("That dimension is already on the sheet. Pick a different target.");
      return;
    }
    if (!replacing && dimensions.length >= MAX_DRAWING_FEATURE_DIMENSIONS) return;
    replaceDimensions(replacing ? dimensions.map(item => item === replacing ? dimension : item) : [...dimensions, dimension]);
    changeSelection(undefined);
  }

  return <>
    <div className="drawing-feature-controls">
      <button type="button" disabled={!preview || dimensions.length >= MAX_DRAWING_FEATURE_DIMENSIONS || Boolean(selection)}
        onClick={() => changeSelection({ kind: "hole-location", view: "top", axis: "horizontal" })}>Add feature dimension</button>
      {selection ? <div className="drawing-controls">
        <label>Feature dimension type<select value={selection.kind} disabled={Boolean(selection.replacing)}
          onChange={event => changeSelection({ ...selection, first: undefined, kind: event.target.value as DimensionKind })}>
          {Object.entries(dimensionLabels).map(([kind, label]) => <option key={kind} value={kind}>{label}</option>)}
        </select></label>
        <label>Feature dimension view<select value={selection.view}
          onChange={event => changeSelection({ ...selection, first: undefined, view: event.target.value as ShopDrawingView })}>
          {SHOP_DRAWING_VIEWS.map(view => <option key={view} value={view}>{viewLabels[view]}</option>)}
        </select></label>
        {selection.kind === "hole-location" ? <label>Hole location axis<select value={selection.axis}
          onChange={event => changeSelection({ ...selection, axis: event.target.value as ShopDrawingDimensionAxis })}>
          <option value="horizontal">Horizontal</option><option value="vertical">Vertical</option>
        </select></label> : null}
        <button type="button" onClick={() => changeSelection(undefined)}>Cancel dimension selection</button>
      </div> : null}
      {selection ? <p role="status" aria-label="Feature dimension selection">{message || (!preview ? "Waiting for the updated drawing." : picks.length ?
        selection.kind === "hole-spacing" ? `Select the ${first ? "second" : "first"} hole center in the drawing.` :
          "Select a highlighted point or line in the drawing." :
        "No verified targets for this dimension in the selected view.")}</p> : null}
      {dimensions.length ? <details className="drawing-layout" open={issues.length ? true : undefined}>
        <summary>Feature dimensions ({dimensions.length})</summary>
        {dimensions.map((dimension, index) => {
          const key = drawingFeatureDimensionKey(dimension);
          const issue = issues.find(item => item.key === key);
          const title = `${dimensionLabels[dimension.kind]} ${index + 1} · ${viewLabels[dimension.view]}`;
          const tolerance = dimension.tolerance ?? { lower: 0, upper: 0 };
          const update = (patch: Partial<Pick<DrawingFeatureDimension, "offset" | "tolerance">>) => {
            changeSelection(undefined);
            replaceDimensions(dimensions.map(item => item === dimension ? { ...item, ...patch } : item));
          };
          const updateTolerance = (limit: "upper" | "lower", value: string) => {
            const next = { ...tolerance, [limit]: value.trim() ? Number(value) : 0 };
            update({ tolerance: next.upper || next.lower ? next : undefined });
          };
          return <fieldset key={key}>
            <legend>{title}</legend>
            <div className="drawing-annotation">
              <label>{title} placement<input type="range" min="0" max="100" value={dimension.offset * 100}
                onChange={event => update({ offset: Number(event.target.value) / 100 })} /></label>
              <label>{title} upper tolerance (mm)<input type="number" min="0" step="any" value={tolerance.upper || ""} placeholder="0"
                onChange={event => updateTolerance("upper", event.target.value)} /></label>
              <label>{title} lower tolerance (mm)<input type="number" min="0" step="any" value={tolerance.lower || ""} placeholder="0"
                onChange={event => updateTolerance("lower", event.target.value)} /></label>
              <button aria-label={`Reselect ${title}`} type="button" disabled={!preview} onClick={() =>
                changeSelection({
                  kind: dimension.kind, view: dimension.view,
                  axis: dimension.kind === "hole-location" ? dimension.axis : "horizontal",
                  replacing: dimension,
                })}>Reselect</button>
              <button aria-label={`Remove ${title}`} type="button" onClick={() => {
                changeSelection(undefined);
                replaceDimensions(dimensions.filter(item => item !== dimension));
              }}>Remove</button>
            </div>
            {issue ? <p role="alert">{issue.message}</p> : null}
          </fieldset>;
        })}
      </details> : null}
    </div>
    {preview ? <div className="drawing-preview" aria-label="Associative drawing preview">
      <div className="drawing-paper">
        <div dangerouslySetInnerHTML={{ __html: preview.drawing.svg }} />
        {selection && sheet && picks.length ? <svg className="drawing-feature-picks"
          viewBox={`0 0 ${sheet.width} ${sheet.height}`} role="group" aria-label="Verified feature targets">
          {picks.map(pick => <g className="drawing-feature-pick" key={drawingFeaturePickKey(pick)}
            role="button" tabIndex={0} aria-label={`Select ${pick.label}`} aria-pressed={pick === first}
            onClick={() => pickGeometry(pick)} onKeyDown={event => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                pickGeometry(pick);
              }
            }}>
            {pick.end ? <>
              <line x1={pick.start[0]} y1={pick.start[1]} x2={pick.end[0]} y2={pick.end[1]} />
              <circle cx={(pick.start[0] + pick.end[0]) / 2} cy={(pick.start[1] + pick.end[1]) / 2} r={6} />
            </> : <circle cx={pick.start[0]} cy={pick.start[1]} r={8} />}
          </g>)}
        </svg> : null}
      </div>
    </div> : null}
  </>;
}
