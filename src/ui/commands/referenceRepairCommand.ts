import { assertReferenceRepairProof, referenceRepairChoices, referenceRepairPrefix, referenceRepairTarget, repairReferenceOutlines, stageReferenceRepair, type RepairOutline } from "../../cad/features/referenceRepair";
import { previewModeling } from "../../cad/worker/extrudePreviewClient";
import { objectArguments, stringArgument } from "../../commands/protocol";
import { bindCommand, type JsonValue } from "../../commands/registry";
import { useCadStore, type CadStore } from "../../state/useCadStore";
import { useReferenceRepair, type ReferenceRepairFrame } from "./referenceRepairState";

let worker: AbortController | undefined;
let canEdit = () => false;

function currentFrame(frame: ReferenceRepairFrame, state = useCadStore.getState()) {
  const selected = state.selection.selectedIds[0];
  return frame === useReferenceRepair.getState().frame && state.history.present === frame.document &&
    state.documentSession === frame.session && state.activeComponentId === frame.target.componentId &&
    state.rebuild.result === frame.result &&
    (state.rebuild.status === "succeeded" || state.rebuild.status === "failed") &&
    selected?.documentId === frame.document.id && selected.kind === frame.target.kind && selected.id === frame.target.id &&
    !state.fileBusy && canEdit();
}

function availableTarget(state: CadStore) {
  const selected = state.selection.selectedIds[0], document = state.history.present;
  if (state.fileBusy || !state.rebuild.kernelReady || state.rebuild.result?.documentId !== document.id ||
      (state.rebuild.status !== "succeeded" && state.rebuild.status !== "failed") ||
      selected?.documentId !== document.id || !canEdit() || useReferenceRepair.getState().frame) return;
  const target = referenceRepairTarget(document, selected);
  if (target?.componentId === state.activeComponentId) return target;
}

function close() {
  worker?.abort();
  worker = undefined;
  useReferenceRepair.setState({ frame: undefined, context: undefined, preview: undefined, ids: [], busy: false, error: undefined });
}

function assertCurrent(frame: ReferenceRepairFrame, signal?: AbortSignal) {
  if (signal?.aborted || !currentFrame(frame)) throw new Error("The project, selection or native rebuild changed. Reopen reference repair.");
}

async function open() {
  const state = useCadStore.getState(), target = availableTarget(state);
  if (!target || !state.rebuild.result) throw new Error("Select a supported reference and wait for the current rebuild.");
  const { past, present: document } = state.history;
  const frame = { document, session: state.documentSession, result: state.rebuild.result, target };
  const controller = new AbortController(), signal = controller.signal;
  worker = controller;
  useReferenceRepair.setState({ frame, busy: true, error: undefined, context: undefined, preview: undefined, ids: [] });
  try {
    const prefix = referenceRepairPrefix(document, target);
    const result = await previewModeling(prefix, signal);
    assertCurrent(frame, signal);
    assertReferenceRepairProof(result, document.id, "Repair the geometry before this History step first.");
    const choices = referenceRepairChoices(prefix, target, result);
    const originals = new Map<string, RepairOutline[]>();
    const remember = (source: typeof prefix, proof: typeof result, options: typeof choices) => {
      for (const reference of target.references) {
        const option = options.find(choice => choice.kind === reference.kind && choice.id === reference.id);
        if (option && !originals.has(option.id)) {
          try { originals.set(option.id, repairReferenceOutlines(option, source, proof)); }
          catch { /* A display marker must not restrict valid repair choices. */ }
        }
      }
    };
    remember(prefix, result, choices);
    // Recover the latest independently rebuildable old location from Undo.
    // Imported files or unsupported older states may have no proof to show.
    let attempts = 0;
    for (let i = past.length - 1; i >= 0 && originals.size < target.references.length && attempts < 2; i--) {
      const previous = past[i], candidate = referenceRepairTarget(previous, target);
      if (!candidate || candidate.componentId !== target.componentId ||
          candidate.references.length !== target.references.length ||
          candidate.references.some((ref, index) => ref.id !== target.references[index].id || ref.kind !== target.references[index].kind)) continue;
      attempts++;
      try {
        const oldPrefix = referenceRepairPrefix(previous, candidate);
        const oldResult = await previewModeling(oldPrefix, signal);
        assertCurrent(frame, signal);
        assertReferenceRepairProof(oldResult, previous.id, "The original reference location is unavailable.");
        remember(oldPrefix, oldResult, referenceRepairChoices(oldPrefix, candidate, oldResult));
      } catch { assertCurrent(frame, signal); }
    }
    const ids = target.references.map(ref => !ref.requiresReselection && choices.some(candidate => candidate.id === ref.id) ? ref.id : "");
    useReferenceRepair.setState({ busy: false, ids, context: { prefix, result, choices, originals: [...originals.values()].flat() } });
    return repairSummary();
  } catch (error) {
    if (currentFrame(frame) && !signal.aborted)
      useReferenceRepair.setState({ busy: false, error: error instanceof Error ? error.message : String(error) });
    throw error;
  } finally { if (worker === controller) worker = undefined; }
}

function select(ids: string[]) {
  const { frame, context, busy } = useReferenceRepair.getState();
  if (!frame || !context || busy) throw new Error("Open reference repair and wait for the verified choices.");
  assertCurrent(frame);
  useReferenceRepair.setState({ preview: undefined, error: undefined });
  if (ids.length !== frame.target.references.length || ids.some((id, index) => id &&
    !context.choices.some(candidate => candidate.id === id && candidate.kind === frame.target.references[index].kind)))
    throw new Error("The replacement was not verified at this History step. Reload the choices.");
  useReferenceRepair.setState({ ids });
}

async function preview(ids: string[]) {
  select(ids);
  const { frame, context, busy } = useReferenceRepair.getState();
  if (!frame || !context || busy) throw new Error("Open reference repair and wait for the verified choices.");
  const document = stageReferenceRepair(frame.document, frame.target, context.choices, ids);
  const controller = new AbortController();
  worker = controller;
  useReferenceRepair.setState({ busy: true });
  try {
    const result = await previewModeling(document, controller.signal);
    assertCurrent(frame, controller.signal);
    assertReferenceRepairProof(result, document.id, "The replacement did not rebuild the downstream model.");
    if (frame.target.kind === "sketch" && !result.sketchPlanes?.[frame.target.id])
      throw new Error("The replacement sketch plane was not verified by the native rebuild.");
    useReferenceRepair.setState({ busy: false, preview: { ids, document, result } });
    return repairSummary();
  } catch (error) {
    if (currentFrame(frame) && !controller.signal.aborted)
      useReferenceRepair.setState({ busy: false, error: error instanceof Error ? error.message : String(error) });
    throw error;
  } finally { if (worker === controller) worker = undefined; }
}

function apply() {
  const { frame, preview, busy } = useReferenceRepair.getState();
  if (!frame || !preview || busy) throw new Error("Preview a valid replacement before applying it.");
  assertCurrent(frame);
  const state = useCadStore.getState();
  state.setFileError(undefined);
  state.updateDocument(document => {
    if (document !== frame.document) throw new Error("The project changed. Preview a new repair.");
    return preview.document;
  });
  if (useCadStore.getState().history.present === frame.document)
    throw new Error(useCadStore.getState().fileError ?? "The reference could not be saved.");
  close();
  return { applied: true, id: frame.target.id };
}

function repairSummary() {
  const { frame, context, preview, ids, busy, error } = useReferenceRepair.getState();
  return {
    status: busy ? "working" : preview ? "ready" : frame ? "open" : "closed",
    references: frame?.target.references ?? [],
    selectedIds: ids,
    choices: (context?.choices ?? []).map(({ id, label, kind }) => ({ id, label, kind })),
    nativeBodies: preview?.result.meshes.map(mesh => ({ id: mesh.bodyId, assertions: mesh.geometryAssertions })) ?? [],
    error: error ?? null,
  };
}

export function registerReferenceRepairCommands(available: () => boolean) {
  canEdit = available;
  const schema = (properties: Record<string, JsonValue> = {}) => ({
    type: "object", additionalProperties: false, properties, required: Object.keys(properties),
  });
  const register = (action: string, label: string, keys: string[], input: JsonValue,
    invoke: (args: Record<string, JsonValue>) => unknown, reason: () => string | undefined = () => undefined) =>
    bindCommand({ id: `referenceRepair.${action}`, label, input, kind: "domain" }, {
      id: "domain", label: () => label, available: reason, invoke: args => invoke(objectArguments(args[0], keys)),
    });
  register("open", "Repair the selected face or edge reference", [], schema(), open, () =>
    availableTarget(useCadStore.getState()) ? undefined : "Select a supported sketch or edge treatment with a current rebuild.");
  const idsSchema = schema({ ids: { type: "array", minItems: 1, maxItems: 2, items: { type: "string", maxLength: 1024 } } });
  const readIds = (value: JsonValue) => {
    if (!Array.isArray(value) || value.length < 1 || value.length > 2) throw new Error("Choose one or two verified replacement IDs.");
    return value.map(id => id === "" ? id : stringArgument(id, "Reference ID", 1024));
  };
  const choicesReady = () => {
    const { frame, context, busy } = useReferenceRepair.getState();
    return frame && context && !busy && currentFrame(frame) ? undefined : "Wait for the verified repair choices.";
  };
  register("select", "Select replacement references and clear the current proof", ["ids"], idsSchema, args => select(readIds(args.ids)), choicesReady);
  register("preview", "Validate replacement references and the downstream model", ["ids"], idsSchema, args => preview(readIds(args.ids)), choicesReady);
  register("apply", "Apply the native-validated repair as one edit", [], schema(), apply, () => {
    const { frame, preview, busy } = useReferenceRepair.getState();
    return frame && preview && !busy && currentFrame(frame) ? undefined : "Preview a valid replacement first.";
  });
  register("cancel", "Cancel reference repair", [], schema(), close);
  register("status", "Inspect current reference repair choices and native proof", [], schema(), repairSummary);
  useCadStore.subscribe(state => {
    const frame = useReferenceRepair.getState().frame;
    if (frame && !currentFrame(frame, state)) close();
  });
}
