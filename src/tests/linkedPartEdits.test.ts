import { expect, test } from "vitest";
import type { CadDocument } from "../cad/document/schema";
import { documentTimeline } from "../cad/document/timelineOrdering";
import { stableBodyIdForFeature } from "../cad/document/ids";
import { planFeatureGraph } from "../cad/features/featureGraph";
import { faceReferenceBodyId, pocketFloorId } from "../cad/document/faceReferences";
import { linkedComponentSource } from "../cad/document/linkedParts";
import { validateDocument } from "../cad/document/validate";
import { MODEL_RESOURCE_LIMITS } from "../cad/resourceLimits";
import { instantiatePart, makePartIndependent } from "../commands/linkedPartEdits";
import { appendProject } from "../persistence/appendProject";
import { serializeProject } from "../persistence/exportProject";
import { importProjectText } from "../persistence/projectCodec";
import { createBoxTemplate } from "../templates/templates";
import { machinedReferenceFixture } from "./fixtures/machinedReferences";

function linkedProject() {
  const source = createBoxTemplate();
  return instantiatePart(source, source.rootComponentId, "Copy");
}

test("detaching a linked part preserves the rollback boundary before unrelated History", () => {
  const linked = linkedProject();
  const withTail = appendProject(linked.document, createBoxTemplate()).document;
  const link = withTail.features.find(feature => feature.type === "linkedPart")!;
  const rolledBack = { ...withTail, timelineCursor: link.timelineStep };
  const { document } = makePartIndependent(rolledBack, linked.result.id);
  expect(document.timelineCursor).toBe(link.timelineStep! + 1);
  const independent = document.features.find(feature => feature.id === link.id);
  expect(independent).toMatchObject({ type: "extrude", timelineStep: document.timelineCursor, componentId: linked.result.id });
  const tail = document.features[2];
  expect(tail.timelineStep).toBeGreaterThan(document.timelineCursor!);
  expect(documentTimeline(document).map(item => item.kind)).toEqual(["sketch", "feature", "sketch", "feature", "sketch", "feature"]);

  const beforeLink = makePartIndependent({ ...withTail, timelineCursor: 2 }, linked.result.id).document;
  expect(beforeLink.timelineCursor).toBe(2);
  expect(beforeLink.features.find(feature => feature.id === link.id)?.timelineStep).toBe(4);
});

test("detaches in a full project without budgeting an extra component slot", () => {
  const linked = linkedProject();
  const document: CadDocument = { ...linked.document, components: { ...linked.document.components } };
  for (let i = Object.keys(document.components).length; i < MODEL_RESOURCE_LIMITS.maxComponents; i++) {
    const id = `unused-component-${i}`;
    document.components[id] = { id, name: `Spare ${i}` };
  }
  const independent = makePartIndependent(document, linked.result.id).document;
  expect(Object.keys(independent.components)).toEqual(Object.keys(document.components));
  expect(independent.features[1]).toMatchObject({ id: linked.result.featureId, type: "extrude", componentId: linked.result.id });
  expect(importProjectText(serializeProject(independent)).features).toHaveLength(2);
});

test("preserves source linkage on project round trip and remaps complete source and instance together", () => {
  const linked = linkedProject().document;
  const reopened = importProjectText(serializeProject(linked));
  expect(reopened.features.at(-1)).toMatchObject(linked.features.at(-1)!);
  expect(importProjectText(serializeProject(reopened))).toEqual(reopened);
  expect(() => importProjectText(JSON.stringify({ ...linked, schemaVersion: 35 }))).toThrow(/schema 36/);

  const copied = appendProject(createBoxTemplate(), linked).document;
  const copy = copied.features.at(-1)!;
  const source = copied.features.at(-2)!;
  expect(copy).toMatchObject({ type: "linkedPart", sourceFeatureId: source.id });
  expect(source.id).not.toBe(linked.features[0].id);
});

test("makes a machined instance independent with local sketches, body targets, and parameter copies", () => {
  const { document: source } = machinedReferenceFixture();
  const linked = instantiatePart(source, source.rootComponentId, "Machined copy", { translation: [100, 0, 7], rotation: [0, 0, 0] });
  const base = linked.result.featureId, bodyId = stableBodyIdForFeature(base);
  const tail = appendProject(linked.document, createBoxTemplate()).document;
  const link = tail.features.find(feature => feature.id === base)!;
  const independent = makePartIndependent({ ...tail, timelineCursor: link.timelineStep }, linked.result.id).document;
  expect(validateDocument(independent)).toEqual([]);
  expect(planFeatureGraph(independent).errors).toEqual([]);
  const component = independent.components[linked.result.id];
  expect(component.placement).toEqual({ translation: [100, 0, 7], rotation: [0, 0, 0] });
  const [stock, pocket, hole] = independent.features.filter(feature => feature.componentId === component.id);
  expect(stock).toMatchObject({ id: base, type: "extrude", operation: "newBody" });
  expect(pocket).toMatchObject({ type: "extrude", operation: "cut", targetBodyIds: [bodyId], distance: { expression: "pocketDepth_2" } });
  expect(hole).toMatchObject({ type: "hole", targetBodyIds: [bodyId], diameter: { expression: "boreSize_2" } });
  if (pocket.type !== "extrude" || hole.type !== "hole") throw new Error("Detached features were not preserved.");
  for (const sketchId of [pocket.sketchId, hole.sketchId]) {
    const plane = independent.sketches[sketchId].plane;
    expect(plane).toMatchObject({ type: "face", featureId: base });
    expect(plane.type === "face" && faceReferenceBodyId(independent, plane)).toBe(bodyId);
  }
  expect(independent.parameters.pocketDepth_2.id).not.toBe(independent.parameters.pocketDepth.id);
  expect(independent.parameters.boreSize_2.id).not.toBe(independent.parameters.boreSize.id);
  expect(independent.timelineCursor).toBe(link.timelineStep! + 5);
  expect(hole.timelineStep).toBe(independent.timelineCursor);
  expect(independent.features.at(-1)!.timelineStep).toBeGreaterThan(independent.timelineCursor!);
  expect(independent.features.slice(0, source.features.length)).toEqual(source.features);
  const reopened = importProjectText(serializeProject(independent));
  expect(reopened.features.find(feature => feature.id === pocket.id)).toMatchObject({ targetBodyIds: [bodyId] });
});

test("a link follows its latest active source operation and rejects external machining", () => {
  const { document: source } = machinedReferenceFixture();
  const { document, result } = instantiatePart(source, source.rootComponentId);
  const movedAhead = { ...document, features: document.features.map(feature =>
    feature.id === result.featureId ? { ...feature, timelineStep: 0 } : feature) };
  expect(planFeatureGraph(movedAhead).errors[0].message).toMatch(/all active source operations/);

  const link = document.features.at(-1)!;
  const hole = document.features.find(feature => feature.type === "hole")!;
  const beforeHole = { ...document, features: document.features.map(feature =>
    feature.id === link.id ? { ...feature, timelineStep: hole.timelineStep } :
      feature.id === hole.id ? { ...feature, timelineStep: link.timelineStep } : feature) };
  expect(planFeatureGraph(beforeHole).errors[0].message).toMatch(/all active source operations/);
  expect(planFeatureGraph({ ...beforeHole, features: beforeHole.features.map(feature =>
    feature.id === hole.id ? { ...feature, suppressed: true } : feature) }).errors).toEqual([]);

  const differentComponent = { ...document, features: document.features.map(feature =>
    feature.id === hole.id ? { ...feature, componentId: result.id } : feature) };
  expect(() => linkedComponentSource(differentComponent, source.rootComponentId)).toThrow(/local Cut, Hole, Fillet or Chamfer/);
  const externalPlane = { ...document, sketches: { ...document.sketches, [hole.sketchId]: {
    ...document.sketches[hole.sketchId], plane: { type: "face" as const, featureId: "outside", stableFaceId: pocketFloorId("outside") },
  } } };
  expect(() => linkedComponentSource(externalPlane, source.rootComponentId)).toThrow(/contained in the source component/);
});
