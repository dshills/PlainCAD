import type { ComponentAppearance } from "../cad/document/componentAppearance";
import type { CanvasPoint, CanvasTool } from "../cad/sketch/canvasGeometry";
import type { CanvasSizeInput } from "../cad/sketch/sizedCanvasGeometry";
import type { StraightPlaneEdgeReference, LeadScrewFeature, OriginPlane, ShellFeature, SketchDimension, SplitKeep, ThreadFeature, UnitSettings } from "../cad/document/schema";
import type { SupportedEdgeRole } from "../cad/features/topologyRefs";
import type { HolePreset } from "../cad/hardware/fastenerCatalog";

type Named = { name?: string; as?: string };
type Point = { x: string; y: string };
type SketchGeometry = { sketchId: string; construction?: boolean; as?: string };
type Endpoint<Name extends string> = { [Key in Name]: Point } | { [Key in `${Name}PointId`]: string };
type Operation = "newBody" | "join" | "cut";
type Direction = "positive" | "negative" | "symmetric";
type FeatureInput = Named & { sketchId: string; profileId?: string; operation?: Operation; targetBodyIds?: string[] };
type Edge = { featureId: string; role: SupportedEdgeRole; sourceEntityId?: string };
type Face = { featureId: string; stableFaceId: string };
export type ConstructionPlaneInput =
  | { type: "angle"; edge: StraightPlaneEdgeReference; angle: string }
  | { type: "midplane"; firstFace: Face; secondFace: Face }
  | { type: "pathNormal"; pathSketchId: string; pathEntityId: string };
export type SplitPlaneInput =
  | { type: "origin"; plane: OriginPlane; offset: string }
  | { type: "sketch"; sketchId: string };
export type SplitBodyInput = Named & { targetBodyId: string; plane: SplitPlaneInput; keep: SplitKeep };
type ExtrudeEnd = { distance: string; termination?: never } | { termination: { type: "throughAll" } | ({ type: "toFace" } & Face); distance?: never };
type AuthoredUnit = "" | UnitSettings["length"] | UnitSettings["angle"];
type ThreadInput = { size: string; side: ThreadFeature["side"]; hand: ThreadFeature["hand"]; threadLength: string; threadOffset?: string };
type LeadScrewInput = { form: LeadScrewFeature["form"]; hand: LeadScrewFeature["hand"]; starts: LeadScrewFeature["starts"]; diameter: string; pitch: string; screwLength: string };
type LeadNutInput = { nutLength: string; clearance: string };
/** Compile-time counterparts of the strict catalog schemas. JSON callers are
 * still validated at runtime; IDs and $aliases share the string representation. */
export type CadCommandArguments = {
  "cad.parameter.add": { name: string; expression: string; authoredUnit?: AuthoredUnit; group?: string; as?: string };
  "cad.parameter.update": { parameterId: string; name?: string; expression?: string; authoredUnit?: AuthoredUnit; group?: string };
  "cad.component.create": { name: string; as?: string };
  "cad.component.rename": { componentId: string; name: string };
  "cad.component.appearance": { componentId: string; finish: ComponentAppearance | "default" };
  "cad.component.instantiate": Named & { componentId: string; translation?: [number, number, number]; rotation?: [number, number, number] };
  "cad.component.makeIndependent": { componentId: string };
  "cad.component.place": { componentId: string; translation: [number, number, number]; rotation: [number, number, number] };
  "cad.sketch.create": { name: string; plane: OriginPlane; componentId?: string; offset?: string; as?: string };
  "cad.sketch.createOnFace": Face & { name: string; componentId?: string; as?: string };
  "cad.sketch.createOnConstructionPlane": { name: string; componentId?: string; plane: ConstructionPlaneInput; as?: string };
  "cad.sketch.repairConstructionPlane": { sketchId: string; plane: ConstructionPlaneInput };
  "cad.sketch.draw": SketchGeometry & { tool: CanvasTool; points: CanvasPoint[]; clockwise?: boolean; sizes?: CanvasSizeInput };
  "cad.sketch.fillet": SketchGeometry & { lineIds: [string, string]; radius: string };
  "cad.sketch.point": SketchGeometry & { point: Point };
  "cad.sketch.rectangle": SketchGeometry & { width: string; height: string; origin?: Point };
  "cad.sketch.circle": SketchGeometry & { center: Point; radius: string };
  "cad.sketch.line": SketchGeometry & Endpoint<"start"> & Endpoint<"end">;
  "cad.sketch.arc": SketchGeometry & Endpoint<"center"> & Endpoint<"start"> & Endpoint<"end"> & { clockwise?: boolean };
  "cad.sketch.construction": { sketchId: string; entityIds: string[]; construction: boolean };
  "cad.sketch.dimension": { sketchId: string; type: SketchDimension["type"]; refs: string[]; expression: string; authoredUnit?: AuthoredUnit; dimensionId?: string; as?: string };
  "cad.sketch.deleteEntities": { sketchId: string; entityIds: string[] };
  "cad.feature.extrude": FeatureInput & ExtrudeEnd & { direction?: Direction };
  "cad.feature.pocket": Named & { sketchId: string; profileId?: string; targetBodyId: string } & ({ distance: string; throughAll?: never } | { throughAll: true; distance?: never });
  "cad.feature.revolve": FeatureInput & { angle: string; axis?: "X" | "Y" | "Z"; axisLineId?: string };
  "cad.feature.split": SplitBodyInput;
  "cad.feature.combine": Named & { targetBodyId: string; toolBodyId: string; operation: "cut" | "join"; keepTool: boolean };
  "cad.feature.sweep": Named & { sketchId: string; profileId?: string; pathSketchId: string; wallThickness?: string } &
    ({ pathEntityId: string; pathEntityIds?: never } | { pathEntityIds: string[]; pathEntityId?: never });
  "cad.feature.loft": Named & { sketchId: string; profileId?: string; endSketchId: string; endProfileId?: string;
    intermediateSections?: Array<{ sketchId: string; profileId?: string }> };
  "cad.feature.hole": Named & { sketchId: string; centerPointIds: string[]; targetBodyIds: string[]; direction?: "positive" | "negative" } & ({ diameter: string; preset?: never } | { preset: HolePreset; diameter?: never }) & ({ depth: string; throughAll?: false } | { throughAll: true });
  "cad.hardware.fastener": Named & { size: string; length: string };
  "cad.feature.thread": Named & ThreadInput & { targetBodyId: string };
  "cad.hardware.leadScrew": Named & LeadScrewInput;
  "cad.hardware.leadNut": Named & LeadNutInput & { screwFeatureId: string };
  "cad.feature.fillet": Named & { edges: Edge[]; radius: string };
  "cad.feature.chamfer": Named & { edges: Edge[]; distance: string };
  "cad.feature.shell": Named & { sourceFeatureId: string; opening: ShellFeature["opening"]; wallThickness: string };
  "cad.feature.update": Partial<ThreadInput & LeadScrewInput & LeadNutInput> & { featureId: string; name?: string; suppressed?: boolean; distance?: string; angle?: string; diameter?: string; preset?: HolePreset; radius?: string; depth?: string; throughAll?: boolean; direction?: Direction; operation?: Operation; targetBodyIds?: string[]; axis?: "X" | "Y" | "Z"; opening?: ShellFeature["opening"]; wallThickness?: string };
  "cad.feature.delete": { featureId: string };
};
export type TypedCadCommandCall = { [Id in keyof CadCommandArguments]: { command: Id; arguments: CadCommandArguments[Id] } }[keyof CadCommandArguments];
