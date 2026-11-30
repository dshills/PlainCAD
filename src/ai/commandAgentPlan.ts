import { importProjectText } from "../persistence/projectCodec";
import { parseBoundedJson } from "../persistence/importSafety";
import { CAD_COMMAND_SCHEMAS, isCadCommandId, type CadCommandId } from "../commands/cadCommands";
import { validateCommandArguments } from "../commands/commandSchemas";
import { objectArguments, stringArgument } from "../commands/protocol";
import { bodyComponentId, featureComponentId } from "../cad/document/components";
import { faceReferenceBodyId } from "../cad/document/faceReferences";
import type { CadDocument } from "../cad/document/schema";
import type { JsonValue } from "../commands/registry";

export interface CommandAgentFace {
  id: string;
  featureId: string;
  bodyId: string;
  componentId: string;
  label: string;
}
export type CommandContextScope = "focused" | "project";
interface CommandAgentFocus {
  componentIds: string[];
  sharedParameterUses: Array<{ parameterId: string; outsideScope: number }>;
  omittedFaces: number;
}
interface CommandAgentBody {
  id: string;
  volume: number;
  solidCount: number;
  valid: boolean;
  bounds?: { min: number[]; max: number[] };
}
export interface CommandAgentContext {
  session: number;
  document: CadDocument;
  activeComponentId: string;
  focus?: CommandAgentFocus;
  selection: JsonValue[];
  native: boolean;
  bodies: CommandAgentBody[];
  diagnostics: string[];
  faces?: CommandAgentFace[];
}
export interface CommandAgentProposal {
  kind: "clarification" | "plan";
  label: string;
  summary: string;
  warnings: string[];
  steps: Array<{ command: CadCommandId; arguments: Record<string, JsonValue> }>;
}
export const COMMAND_AGENT_LIMITS = { contextBytes: 20000, steps: 12, proposalBytes: 48000 } as const;
const FOCUSED_DOCUMENT_FIELDS = new Set([
  "schemaVersion", "id", "name", "units", "unitSettings", "createdAt", "updatedAt", "rootComponentId",
  "timelineCursor", "components", "parameters", "sketches", "features",
]);
function validateFocus(value: unknown, document: CadDocument): CommandAgentFocus {
  const focus = objectArguments(value, ["componentIds", "sharedParameterUses", "omittedFaces"]);
  if (!Array.isArray(focus.componentIds) || !focus.componentIds.length || focus.componentIds.length > 32 ||
      !Array.isArray(focus.sharedParameterUses) || focus.sharedParameterUses.length > 500 ||
      !Number.isSafeInteger(focus.omittedFaces) || Number(focus.omittedFaces) < 0)
    throw new Error("Invalid focused context scope.");
  const componentIds = focus.componentIds.map(value => stringArgument(value, "Focused component ID", 160));
  if (new Set(componentIds).size !== componentIds.length || componentIds.some(id => !Object.hasOwn(document.components, id)))
    throw new Error("Focused context contains a duplicate or unknown component.");
  const ids = new Set(Object.values(document.parameters).map(parameter => parameter.id));
  const sharedParameterUses = focus.sharedParameterUses.map(value => {
    const use = objectArguments(value, ["parameterId", "outsideScope"]);
    const parameterId = stringArgument(use.parameterId, "Shared parameter ID", 160);
    if (!ids.delete(parameterId) || !Number.isSafeInteger(use.outsideScope) || Number(use.outsideScope) < 1)
      throw new Error("Focused context contains an invalid shared parameter use count.");
    return { parameterId, outsideScope: Number(use.outsideScope) };
  });
  return { componentIds, sharedParameterUses, omittedFaces: Number(focus.omittedFaces) };
}
function bodyBounds(value: unknown): NonNullable<CommandAgentBody["bounds"]> {
  const shape = objectArguments(value, ["min", "max"]);
  const point = (value: JsonValue) => {
    if (!Array.isArray(value) || value.length !== 3 || !value.every(n => typeof n === "number" && Number.isFinite(n)))
      throw new Error("Invalid body bounds.");
    return value as number[];
  };
  const min = point(shape.min), max = point(shape.max);
  if (min.some((value, axis) => value > max[axis])) throw new Error("Invalid body bounds.");
  return { min, max };
}
export function validateCommandAgentContext(value: unknown): CommandAgentContext {
  const source = objectArguments(value, ["session", "document", "activeComponentId", "selection", "native", "bodies", "diagnostics", "faces", "focus"]);
  if (!Number.isSafeInteger(source.session) || Number(source.session) < 0 || typeof source.native !== "boolean") throw new Error("Invalid project session or native status.");
  if (!source.document || typeof source.document !== "object") throw new Error("Current project context is missing.");
  const document = importProjectText(JSON.stringify(source.document));
  if (document.features.some(feature => feature.type === "stepImport"))
    throw new Error("The provider command agent cannot share projects with embedded STEP sources. Use local commands for this project.");
  const activeComponentId = stringArgument(source.activeComponentId, "Active component", 160);
  if (!Object.hasOwn(document.components, activeComponentId)) throw new Error("The active component is absent from this project.");
  const focus = source.focus === undefined ? undefined : validateFocus(source.focus, document);
  if (focus && Object.keys(document).some(field => !FOCUSED_DOCUMENT_FIELDS.has(field)))
    throw new Error("Focused context contains project fields outside its sharing scope.");
  const targetComponents = new Set(focus?.componentIds ?? [activeComponentId]);
  if (!Array.isArray(source.selection) || source.selection.length > 32 || !Array.isArray(source.diagnostics) || source.diagnostics.length > 32) throw new Error("Project context exceeds the supported selection or diagnostic limit.");
  const selection = source.selection.map(value => {
    const selected = objectArguments(value, ["kind", "id", "documentId"]);
    if (selected.documentId !== document.id) throw new Error("Selection belongs to an old project.");
    return { kind: stringArgument(selected.kind, "Selection kind", 40), id: stringArgument(selected.id, "Selection ID", 160), documentId: document.id };
  });
  if (!Array.isArray(source.bodies) || source.bodies.length > 32) throw new Error("Native body context exceeds its supported limit.");
  const bodies = source.bodies.map(value => {
    const body = objectArguments(value, ["id", "volume", "solidCount", "valid", "bounds"]);
    if (typeof body.volume !== "number" || !Number.isFinite(body.volume) || body.volume < 0 || !Number.isSafeInteger(body.solidCount) || Number(body.solidCount) < 1 || typeof body.valid !== "boolean") throw new Error("Invalid body context.");
    const id = stringArgument(body.id, "Body ID", 160);
    if (focus && !targetComponents.has(bodyComponentId(document, id) ?? ""))
      throw new Error("Native body context contains an unknown body outside the focus.");
    return { id, volume: body.volume, solidCount: Number(body.solidCount), valid: body.valid,
      ...(body.bounds === undefined ? {} : { bounds: bodyBounds(body.bounds) }) };
  });
  let faces: CommandAgentFace[] | undefined;
  if (source.faces !== undefined) {
    if (!Array.isArray(source.faces) || source.faces.length > 32 || (!source.native && source.faces.length))
      throw new Error("Native face context exceeds its supported limit or belongs to an unavailable rebuild.");
    const owners = new Map(document.features.map(feature => [feature.id, feature]));
    const bodyIds = new Set(bodies.map(body => body.id));
    const ids = new Set<string>();
    faces = source.faces.map(value => {
      const face = objectArguments(value, ["id", "featureId", "bodyId", "componentId", "label"]);
      const id = stringArgument(face.id, "Face ID", 300), featureId = stringArgument(face.featureId, "Face feature", 160);
      const bodyId = stringArgument(face.bodyId, "Face body", 160);
      const owner = owners.get(featureId);
      const componentId = owner ? featureComponentId(document, owner) : undefined;
      if (ids.has(id) || !componentId || !targetComponents.has(componentId) ||
          faceReferenceBodyId(document, { featureId, stableFaceId: id }) !== bodyId || !bodyIds.has(bodyId) || face.componentId !== componentId)
        throw new Error("Native face context contains a duplicate or unknown owner outside the shared components.");
      ids.add(id);
      return { id, featureId, bodyId, componentId, label: stringArgument(face.label, "Face label", 300) };
    });
  }
  const context = { bodies, ...(faces ? { faces } : {}), ...(focus ? { focus } : {}), session: Number(source.session), document, activeComponentId, selection, native: source.native, diagnostics: source.diagnostics.map(value => stringArgument(value, "Diagnostic", 500)) };
  if (new TextEncoder().encode(JSON.stringify(context)).byteLength > COMMAND_AGENT_LIMITS.contextBytes)
    throw new Error(focus ? "This selection and its inputs exceed the command agent's 20 kB context budget. Select a smaller feature, sketch, or parameter."
      : "This project exceeds the command agent's 20 kB context budget. Choose Focused context and select the items to edit.");
  return context;
}

export function sharedCommandWarnings(context: CommandAgentContext, proposal: CommandAgentProposal): string[] {
  if (!context.focus) return [];
  const changes = new Set(proposal.steps.flatMap(({ command, arguments: args }) =>
    command === "cad.parameter.update" && (args.expression !== undefined || args.authoredUnit !== undefined) ? [args.parameterId] : []));
  const names = new Map(Object.values(context.document.parameters).map(parameter => [parameter.id, parameter.name]));
  return context.focus.sharedParameterUses.filter(use => changes.has(use.parameterId)).map(({ parameterId, outsideScope }) =>
    `Changing ${names.get(parameterId) ?? parameterId} can affect ${outsideScope} ${outsideScope === 1 ? "sketch or feature" : "sketches or features"} outside the shared context.`);
}
export function validateCommandAgentProposal(value: unknown): CommandAgentProposal {
  if (value === undefined) throw new Error("AI returned no command proposal.");
  const source = objectArguments(parseBoundedJson(JSON.stringify(value), COMMAND_AGENT_LIMITS.proposalBytes, "Command proposal"), ["kind", "label", "summary", "warnings", "steps"]);
  if (source.kind !== "clarification" && source.kind !== "plan") throw new Error("AI must clarify or propose a command plan.");
  if (!Array.isArray(source.warnings) || source.warnings.length > 8 || !Array.isArray(source.steps) || source.steps.length > COMMAND_AGENT_LIMITS.steps) throw new Error("AI command proposal exceeds its supported limits.");
  const steps = source.steps.map(value => {
    const step = objectArguments(value, ["command", "arguments"]);
    if (typeof step.command !== "string" || !isCadCommandId(step.command)) throw new Error("AI proposed a command outside the safe modeling catalog.");
    validateCommandArguments(CAD_COMMAND_SCHEMAS[step.command], step.arguments);
    return { command: step.command, arguments: step.arguments };
  });
  if ((source.kind === "clarification") !== (steps.length === 0)) throw new Error("Clarification must have no edits; a plan must contain at least one step.");
  return { kind: source.kind, label: stringArgument(source.label, "Plan label", 120), summary: stringArgument(source.summary, "AI explanation", 2000), warnings: source.warnings.map(value => stringArgument(value, "AI warning", 500)), steps };
}
