import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CURRENT_SCHEMA_VERSION } from "../cad/document/schema";
import { partitionStepImportSource } from "../cad/document/partitionStepImportSource";
import { STEP_IMPORT_MAX_BYTES, stepSourceDiagnostic } from "../cad/document/stepImportSource";
import { importProjectText } from "../persistence/projectCodec";
import { serializeProject } from "../persistence/exportProject";

const fixture = (version: number) => readFileSync(`src/persistence/fixtures/schema-v${version}.pcaddoc`, "utf8");

describe("portable STEP source storage", () => {
  it("opens the schema 20 project without changing configurations and keeps the schema 21 import portable", () => {
    const previous = JSON.parse(fixture(20));
    const migrated = importProjectText(fixture(20));
    expect(migrated.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(migrated.configurations?.map(item => item.id)).toEqual(previous.configurations.map((item: { id: string }) => item.id));
    const imported = importProjectText(fixture(21));
    const feature = imported.features[0];
    expect(feature.type).toBe("stepImport");
    expect(importProjectText(serializeProject(imported))).toEqual(imported);
    expect(serializeProject(imported)).not.toMatch(/kernelHandle|geometryAssertions|nativeStepExport/);
  });
  it("rejects over-budget embedded STEP data and malformed source fields before rebuilding", () => {
    const parsed = JSON.parse(fixture(21));
    const original = parsed.features[0];
    expect(stepSourceDiagnostic(original.stepSource.replace("#1 =", "\u0000#1 ="))).toContain("plain-text");
    const oversized = original.stepSource + " ".repeat(STEP_IMPORT_MAX_BYTES);
    expect(() => importProjectText(JSON.stringify({ ...parsed, features: [{ ...original, stepSource: oversized }] }))).toThrow(/512 KiB/);
    expect(() => importProjectText(JSON.stringify({ ...parsed, features: [{ ...original, stepSource: { uri: "file:///other.step" } }] }))).toThrow(/STEP source is empty or missing/);
    const padded = original.stepSource.padEnd(STEP_IMPORT_MAX_BYTES, " ");
    expect(() => importProjectText(JSON.stringify({ ...parsed, features: Array.from({ length: 5 }, (_, index) => ({
      ...original, id: `imported-${index}`, timelineStep: index + 1, stepSource: padded,
    })) }))).toThrow(/2 MiB total embedded STEP source limit/);
  });
});

// This tests grouping only; the browser acceptance test reads actual native
// exports through the full native validation path.
const independentSource = (...entities: string[]) => [
  "ISO-10303-21;", "HEADER;",
  "FILE_DESCRIPTION(('PlainSolid exact independent bodies'),'2;1');",
  "FILE_NAME('','',(''),(''),'PlainSolid','PlainSolid','');",
  "FILE_SCHEMA(('CONFIG_CONTROL_DESIGN'));", "ENDSEC;", "DATA;",
  ...entities, "ENDSEC;", "END-ISO-10303-21;", "",
].join("\n");
const firstGraph = [
  "#1=MANIFOLD_SOLID_BREP('first has ''quoted #7'' label',$);",
  "#2=ADVANCED_BREP_SHAPE_REPRESENTATION('',(#1),$);",
  "#3=SHAPE_DEFINITION_REPRESENTATION($,#2);",
];
const secondGraph = [
  "#5=FACETED_BREP('second',$);",
  "#6=FACETED_BREP_SHAPE_REPRESENTATION('',(#5),$);",
  "#7=SHAPE_DEFINITION_REPRESENTATION($,#6);",
];

describe("independent STEP transfer graphs", () => {
  it("retains every record in native export order and ignores references in labels", () => {
    const source = independentSource(...firstGraph, ...secondGraph).replace(/\n/g, "\r\n");
    expect(partitionStepImportSource(source)).toEqual([
      independentSource(...firstGraph),
      independentSource(...secondGraph),
    ]);
    const original = JSON.parse(fixture(21)).features[0].stepSource as string;
    expect(partitionStepImportSource(original)).toEqual([original]);
  });

  it("rejects missing, shared, detached and duplicate geometry records", () => {
    expect(() => partitionStepImportSource(independentSource(
      ...firstGraph, ...secondGraph, "#8=SHAPE_REPRESENTATION_RELATIONSHIP('','',#2,#6);",
    ))).toThrow(/share entities/);
    expect(() => partitionStepImportSource(independentSource(
      ...firstGraph, ...secondGraph, "#8=CARTESIAN_POINT('',(1.,2.,3.));",
    ))).toThrow(/outside the independent solids/);
    expect(() => partitionStepImportSource(independentSource(...firstGraph, ...secondGraph.slice(1))))
      .toThrow(/missing entity #5/);
    expect(() => partitionStepImportSource(independentSource(...firstGraph, ...secondGraph, firstGraph[0])))
      .toThrow(/duplicate identifier/);
  });
});
