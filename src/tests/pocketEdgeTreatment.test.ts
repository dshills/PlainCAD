import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createEmptyDocument } from "../cad/document/CadDocument";
import { CURRENT_SCHEMA_VERSION, type CadDocument } from "../cad/document/schema";
import { targetBodyIds } from "../cad/document/bodyScopes";
import { createExtrudeEdgeRef, resolveSupportedEdgeRefs } from "../cad/features/topologyRefs";
import { appendProject } from "../persistence/appendProject";
import { serializeProject } from "../persistence/exportProject";
import { importProjectText } from "../persistence/importProject";

const fixture = readFileSync("src/persistence/fixtures/schema-v30.pcaddoc", "utf8");
describe("schema 30 pocket edge treatment", () => {
  it("retains the cut, target body and authored line identity on open and insertion", () => {
    const document = importProjectText(fixture), feature = document.features[2];
    expect(document.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(feature.type).toBe("fillet");
    if (feature.type !== "fillet") throw new Error("Fixture lost its floor fillet");
    expect(targetBodyIds(feature)).toEqual(["body:stock"]);
    expect(resolveSupportedEdgeRefs(document, feature.targetEdgeRefs)).toMatchObject([{ stableId: `pocket-edge:["pocket","pocketFloorEdge","pocket-outline-e0"]`, bodyId: "body:stock" }]);
    const saved = serializeProject(document);
    expect(serializeProject(importProjectText(saved))).toBe(saved);
    const appended = appendProject(createEmptyDocument(), document).document;
    const treatment = appended.features.find(item => item.type === "fillet")!;
    expect(treatment.targetEdgeRefs[0].sourceEntityId).not.toBe("pocket-outline-e0");
    expect(resolveSupportedEdgeRefs(appended, treatment.targetEdgeRefs)).toMatchObject([{ bodyId: `body:${appended.features[0].id}` }]);
  });

  it("keeps imported owner and line IDs with delimiters distinct", () => {
    const first = createExtrudeEdgeRef("part", "pocketFloorEdge", "pocketRimEdge:line", "body:stock");
    const second = createExtrudeEdgeRef("part:pocketFloorEdge", "pocketRimEdge", "line", "body:stock");
    expect(first.transientId).not.toBe(second.transientId);
  });

  it("rejects pre-schema roles and refuses a mismatching saved body or lost line", () => {
    const raw = JSON.parse(fixture) as CadDocument;
    expect(() => importProjectText(JSON.stringify({ ...raw, schemaVersion: 29 }))).toThrow(/require project schema 30/);
    const document = importProjectText(fixture), feature = document.features[2];
    if (feature.type !== "fillet") throw new Error("Fixture lost its floor fillet");
    const [ref] = feature.targetEdgeRefs;
    expect(resolveSupportedEdgeRefs(document, [{ ...ref, targetBodyId: "body:another" }])).toMatchObject({ error: expect.stringMatching(/target body changed/) });
    expect(resolveSupportedEdgeRefs(document, [{ ...ref, sourceEntityId: "lost-edge" }])).toMatchObject({ error: expect.stringMatching(/source entity was not found/) });
  });
});
