import { describe, expect, it } from "vitest";
import { createEmptyDocument, createExtrudeFeature, upsertFeature, upsertSketch } from "../cad/document/CadDocument";
import { IDENTITY_PLACEMENT } from "../cad/document/componentPlacement";
import { addComponent } from "../cad/document/components";
import type { PlanarAssemblyJoint } from "../cad/document/schema";
import { referenceRepairChoices, referenceRepairPrefix, referenceRepairTarget } from "../cad/features/referenceRepair";
import { createXySketch } from "../cad/sketch/SketchModel";
import { sketchPlaneTransform, stableFaceId } from "../cad/sketch/planes";
import type { RebuildResult } from "../cad/worker/workerProtocol";

function fixture() {
  let document = createEmptyDocument("Reference discovery");
  const early = addComponent(document, "Early");
  document = early.document;
  const late = addComponent(document, "Late");
  document = late.document;
  const extrude = (componentId: string) => {
    const outline = { ...createXySketch(), componentId };
    document = upsertSketch(document, outline);
    const feature = { ...createExtrudeFeature({ sketchId: outline.id, profileId: "default",
      name: "Native stock", distance: { expression: "5mm", unit: "mm" }, direction: "positive", operation: "newBody" }), componentId };
    document = upsertFeature(document, feature);
    return feature;
  };
  const owner = extrude(document.rootComponentId), other = extrude(early.component.id);
  const original = stableFaceId(owner.id, "endCap");
  const sketch = { ...createXySketch(), plane: { type: "face" as const, featureId: owner.id, stableFaceId: original } };
  document = upsertSketch(document, sketch);
  const future = extrude(late.component.id);
  const joint = (id: string, featureId: string, childComponentId: string): PlanarAssemblyJoint => ({
    id, type: "rigid", name: id, parentComponentId: document.rootComponentId, childComponentId,
    value: 0, minimum: 0, maximum: 0, sourceFaceId: stableFaceId(featureId, "startCap"), targetFaceId: original,
    parentRest: IDENTITY_PLACEMENT, childRest: IDENTITY_PLACEMENT, gap: 0, opposite: true,
  });
  document = { ...document, assemblyJoints: [joint("early", other.id, early.component.id), joint("late", future.id, late.component.id)] };
  const target = referenceRepairTarget(document, { id: sketch.id, kind: "sketch" })!;
  return { document, target, owner, future, original };
}

describe("reference repair choices at the consumer's history step", () => {
  it("omits later mating owners only from the isolated discovery prefix", () => {
    const { document, future, target } = fixture(), prefix = referenceRepairPrefix(document, target);
    expect(prefix.features.some(feature => feature.id === future.id)).toBe(false);
    expect(prefix.assemblyJoints?.map(joint => joint.id)).toEqual(["early"]);
    expect(document.assemblyJoints?.map(joint => joint.id)).toEqual(["early", "late"]);
  });

  it("keeps a proved original reference in a bounded list of many faces", () => {
    const { document, target, owner, original } = fixture(), prefix = referenceRepairPrefix(document, target);
    const transform = sketchPlaneTransform("XY");
    const faces = Array.from({ length: 300 }, (_, index) => ({
      id: stableFaceId(owner.id, "side", String(index)), featureId: owner.id, label: `Side ${index}`, transform,
    }));
    const result = { availableFaces: [...faces, { id: original, featureId: owner.id, label: "Original", transform }],
      meshes: [{ bodyId: `body:${owner.id}` }] } as RebuildResult;
    const choices = referenceRepairChoices(prefix, target, result);
    expect(choices).toHaveLength(256);
    expect(choices[0].id).toEqual(original);
  });
});
