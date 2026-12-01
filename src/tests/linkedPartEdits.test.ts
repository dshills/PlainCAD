import { expect, test } from "vitest";
import type { CadDocument } from "../cad/document/schema";
import { documentTimeline } from "../cad/document/timelineOrdering";
import { MODEL_RESOURCE_LIMITS } from "../cad/resourceLimits";
import { instantiatePart, makePartIndependent } from "../commands/linkedPartEdits";
import { appendProject } from "../persistence/appendProject";
import { serializeProject } from "../persistence/exportProject";
import { importProjectText } from "../persistence/projectCodec";
import { createBoxTemplate } from "../templates/templates";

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
