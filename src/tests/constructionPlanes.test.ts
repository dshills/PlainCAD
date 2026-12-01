import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createEmptyDocument } from "../cad/document/CadDocument";
import type { CadDocument } from "../cad/document/schema";
import { buildDependencyGraph, dependencyKey } from "../cad/document/dependencyGraph";
import { planTimelineMove } from "../cad/document/timelineEditing";
import { evaluateParameters } from "../cad/parameters/expressionEvaluator";
import { resolveDocumentPlanes } from "../cad/sketch/planes";
import { applyCadCommand } from "../commands/cadCommandOperations";
import { appendProject } from "../persistence/appendProject";
import { serializeProject } from "../persistence/exportProject";
import { importProjectText } from "../persistence/projectCodec";

const saved = readFileSync("src/persistence/fixtures/schema-v34.pcaddoc", "utf8");
const resolve = (document: CadDocument) =>
  resolveDocumentPlanes(document, evaluateParameters(document.parameters).values, undefined, true);

describe("associative construction planes", () => {
  it("round trips all three reference types and remaps their owners when inserted", () => {
    const source = importProjectText(saved);
    const serialized = serializeProject(source);
    expect(serializeProject(importProjectText(serialized))).toBe(serialized);
    const planes = resolve(source);
    expect([...planes.errors]).toEqual([]);
    expect(planes.transforms.get("angle")?.origin.z).toBe(5);
    expect(planes.transforms.get("angle")?.normal.y).toBeCloseTo(-Math.SQRT1_2);
    expect(planes.transforms.get("mid")?.origin.z).toBe(2.5);
    expect(planes.transforms.get("normal")?.normal.x).toBe(1);
    const copy = appendProject(createEmptyDocument(), source).document;
    const placed = resolve(copy);
    expect([...placed.errors]).toEqual([]);
    for (const id of ["angle", "mid", "normal"]) {
      const inserted = Object.keys(copy.sketches).find(key => key.endsWith(`:${id}`))!;
      expect(placed.transforms.get(inserted)).toEqual(planes.transforms.get(id));
      expect(copy.sketches[inserted].plane).not.toEqual(source.sketches[id].plane);
    }
  });

  it("keeps authored angle units and stable parameter dependencies on edit and rename", () => {
    const source = importProjectText(saved);
    const renamed = applyCadCommand(source, {
      command: "cad.parameter.update", arguments: { parameterId: "tilt-parameter", name: "inclination" },
    }).document;
    const inputs = buildDependencyGraph(renamed).inputs.get(dependencyKey("sketch", "angle"));
    expect(inputs?.map(edge => edge.from)).toEqual(expect.arrayContaining([dependencyKey("feature", "base"), dependencyKey("parameter", "tilt-parameter")]));
    expect(resolve(renamed).transforms.get("angle")?.normal.y).toBeCloseTo(-Math.SQRT1_2);
    const repaired = applyCadCommand(renamed, {
      command: "cad.sketch.repairConstructionPlane",
      arguments: { sketchId: "angle", plane: { type: "angle", angle: "-30", edge: { featureId: "base", role: "endCapPerimeter", sourceEntityId: "side0" } } },
    }).document;
    expect(repaired.sketches.angle.plane).toMatchObject({ angle: { expression: "-30", authoredUnit: "deg" } });
    expect(resolve(repaired).transforms.get("angle")?.normal.y).toBeCloseTo(0.5);
  });

  it("rejects oblique midplanes and non-upstream path normal references", () => {
    const source = importProjectText(saved);
    expect(() => applyCadCommand(source, {
      command: "cad.sketch.repairConstructionPlane", arguments: {
        sketchId: "mid", plane: { type: "midplane", firstFace: { featureId: "base", stableFaceId: "extrude:base:endCap" },
          secondFace: { featureId: "base", stableFaceId: "extrude:base:side:side0" } },
      },
    })).toThrow(/two parallel/);
    const reorder = planTimelineMove(source, { documentId: source.id, kind: "sketch", id: "angle" }, "earlier");
    expect(reorder.reason).toMatch(/after sketch plane owner Base/);
    expect(() => applyCadCommand(source, {
      command: "cad.sketch.repairConstructionPlane", arguments: {
        sketchId: "normal", plane: { type: "pathNormal", pathSketchId: "normal", pathEntityId: "side0" },
      },
    })).toThrow(/upstream path sketch/);
  });

  it("rejects malformed or pre-versioned associative planes during import", () => {
    const raw = JSON.parse(saved);
    raw.sketches.angle.plane.edge.role = "side";
    expect(() => importProjectText(JSON.stringify(raw))).toThrow(/invalid sketch plane/i);
    const legacy = { ...JSON.parse(saved), schemaVersion: 33 };
    expect(() => importProjectText(JSON.stringify(legacy))).toThrow(/schema 34 or later/);
  });
});
