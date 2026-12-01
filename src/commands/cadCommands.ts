import { MAX_LOFT_SECTIONS } from "../cad/document/loftSections";
import { MAX_SWEEP_SEGMENTS } from "../cad/document/sweepPath";
import { COMPONENT_APPEARANCES } from "../cad/document/componentAppearance";
import type { CommandDescriptor } from "./registry";
import type { CadCommandArguments } from "./cadCommandTypes";
import { FASTENER_SIZES } from "../cad/hardware/fastenerCatalog";
import { LEAD_SCREW_STYLES, LEAD_STARTS } from "../cad/hardware/leadScrewSettings";
import { aliasSchema, arraySchema, commandSchemaJson, enumSchema, expressionSchema, nameSchema, objectSchema, pointSchema, referenceSchema, type CommandSchema } from "./commandSchemas";

const bool: CommandSchema = { type: "boolean" };
const lengthUnit = enumSchema(["mm", "cm", "m", "in", "ft"]);
const unit = enumSchema(["", "mm", "cm", "m", "in", "ft", "deg", "rad"]);
const operation = enumSchema(["newBody", "join", "cut"]);
const direction = enumSchema(["positive", "negative", "symmetric"]);
const shellOpening = enumSchema(["startCap", "endCap"]);
const fastenerSize = enumSchema(FASTENER_SIZES.map(size => size.id));
const holePreset = objectSchema({ size: fastenerSize, kind: enumSchema(["clearance", "tapDrill"]) }, ["size", "kind"]);
const threadFields = { size: fastenerSize, side: enumSchema(["internal", "external"]), hand: enumSchema(["right", "left"]), threadLength: expressionSchema, threadOffset: expressionSchema };
const leadScrewFields = { form: enumSchema([...LEAD_SCREW_STYLES]), hand: threadFields.hand,
  starts: { type: "number" as const, enum: [...LEAD_STARTS] }, diameter: expressionSchema, pitch: expressionSchema, screwLength: expressionSchema };
const leadNutFields = { nutLength: expressionSchema, clearance: expressionSchema };
const vector = arraySchema({ type: "number", minimum: -1e8, maximum: 1e8 }, 3, 3);
const rotation = arraySchema({ type: "number", minimum: -2 * Math.PI, maximum: 2 * Math.PI }, 3, 3);
const refs = arraySchema(referenceSchema);
const sweepFields = { name: nameSchema, sketchId: referenceSchema, profileId: referenceSchema, pathSketchId: referenceSchema, wallThickness: expressionSchema, as: aliasSchema };
const sweepRequired = ["sketchId", "pathSketchId"];
const sweepPath = arraySchema(referenceSchema, MAX_SWEEP_SEGMENTS);
const edges = arraySchema(objectSchema({ featureId: referenceSchema, role: enumSchema(["profileEdge", "startCapPerimeter", "endCapPerimeter", "pocketRimEdge", "pocketFloorEdge"]), sourceEntityId: referenceSchema }, ["featureId", "role"]));
const featureProperties = { name: nameSchema, sketchId: referenceSchema, profileId: referenceSchema, operation, targetBodyIds: refs, as: aliasSchema };
const endFace = { featureId: referenceSchema, stableFaceId: referenceSchema };
const termination: CommandSchema = {
  ...objectSchema({ type: enumSchema(["throughAll", "toFace"]), ...endFace }, ["type"]),
  description: "Choose Through All without a face, or To Face with featureId and stableFaceId.",
  oneOf: [objectSchema({ type: enumSchema(["throughAll"]) }, ["type"]),
    objectSchema({ type: enumSchema(["toFace"]), ...endFace }, ["type", "featureId", "stableFaceId"])],
};
const faceReference = objectSchema(endFace, ["featureId", "stableFaceId"]);
const planeEdgeReference = objectSchema({ featureId: referenceSchema, role: enumSchema(["startCapPerimeter", "endCapPerimeter"]), sourceEntityId: referenceSchema }, ["featureId", "role", "sourceEntityId"]);
const constructionPlane: CommandSchema = {
  ...objectSchema({ type: enumSchema(["angle", "midplane", "pathNormal"]), edge: planeEdgeReference, angle: expressionSchema, firstFace: faceReference, secondFace: faceReference, pathSketchId: referenceSchema, pathEntityId: referenceSchema }, ["type"]),
  oneOf: [
  objectSchema({ type: enumSchema(["angle"]), edge: planeEdgeReference, angle: expressionSchema }, ["type", "edge", "angle"]),
  objectSchema({ type: enumSchema(["midplane"]), firstFace: faceReference, secondFace: faceReference }, ["type", "firstFace", "secondFace"]),
  objectSchema({ type: enumSchema(["pathNormal"]), pathSketchId: referenceSchema, pathEntityId: referenceSchema }, ["type", "pathSketchId", "pathEntityId"]),
] };
const splitPlane: CommandSchema = {
  ...objectSchema({ type: enumSchema(["origin", "sketch"]), plane: enumSchema(["XY", "XZ", "YZ"]), offset: expressionSchema, sketchId: referenceSchema }, ["type"]),
  oneOf: [
    objectSchema({ type: enumSchema(["origin"]), plane: enumSchema(["XY", "XZ", "YZ"]), offset: expressionSchema }, ["type", "plane", "offset"]),
    objectSchema({ type: enumSchema(["sketch"]), sketchId: referenceSchema }, ["type", "sketchId"]),
  ],
};
const extrusionFields = { ...featureProperties, direction };
const pocketFields = { name: nameSchema, sketchId: referenceSchema, profileId: referenceSchema, targetBodyId: referenceSchema, as: aliasSchema };
const throughAll: CommandSchema = { type: "boolean", enum: [true], description: "Use true instead of distance to cut through the explicit body." };
const pocketRequired = ["sketchId", "targetBodyId"];
const holeFields = { name: nameSchema, sketchId: referenceSchema, centerPointIds: refs, targetBodyIds: refs, depth: expressionSchema, throughAll: bool, direction: enumSchema(["positive", "negative"]), as: aliasSchema };
const holeRequired = ["sketchId", "centerPointIds", "targetBodyIds"];
const canvasPoint = objectSchema({ x: { type: "number", minimum: -1e8, maximum: 1e8 }, y: { type: "number", minimum: -1e8, maximum: 1e8 }, pointId: referenceSchema }, ["x", "y"]);
export const CAD_COMMAND_SCHEMAS = {
  "cad.parameter.add": objectSchema({ name: nameSchema, expression: expressionSchema, authoredUnit: unit, group: nameSchema, as: aliasSchema }, ["name", "expression"]),
  "cad.parameter.update": objectSchema({ parameterId: referenceSchema, name: nameSchema, expression: expressionSchema, authoredUnit: unit, group: nameSchema }, ["parameterId"]),
  "cad.component.create": objectSchema({ name: nameSchema, as: aliasSchema }, ["name"]),
  "cad.component.rename": objectSchema({ componentId: referenceSchema, name: nameSchema }, ["componentId", "name"]),
  "cad.component.appearance": objectSchema({ componentId: referenceSchema, finish: enumSchema(["default", ...COMPONENT_APPEARANCES]) }, ["componentId", "finish"]),
  "cad.component.instantiate": objectSchema({ componentId: referenceSchema, name: nameSchema, translation: vector, rotation, as: aliasSchema }, ["componentId"]),
  "cad.component.makeIndependent": objectSchema({ componentId: referenceSchema }, ["componentId"]),
  "cad.component.place": objectSchema({ componentId: referenceSchema, translation: vector, rotation }, ["componentId", "translation", "rotation"]),
  "cad.sketch.create": objectSchema({ name: nameSchema, componentId: referenceSchema, plane: enumSchema(["XY", "XZ", "YZ"]), offset: expressionSchema, as: aliasSchema }, ["name", "plane"]),
  "cad.sketch.createOnFace": objectSchema({ name: nameSchema, componentId: referenceSchema, featureId: referenceSchema, stableFaceId: referenceSchema, as: aliasSchema }, ["name", "featureId", "stableFaceId"]),
  "cad.sketch.createOnConstructionPlane": objectSchema({ name: nameSchema, componentId: referenceSchema, plane: constructionPlane, as: aliasSchema }, ["name", "plane"]),
  "cad.sketch.repairConstructionPlane": objectSchema({ sketchId: referenceSchema, plane: constructionPlane }, ["sketchId", "plane"]),
  "cad.sketch.draw": objectSchema({ sketchId: referenceSchema, tool: enumSchema(["point", "line", "rectangle", "circle", "arc", "slot"]), points: arraySchema(canvasPoint, 3), construction: bool, clockwise: bool, sizes: objectSchema({ width: expressionSchema, height: expressionSchema, diameter: expressionSchema, slotWidth: expressionSchema, rectangleMode: enumSchema(["corner", "center"]) }), as: aliasSchema }, ["sketchId", "tool", "points"]),
  "cad.sketch.fillet": objectSchema({ sketchId: referenceSchema, lineIds: arraySchema(referenceSchema, 2, 2), radius: expressionSchema, as: aliasSchema }, ["sketchId", "lineIds", "radius"]),
  "cad.sketch.point": objectSchema({ sketchId: referenceSchema, point: pointSchema, construction: bool, as: aliasSchema }, ["sketchId", "point"]),
  "cad.sketch.rectangle": objectSchema({ sketchId: referenceSchema, origin: pointSchema, width: expressionSchema, height: expressionSchema, construction: bool, as: aliasSchema }, ["sketchId", "width", "height"]),
  "cad.sketch.circle": objectSchema({ sketchId: referenceSchema, center: pointSchema, radius: expressionSchema, construction: bool, as: aliasSchema }, ["sketchId", "center", "radius"]),
  "cad.sketch.line": objectSchema({ sketchId: referenceSchema, start: pointSchema, end: pointSchema, startPointId: referenceSchema, endPointId: referenceSchema, construction: bool, as: aliasSchema }, ["sketchId"]),
  "cad.sketch.arc": objectSchema({ sketchId: referenceSchema, center: pointSchema, start: pointSchema, end: pointSchema, centerPointId: referenceSchema, startPointId: referenceSchema, endPointId: referenceSchema, clockwise: bool, construction: bool, as: aliasSchema }, ["sketchId"]),
  "cad.sketch.construction": objectSchema({ sketchId: referenceSchema, entityIds: refs, construction: bool }, ["sketchId", "entityIds", "construction"]),
  "cad.sketch.dimension": objectSchema({ sketchId: referenceSchema, dimensionId: referenceSchema, type: enumSchema(["length", "radius", "diameter", "horizontalDistance", "verticalDistance", "distance", "angle"]), refs, expression: expressionSchema, authoredUnit: unit, as: aliasSchema }, ["sketchId", "type", "refs", "expression"]),
  "cad.sketch.deleteEntities": objectSchema({ sketchId: referenceSchema, entityIds: refs }, ["sketchId", "entityIds"]),
  "cad.feature.extrude": {
    ...objectSchema({ ...extrusionFields, distance: expressionSchema, termination }, ["sketchId"]),
    description: "Provide distance or termination, exclusively.",
    oneOf: [objectSchema({ ...extrusionFields, distance: expressionSchema }, ["sketchId", "distance"]),
      objectSchema({ ...extrusionFields, termination }, ["sketchId", "termination"])],
  },
  "cad.feature.pocket": {
    ...objectSchema({ ...pocketFields, distance: expressionSchema, throughAll }, pocketRequired),
    description: "Provide pocket distance or throughAll: true, exclusively.",
    oneOf: [objectSchema({ ...pocketFields, distance: expressionSchema }, [...pocketRequired, "distance"]),
      objectSchema({ ...pocketFields, throughAll }, [...pocketRequired, "throughAll"])],
  },
  "cad.feature.revolve": objectSchema({ ...featureProperties, angle: expressionSchema, axis: enumSchema(["X", "Y", "Z"]), axisLineId: referenceSchema }, ["sketchId", "angle"]),
  "cad.feature.sweep": {
    ...objectSchema({ ...sweepFields, pathEntityId: referenceSchema, pathEntityIds: sweepPath }, sweepRequired),
    oneOf: [
      objectSchema({ ...sweepFields, pathEntityId: referenceSchema }, [...sweepRequired, "pathEntityId"]),
      objectSchema({ ...sweepFields, pathEntityIds: sweepPath }, [...sweepRequired, "pathEntityIds"]),
    ],
  },
  "cad.feature.loft": objectSchema({ name: nameSchema, sketchId: referenceSchema, profileId: referenceSchema,
    endSketchId: referenceSchema, endProfileId: referenceSchema, intermediateSections: arraySchema(objectSchema({
      sketchId: referenceSchema, profileId: referenceSchema,
    }, ["sketchId"]), MAX_LOFT_SECTIONS - 2, 1), as: aliasSchema }, ["sketchId", "endSketchId"]),
  "cad.feature.split": objectSchema({ name: nameSchema, targetBodyId: referenceSchema, plane: splitPlane,
    keep: enumSchema(["both", "negative", "positive"]), as: aliasSchema }, ["targetBodyId", "plane", "keep"]),
  "cad.feature.combine": objectSchema({ name: nameSchema, targetBodyId: referenceSchema, toolBodyId: referenceSchema,
    operation: enumSchema(["cut", "join"]), keepTool: bool, as: aliasSchema }, ["targetBodyId", "toolBodyId", "operation", "keepTool"]),
  "cad.feature.hole": {
    ...objectSchema({ ...holeFields, diameter: expressionSchema, preset: holePreset }, holeRequired),
    oneOf: [
      objectSchema({ ...holeFields, diameter: expressionSchema }, [...holeRequired, "diameter"]),
      objectSchema({ ...holeFields, preset: holePreset }, [...holeRequired, "preset"]),
    ],
  },
  "cad.hardware.fastener": objectSchema({ size: fastenerSize, length: expressionSchema, name: nameSchema, as: aliasSchema }, ["size", "length"]),
  "cad.feature.thread": objectSchema({ ...threadFields, name: nameSchema, targetBodyId: referenceSchema, as: aliasSchema }, ["targetBodyId", "size", "side", "hand", "threadLength"]),
  "cad.hardware.leadScrew": objectSchema({ ...leadScrewFields, name: nameSchema, as: aliasSchema }, Object.keys(leadScrewFields)),
  "cad.hardware.leadNut": objectSchema({ ...leadNutFields, name: nameSchema, screwFeatureId: referenceSchema, as: aliasSchema }, ["screwFeatureId", "nutLength", "clearance"]),
  "cad.feature.fillet": objectSchema({ name: nameSchema, edges, radius: expressionSchema, as: aliasSchema }, ["edges", "radius"]),
  "cad.feature.chamfer": objectSchema({ name: nameSchema, edges, distance: expressionSchema, as: aliasSchema }, ["edges", "distance"]),
  "cad.feature.shell": objectSchema({ name: nameSchema, sourceFeatureId: referenceSchema, opening: shellOpening, wallThickness: expressionSchema, as: aliasSchema }, ["sourceFeatureId", "opening", "wallThickness"]),
  "cad.feature.update": objectSchema({ ...threadFields, ...leadScrewFields, ...leadNutFields, featureId: referenceSchema, name: nameSchema, suppressed: bool, distance: expressionSchema, angle: expressionSchema, diameter: expressionSchema, preset: holePreset, radius: expressionSchema, depth: expressionSchema, throughAll: bool, direction, operation, targetBodyIds: refs, axis: enumSchema(["X", "Y", "Z"]), opening: shellOpening, wallThickness: expressionSchema }, ["featureId"]),
  "cad.feature.delete": objectSchema({ featureId: referenceSchema }, ["featureId"]),
} as const satisfies Record<keyof CadCommandArguments, CommandSchema>;
export type CadCommandId = keyof typeof CAD_COMMAND_SCHEMAS;
export type { CadCommandArguments, TypedCadCommandCall } from "./cadCommandTypes";
export const CAD_COMMANDS: CommandDescriptor[] = (Object.keys(CAD_COMMAND_SCHEMAS) as CadCommandId[]).map(id => ({
  id, label: id.replace("cad.", "").replaceAll(".", " "), kind: "domain", source: "src/commands/cadCommandOperations.ts",
  description: id === "cad.feature.pocket" ? "Plan-only inward cut from a supported face sketch into its explicit body. Provide distance or throughAll: true. Native preview must reduce volume and leave one solid." :
    id === "cad.sketch.createOnConstructionPlane" ? "Create a sketch at a signed angle around an authored straight extrusion edge, halfway between parallel faces, or perpendicular to a line or arc at its authored start." :
    id === "cad.sketch.repairConstructionPlane" ? "Replace an existing sketch's construction plane references or angle while retaining its authored sketch geometry." :
    id === "cad.hardware.fastener" ? "Plan-only socket-head fastener blank with a smooth shaft, named size and length below the head." :
    id === "cad.feature.thread" ? "Plan-only modeled thread on one full nominal shaft or tap-drill bore. Length is 1–12 pitches with space at each end." :
    id === "cad.hardware.leadScrew" ? "Plan-only lead screw component. Select nominal trapezoidal or Acme, hand, 1–4 starts and length expressions. Returns the feature ID for a matching nut." :
    id === "cad.hardware.leadNut" ? "Plan-only matching nut component. Links to a lead screw feature, with a nut length and radial clearance. Native preview verifies coaxial fit." :
    id === "cad.feature.shell" ? "Plan-only native Shell. Choose one supported rectangular extrusion cap and inward wall thickness; Apply requires a valid cavity proof." :
    id === "cad.feature.split" ? "Plan-only native planar Split Body. Use an origin offset or an upstream same-component sketch plane. Keep both sides, or one side relative to the plane normal." :
    id === "cad.feature.combine" ? "Plan-only native Cut or Join of two existing solids. Choose a target and tool body, and whether to keep the tool." :
    id === "cad.component.instantiate" ? "Plan-only linked instance of one same-project native solid, including supported local machining operations. Its pose is independent of the source." :
    id === "cad.component.makeIndependent" ? "Plan-only detach of a linked instance. Preserve body identity and pose while copying the source's editable history and parameters." :
    id === "cad.feature.sweep" ? "Plan-only native Sweep. Choose a perpendicular circular section and one line or arc, or give ordered IDs for a tangent-connected path. In PlainSolid, provide wallThickness for an open-ended tube." :
    id === "cad.feature.loft" ? "Plan-only native Loft. Two axis-aligned rectangles or 2–8 coaxial circles on distinct parallel planes. List intermediate sections in start-to-end order." :
    "Immutable semantic CAD edit. Geometry requires a successful current native rebuild; use command plans for preview and one-step Undo.",
  input: commandSchemaJson(CAD_COMMAND_SCHEMAS[id]),
}));
export function isCadCommandId(value: string): value is CadCommandId { return Object.hasOwn(CAD_COMMAND_SCHEMAS, value); }
export { lengthUnit };
