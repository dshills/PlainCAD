import { useEffect, useRef, useState } from "react";
import { ShopDrawingFeatureDimensions } from "./ShopDrawingFeatureDimensions";
import { ModalDialog } from "../ModalDialog";
import { useCadStore } from "../../state/useCadStore";
import { bodyDisplayNames } from "../../cad/document/bodyDisplayNames";
import {
  defaultDrawingLayout, SHOP_DRAWING_VIEWS, type PlacedDrawingDimension,
  type ShopDrawingLayout, type ShopDrawingView,
} from "../../cad/document/shopDrawingLayouts";
import { nativeTaskReady } from "../commands/nativeTaskAvailability";
import {
  cancelDrawing, captureDrawingFrame, currentDrawingFrame, currentDrawingSession,
  downloadShopDrawing, downloadShopDrawingVector, invalidateDrawingDraft, previewShopDrawing,
  sameDrawingLayout, saveShopDrawingLayout, useShopDrawing, type DrawingPreview,
} from "../commands/shopDrawingCommand";
import type { DrawingSession } from "../commands/shopDrawingState";
import "./ShopDrawingPanel.css";

const initialLayout = (bodyId: string) =>
  useCadStore.getState().history.present.shopDrawingLayouts?.find(item => item.bodyId === bodyId) ?? defaultDrawingLayout(bodyId);
const numberOrBlank = (input: string) => input.trim() === "" ? undefined : Number(input);
const failureText = (failure: unknown) => failure instanceof Error ? failure.message : String(failure);

export function ShopDrawingPanel() {
  const owner = useShopDrawing(state => state.frame);
  return owner ? <DrawingDialog key={owner.session} owner={owner} /> : null;
}

function DrawingDialog({ owner }: { owner: DrawingSession }) {
  const document = useCadStore(state => state.history.present);
  const result = useCadStore(state => state.rebuild.result);
  const ready = useCadStore(state => currentDrawingSession(owner) && nativeTaskReady(state, "drawing"));
  const revision = useShopDrawing(state => state.revision);
  const [layout, setLayout] = useState(() => initialLayout(owner.bodyId));
  const [preview, setPreview] = useState<DrawingPreview>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const active = useRef<AbortController | undefined>(undefined);

  function editLayout(next: ShopDrawingLayout) {
    invalidateDrawingDraft(owner);
    setLayout(next);
  }

  useEffect(() => {
    setPreview(undefined);
    setError("");
    setBusy(false);
    if (!currentDrawingSession(owner)) { setMessage("Project replaced. Close and reopen shop drawing."); return; }
    if (!ready) { setMessage("Waiting for current native geometry…"); return; }
    let frame;
    try {
      frame = captureDrawingFrame(owner, layout.bodyId, layout.sectionHeight, layout);
    } catch (failure) {
      setError(failureText(failure)); return;
    }
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setMessage("Preparing native drawing…");
    const timer = window.setTimeout(() => {
      void previewShopDrawing(frame, controller.signal, value => {
        if (!controller.signal.aborted) setMessage(value);
      }).then(value => {
        if (!controller.signal.aborted) {
          setPreview(value);
          setMessage(value.drawing.dimensionIssues?.length ? "Review lost or invalid dimensions" : "Native drawing ready");
        }
      }).catch(failure => {
        if (!controller.signal.aborted) setError(failureText(failure));
      }).finally(() => {
        if (active.current === controller) { active.current = undefined; setBusy(false); }
      });
    }, 200);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
      if (active.current === controller) active.current = undefined;
    };
  }, [owner, document, result, ready, layout, revision]);

  const proven = preview && currentDrawingFrame(preview.frame) && preview.frame.layout === layout ? preview : undefined;
  const labels = result ? bodyDisplayNames(document, result.bodies) : {};
  const saved = document.shopDrawingLayouts?.find(item => item.bodyId === layout.bodyId);
  async function download(kind: "svg" | "csv" | "pdf" | "dxf") {
    if (!proven) return;
    try {
      if (kind === "pdf" || kind === "dxf") await downloadShopDrawingVector(proven, kind);
      else downloadShopDrawing(proven, kind);
    } catch (failure) { setError(failureText(failure)); }
  }
  function saveLayout() {
    try { if (proven) saveShopDrawingLayout(proven); }
    catch (failure) { setError(failureText(failure)); }
  }
  const canDownload = Boolean(proven && !busy && !proven.drawing.dimensionIssues?.length);
  return <ModalDialog label="Shop drawing" className="file-dialog drawing-dialog" onDismiss={cancelDrawing}><section>
    <h2>Shop drawing</h2>
    <div className="drawing-controls">
      <label>Drawing part<select value={layout.bodyId} disabled={!ready} onChange={event => editLayout(initialLayout(event.target.value))}>
        {!result?.meshes.some(mesh => mesh.bodyId === layout.bodyId) ? <option value={layout.bodyId}>Lost source — select a current part</option> : null}
        {result?.meshes.map(mesh => <option key={mesh.bodyId} value={mesh.bodyId}>{labels[mesh.bodyId] ?? mesh.bodyId}</option>)}
      </select></label>
      <label>Section height (world Z, mm)<input type="number" value={layout.sectionHeight ?? ""} placeholder="Automatic middle"
        disabled={!ready} onChange={event => editLayout({ ...layout, sectionHeight: numberOrBlank(event.target.value) })} /></label>
      <button type="button" disabled={!ready || busy} onClick={() => invalidateDrawingDraft(owner)}>Regenerate drawing</button>
      <button type="button" disabled={!canDownload || sameDrawingLayout(saved, layout)} onClick={saveLayout}>Save drawing layout</button>
      <button type="button" onClick={cancelDrawing}>Close shop drawing</button>
    </div>
    <DrawingLayoutControls layout={layout} onEdit={editLayout} disabled={!ready} />
    <p role="status">{message}</p>
    {error ? <p role="alert">{error}</p> : null}
    <ShopDrawingFeatureDimensions key={layout.bodyId} layout={layout} preview={proven} onEdit={editLayout} />
    {proven ? <>
      <p>Section area: {proven.drawing.sectionAreaMm2.toFixed(3)} mm² · {proven.drawing.bom.reduce((sum, row) => sum + row.quantity, 0)} current bodies in the parts list</p>
      {proven.drawing.warnings.map(warning => <p role="alert" key={warning}>{warning}</p>)}
    </> : null}
    <div className="drawing-controls">
      <button type="button" disabled={!canDownload} onClick={() => download("svg")}>Download drawing SVG</button>
      <button type="button" disabled={!canDownload || !proven?.drawing.sheet} onClick={() => download("pdf")}>Download drawing PDF</button>
      <button type="button" disabled={!canDownload || !proven?.drawing.sheet} onClick={() => download("dxf")}>Download drawing DXF</button>
      <button type="button" disabled={!canDownload} onClick={() => download("csv")}>Download parts list CSV</button>
    </div>
    <p>Dimensions use native bounds and verified features. Outlines and sections use tessellation. PDF and DXF use A3 sheet coordinates.</p>
  </section></ModalDialog>;
}

function DrawingLayoutControls({ layout, onEdit, disabled }: {
  layout: ShopDrawingLayout;
  onEdit: (layout: ShopDrawingLayout) => void;
  disabled: boolean;
}) {
  const [view, setView] = useState<ShopDrawingView>("top");
  function changeDimension(axis: PlacedDrawingDimension["axis"], patch: Partial<PlacedDrawingDimension> | null) {
    const existing = layout.dimensions.find(item => item.view === view && item.axis === axis);
    const others = layout.dimensions.filter(item => item.view !== view || item.axis !== axis);
    const updated: PlacedDrawingDimension = { view, axis, offset: 0, ...existing, ...patch };
    const dimensions = patch ? [...others, updated] : others;
    dimensions.sort((first, second) =>
      SHOP_DRAWING_VIEWS.indexOf(first.view) - SHOP_DRAWING_VIEWS.indexOf(second.view) || first.axis.localeCompare(second.axis));
    onEdit({ ...layout, dimensions });
  }
  const detail = layout.detail;
  function changeDetail(patch: Partial<NonNullable<ShopDrawingLayout["detail"]>>) {
    onEdit({ ...layout, detail: { view, x: 0.5, y: 0.5, zoom: 2, ...detail, ...patch } });
  }
  return <details className="drawing-layout">
    <summary>Drawing layout</summary>
    <fieldset disabled={disabled}>
      <legend>Annotations</legend>
      <label>Dimension view<select value={view} onChange={event => setView(event.target.value as ShopDrawingView)}>
        {SHOP_DRAWING_VIEWS.map(name => <option value={name} key={name}>{name}</option>)}
      </select></label>
      <label><input type="checkbox" checked={layout.centerlines}
        onChange={event => onEdit({ ...layout, centerlines: event.target.checked })} /> Bore centerlines</label>
      {(["horizontal", "vertical"] as const).map(axis => {
        const dimension = layout.dimensions.find(item => item.view === view && item.axis === axis);
        const label = axis === "horizontal" ? "Horizontal" : "Vertical";
        const tolerance = dimension?.tolerance ?? { lower: 0, upper: 0 };
        const updateTolerance = (key: "lower" | "upper", value: string) => {
          const next = { ...tolerance, [key]: numberOrBlank(value) ?? 0 };
          changeDimension(axis, { tolerance: next.lower || next.upper ? next : undefined });
        };
        return <div className="drawing-annotation" key={axis}>
          <label><input type="checkbox" checked={Boolean(dimension)}
            onChange={event => changeDimension(axis, event.target.checked ? {} : null)} /> {label} dimension</label>
          {dimension ? <>
            <label>{label} placement<input type="range" min="0" max="100" value={dimension.offset * 100}
              onChange={event => changeDimension(axis, { offset: Number(event.target.value) / 100 })} /></label>
            <label>{label} upper tolerance (mm)<input type="number" min="0" step="any" value={tolerance.upper || ""}
              placeholder="0" onChange={event => updateTolerance("upper", event.target.value)} /></label>
            <label>{label} lower tolerance (mm)<input type="number" min="0" step="any" value={tolerance.lower || ""}
              placeholder="0" onChange={event => updateTolerance("lower", event.target.value)} /></label>
          </> : null}
        </div>;
      })}
    </fieldset>
    <fieldset disabled={disabled}>
      <legend>Detail B</legend>
      <label><input type="checkbox" checked={Boolean(detail)} onChange={event => {
        if (event.target.checked) changeDetail({});
        else onEdit({ ...layout, detail: undefined });
      }} /> Show detail view</label>
      {detail ? <div className="drawing-annotation">
        <label>Detail source view<select value={detail.view} onChange={event => changeDetail({ view: event.target.value as ShopDrawingView })}>
          {SHOP_DRAWING_VIEWS.map(name => <option value={name} key={name}>{name}</option>)}
        </select></label>
        <label>Detail horizontal center<input type="range" min="0" max="100" value={detail.x * 100}
          onChange={event => changeDetail({ x: Number(event.target.value) / 100 })} /></label>
        <label>Detail vertical center<input type="range" min="0" max="100" value={detail.y * 100}
          onChange={event => changeDetail({ y: Number(event.target.value) / 100 })} /></label>
        <label>Detail enlargement<select value={detail.zoom} onChange={event => changeDetail({ zoom: Number(event.target.value) as 2 | 3 | 4 })}>
          {[2, 3, 4].map(zoom => <option value={zoom} key={zoom}>{zoom}×</option>)}
        </select></label>
      </div> : null}
    </fieldset>
  </details>;
}
