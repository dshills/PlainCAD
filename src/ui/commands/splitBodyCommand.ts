import { bodyComponentId, sketchComponentId } from "../../cad/document/components";
import { placePlane } from "../../cad/document/componentPlacement";
import { documentTimeline } from "../../cad/document/timelineOrdering";
import type { CadDocument, OriginPlane } from "../../cad/document/schema";
import { splitAtTimelineEnd, splitOriginPlane } from "../../cad/features/splitBody";
import { evaluateParameters } from "../../cad/parameters/expressionEvaluator";
import { sketchPlaneLabel, type SketchPlaneTransform } from "../../cad/sketch/planes";
import type { RebuildResult } from "../../cad/worker/workerProtocol";
import type { SplitPlaneInput } from "../../commands/cadCommandTypes";
import { executeCommand } from "../../commands/registry";
import { useCadStore, type CadStore } from "../../state/useCadStore";
import { useCommandPlan } from "../../state/commandPlanState";
import { combineBodies } from "./combineCommand";
import { useSplitBody } from "./interactionDraftState";

export const SPLIT_ORIGIN_PLANES = ["XY", "XZ", "YZ"] as const;

export interface SplitBodyFrame {
  kind: "splitBody";
  document: CadDocument;
  result: RebuildResult;
  session: number;
  componentId: string;
  targetBodyId?: string;
  planeChoice?: string;
  offset: string;
  pick: "body" | "plane";
  error?: string;
}

export interface SplitPlaneChoice {
  id: string;
  label: string;
  plane: SplitPlaneInput;
  transform: SketchPlaneTransform;
  bodyId?: never;
}

export function splitBodies(state: CadStore = useCadStore.getState()) {
  return state.rebuild.result?.splitAvailable && splitAtTimelineEnd(state.history.present) ? combineBodies(state) : [];
}

export function beginSplitBody() {
  const state = useCadStore.getState();
  const bodies = splitBodies(state);
  if (!bodies.length) throw new Error("Show a rebuilt native solid in Model view before using Split Body.");
  const selected = state.selection.selectedIds.find(item => item.kind === "body" && bodies.some(body => body.id === item.id))?.id;
  useSplitBody.setState({ frame: { kind: "splitBody", document: state.history.present, result: state.rebuild.result!,
    session: state.documentSession, componentId: state.activeComponentId, targetBodyId: selected,
    offset: "0mm", pick: selected ? "plane" : "body" } });
}

export function currentSplitBody(frame: SplitBodyFrame, state: CadStore = useCadStore.getState()) {
  return !state.fileBusy && frame.document === state.history.present && frame.session === state.documentSession &&
    frame.componentId === state.activeComponentId && state.rebuild.status === "succeeded" && state.rebuild.result === frame.result;
}

export function cancelSplitBody() { useSplitBody.setState({ frame: undefined }); }

export function changeSplitBody(settings: Partial<Pick<SplitBodyFrame, "offset" | "pick">>) {
  const { frame } = useSplitBody.getState();
  if (frame && currentSplitBody(frame)) useSplitBody.setState({ frame: { ...frame, ...settings, error: undefined } });
}

export function pickSplitBody(id: string) {
  const { frame } = useSplitBody.getState();
  if (!frame || !currentSplitBody(frame)) return;
  if (id && !splitBodies().some(body => body.id === id)) return;
  useSplitBody.setState({ frame: { ...frame, targetBodyId: id || undefined,
    planeChoice: id === frame.targetBodyId ? frame.planeChoice : undefined, pick: id ? "plane" : "body", error: undefined } });
}

export function splitPlaneChoices(frame: SplitBodyFrame): SplitPlaneChoice[] {
  const componentId = frame.targetBodyId && bodyComponentId(frame.document, frame.targetBodyId);
  if (!componentId) return [];
  const placement = frame.result.componentPlacements?.[componentId] ?? frame.document.components[componentId]?.placement;
  const parameters = frame.result.parameterValues ?? evaluateParameters(frame.document.parameters).values;
  const choices: SplitPlaneChoice[] = SPLIT_ORIGIN_PLANES.flatMap((plane: OriginPlane) => {
    try {
      const transform = splitOriginPlane({ type: "origin", plane,
        offset: { expression: frame.offset, unit: "mm", authoredUnit: frame.document.unitSettings.length } }, parameters);
      return [{ id: plane, label: `${plane} origin offset`, plane: { type: "origin", plane, offset: frame.offset },
        transform: placePlane(transform, placement) }];
    } catch { return []; }
  });
  const items = documentTimeline(frame.document);
  for (const item of items) {
    if (item.kind !== "sketch" || (frame.document.timelineCursor !== undefined && item.sketch.timelineStep !== undefined &&
        item.sketch.timelineStep > frame.document.timelineCursor)) continue;
    const sketch = item.sketch, transform = frame.result.sketchPlanes?.[sketch.id];
    if (!transform || sketchComponentId(frame.document, sketch.id) !== componentId) continue;
    choices.push({ id: `sketch:${sketch.id}`, label: `${sketch.name} (${sketchPlaneLabel(sketch.plane)})`,
      plane: { type: "sketch", sketchId: sketch.id }, transform });
  }
  return choices;
}

export function pickSplitPlane(id: string) {
  const { frame } = useSplitBody.getState();
  if (!frame || !currentSplitBody(frame)) return;
  useSplitBody.setState({ frame: { ...frame, planeChoice: id || undefined, error: undefined } });
}

export async function previewSplitBody() {
  const { frame } = useSplitBody.getState();
  if (!frame || !currentSplitBody(frame) || !frame.targetBodyId) return;
  const { targetBodyId } = frame;
  const choice = splitPlaneChoices(frame).find(item => item.id === frame.planeChoice);
  if (!choice || !splitBodies().some(body => body.id === targetBodyId)) return;
  cancelSplitBody();
  const response = await executeCommand({ command: "plan.preview", session: frame.session, arguments: {
    label: "Split Body", steps: [{ command: "cad.feature.split", arguments: { targetBodyId, plane: choice.plane, keep: "both" } }],
  } });
  if (!response.ok && useCommandPlan.getState().status === "failed" && currentSplitBody(frame) && !useSplitBody.getState().frame) {
    await executeCommand({ command: "plan.cancel", session: frame.session, arguments: {} });
    if (currentSplitBody(frame) && !useSplitBody.getState().frame && !useCommandPlan.getState().frame)
      useSplitBody.setState({ frame: { ...frame, error: response.error.message } });
  }
}
