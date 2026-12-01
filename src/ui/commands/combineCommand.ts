import { singleNativeSolid } from "../../cad/features/combineBodies";
import type { CadDocument, CombineFeature } from "../../cad/document/schema";
import type { RebuildResult } from "../../cad/worker/workerProtocol";
import { executeCommand } from "../../commands/registry";
import { useCommandPlan } from "../../state/commandPlanState";
import { useCadStore, type CadStore } from "../../state/useCadStore";
import { hiddenViewerBodies, useViewerState } from "../../state/viewerState";
import { useCombine } from "./interactionDraftState";

export type CombinePick = "targetBodyId" | "toolBodyId";
export interface CombineFrame {
  document: CadDocument;
  result: RebuildResult;
  session: number;
  componentId: string;
  operation: CombineFeature["operation"];
  keepTool: boolean;
  pick: CombinePick;
  targetBodyId?: string;
  toolBodyId?: string;
  error?: string;
}

export function combineBodies(state: CadStore = useCadStore.getState()) {
  const { result, status, kernelReady } = state.rebuild;
  const document = state.history.present, view = useViewerState.getState();
  if (state.fileBusy || status !== "succeeded" || !kernelReady || !result?.success ||
      result.documentId !== document.id || (view.session === state.documentSession && view.presentationMode !== "model")) return [];
  const nativeIds = result.meshes.filter(mesh => singleNativeSolid(mesh)).map(mesh => mesh.bodyId);
  const hidden = new Set(hiddenViewerBodies(document, nativeIds, state.documentSession, view));
  return result.bodies.filter(body => nativeIds.includes(body.id) && !hidden.has(body.id));
}

export function beginCombine() {
  const state = useCadStore.getState();
  if (combineBodies(state).length < 2) throw new Error("Show two rebuilt native solids in Model view before using Combine.");
  useCombine.setState({ frame: { document: state.history.present, result: state.rebuild.result!,
    session: state.documentSession, componentId: state.activeComponentId, operation: "cut", keepTool: true, pick: "targetBodyId" } });
}

export function currentCombine(frame: CombineFrame, state: CadStore = useCadStore.getState()) {
  return !state.fileBusy && state.history.present === frame.document && state.rebuild.status === "succeeded" &&
    state.rebuild.result === frame.result && state.activeComponentId === frame.componentId && state.documentSession === frame.session;
}

export function cancelCombine() { useCombine.setState({ frame: undefined }); }

export function changeCombine(settings: Partial<Pick<CombineFrame, "operation" | "keepTool" | "pick">>) {
  const { frame } = useCombine.getState();
  if (frame && currentCombine(frame)) useCombine.setState({ frame: { ...frame, ...settings, error: undefined } });
}

export function pickCombineBody(bodyId: string, field?: CombinePick) {
  const { frame } = useCombine.getState();
  if (!frame || !currentCombine(frame)) return;
  const pick = field ?? frame.pick, other = pick === "targetBodyId" ? "toolBodyId" : "targetBodyId";
  if (bodyId && (!combineBodies().some(body => body.id === bodyId) || bodyId === frame[other])) {
    useCombine.setState({ frame: { ...frame, error: "Choose a visible native solid different from the other body." } });
    return;
  }
  useCombine.setState({ frame: { ...frame, [pick]: bodyId || undefined,
    pick: pick === "targetBodyId" && bodyId && !frame.toolBodyId ? "toolBodyId" : pick, error: undefined } });
}

export async function previewCombine() {
  const { frame } = useCombine.getState();
  if (!frame || !currentCombine(frame) || !frame.targetBodyId || !frame.toolBodyId) return;
  const ids = new Set(combineBodies().map(body => body.id));
  if (!ids.has(frame.targetBodyId) || !ids.has(frame.toolBodyId)) {
    useCombine.setState({ frame: { ...frame, error: "Show both selected bodies before previewing." } });
    return;
  }
  cancelCombine();
  const response = await executeCommand({ command: "plan.preview", session: frame.session, arguments: {
    label: frame.operation === "cut" ? "Combine Cut" : "Combine Join",
    steps: [{ command: "cad.feature.combine", arguments: { targetBodyId: frame.targetBodyId, toolBodyId: frame.toolBodyId,
      operation: frame.operation, keepTool: frame.keepTool } }],
  } });
  if (!response.ok && currentCombine(frame) && !useCombine.getState().frame &&
      !useCommandPlan.getState().frame) {
    if (useCommandPlan.getState().status === "failed")
      await executeCommand({ command: "plan.cancel", session: frame.session, arguments: {} });
    if (currentCombine(frame) && !useCombine.getState().frame && !useCommandPlan.getState().frame)
      useCombine.setState({ frame: { ...frame, error: response.error.message } });
  }
}
