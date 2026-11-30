import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { importProjectText } from "../persistence/projectCodec";
import { serializeProject } from "../persistence/exportProject";

it("migrates a legacy single Sweep path without changing its authored reference", () => {
  const text = readFileSync("docs/examples/36-cable-routing-sweep.pcaddoc", "utf8");
  const legacy = JSON.parse(text);
  const migrated = importProjectText(text);
  expect(migrated.features[0]).toMatchObject({
    id: legacy.features[0].id, pathEntityIds: [legacy.features[0].pathEntityId],
  });
  expect(serializeProject(migrated)).not.toContain('"pathEntityId"');
});

it("round-trips ordered Sweep references and rejects duplicated or oversized paths", () => {
  const text = readFileSync("src/persistence/fixtures/schema-v32.pcaddoc", "utf8");
  const model = importProjectText(text);
  expect(model.features[0]).toMatchObject({ pathEntityIds: ["route-inlet", "arc_255c0a91", "route-outlet"] });
  expect(importProjectText(serializeProject(model))).toEqual(model);
  for (const invalid of [[], ["route-inlet", "route-inlet"], Array.from({ length: 17 }, (_, i) => String(i))]) {
    const document = JSON.parse(text);
    document.features[0].pathEntityIds = invalid;
    expect(() => importProjectText(JSON.stringify(document))).toThrow(/valid profile or path references/);
  }
});
