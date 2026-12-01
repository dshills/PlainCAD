import { expect, it } from "vitest";
import { createEmptyDocument } from "../cad/document/CadDocument";
import { loftSections } from "../cad/document/loftSections";
import { applyCadCommand } from "../commands/cadCommandOperations";
import { appendProject } from "../persistence/appendProject";
import { serializeProject } from "../persistence/exportProject";
import { importProjectText } from "../persistence/projectCodec";

function reducerProject() {
  let document = createEmptyDocument("Reducer");
  const sketches = [15, 8, 3].map((radius, index) => {
    const added = applyCadCommand(document, { command: "cad.sketch.create",
      arguments: { name: "Section " + index, plane: "XY", offset: String(index * 12) + "mm" } });
    const id = added.result.id!;
    document = applyCadCommand(added.document, { command: "cad.sketch.circle",
      arguments: { sketchId: id, center: { x: "0mm", y: "0mm" }, radius: String(radius) + "mm" } }).document;
    return id;
  });
  return applyCadCommand(document, { command: "cad.feature.loft",
    arguments: { sketchId: sketches[0], endSketchId: sketches[2], intermediateSections: [{ sketchId: sketches[1] }] } }).document;
}

it("round-trips all Loft stations and remaps their sketch and profile IDs on project insertion", () => {
  const source = reducerProject();
  const original = source.features[0];
  if (original.type !== "loft") throw new Error("Expected a Loft fixture.");
  const saved = serializeProject(source);
  expect(importProjectText(saved).features[0]).toEqual(original);
  const copy = appendProject(createEmptyDocument(), source).document;
  const inserted = copy.features[0];
  if (inserted.type !== "loft") throw new Error("Expected an inserted Loft.");
  const copiedStations = loftSections(inserted);
  expect(copiedStations.map(section => copy.sketches[section.sketchId].name)).toEqual(["Section 0", "Section 1", "Section 2"]);
  expect(copiedStations.map(section => section.sketchId)).not.toEqual(loftSections(original).map(section => section.sketchId));
  expect(copiedStations.map(section => section.profileId)).not.toEqual(loftSections(original).map(section => section.profileId));
  expect(() => importProjectText(JSON.stringify({ ...source, schemaVersion: 37 }))).toThrow(/schema 38/);
});

it("rejects malformed or repeated Loft station references across the storage boundary", () => {
  const document = reducerProject();
  const feature = document.features[0];
  if (feature.type !== "loft") throw new Error("Expected a Loft fixture.");
  for (const intermediateSections of [null, "profile", [null], [], [
    { sketchId: feature.sketchId, profileId: feature.profileId },
  ]]) {
    const invalid = { ...document, features: [{ ...feature, intermediateSections }] };
    expect(() => importProjectText(JSON.stringify(invalid))).toThrow(/Loft.*(section|reference)/i);
  }
});
