import { stepSourceDiagnostic } from "./stepImportSource";

// The pinned PlainSolid exporter writes a complete DATA graph per independent
// body, with disjoint entity IDs. Keep every entity and its original values.
const PLAIN_SOLID_HEADER = [
  "ISO-10303-21;", "HEADER;",
  "FILE_DESCRIPTION(('PlainSolid exact independent bodies'),'2;1');",
  "FILE_NAME('','',(''),(''),'PlainSolid','PlainSolid','');",
  "FILE_SCHEMA(('CONFIG_CONTROL_DESIGN'));", "ENDSEC;", "DATA;", "",
].join("\n");
const FOOTER = "ENDSEC;\nEND-ISO-10303-21;";
const MAX_INDEPENDENT_SOLIDS = 32;
const SHAPE_ROOT = /^(ADVANCED|FACETED)_BREP_SHAPE_REPRESENTATION\(/;

interface StepEntity {
  line: string;
  references: number[];
  dependents: number[];
}

export function partitionStepImportSource(source: string): string[] {
  const diagnostic = stepSourceDiagnostic(source);
  if (diagnostic) throw new Error(diagnostic);
  const canonical = source.replace(/\r\n/g, "\n").trimEnd();
  if (!canonical.startsWith(PLAIN_SOLID_HEADER)) return [source];

  const invalidGraph = (message: string) => new Error(`Cannot separate STEP solids: ${message}`);
  if (!canonical.endsWith(`\n${FOOTER}`))
    throw invalidGraph("the independent geometry section is incomplete.");

  const entities = new Map<number, StepEntity>();
  const roots: number[] = [];
  const data = canonical.slice(PLAIN_SOLID_HEADER.length, -FOOTER.length - 1);
  for (const line of data.split("\n")) {
    const entity = /^#([1-9]\d*)=(.+);$/.exec(line);
    if (!entity) throw invalidGraph("expected one complete entity record per line.");
    const id = Number(entity[1]);
    if (!Number.isSafeInteger(id) || entities.has(id))
      throw invalidGraph("a geometry entity has an invalid or duplicate identifier.");
    // Hash-prefixed digits inside STEP strings are label text, not references.
    const body = entity[2].replace(/'(?:[^']|'')*'/g, "()");
    if (body.includes("'") || body.includes(";") || body.includes("/*"))
      throw invalidGraph("a geometry entity contains unsupported record syntax.");
    const references = Array.from(body.matchAll(/#([1-9]\d*)/g), match => Number(match[1]));
    entities.set(id, { line, references, dependents: [] });
    if (SHAPE_ROOT.test(body)) roots.push(id);
  }
  if (!roots.length || roots.length > MAX_INDEPENDENT_SOLIDS)
    throw invalidGraph(`choose a file with 1–${MAX_INDEPENDENT_SOLIDS} independent shape representations.`);
  if (roots.length === 1) return [source];

  // Treat references as undirected links to include product information that
  // points at a geometric root rather than being pointed to by it.
  for (const [id, entity] of entities) {
    for (const ref of entity.references) {
      const target = entities.get(ref);
      if (!target) throw invalidGraph(`entity #${id} refers to missing entity #${ref}.`);
      target.dependents.push(id);
    }
  }

  const groupFor = new Map<number, number>();
  const groups = roots.map((root, index): string[] => {
    const pending = [root];
    while (pending.length) {
      const id = pending.pop()!;
      const previous = groupFor.get(id);
      if (previous === index) continue;
      if (previous !== undefined)
        throw invalidGraph("shape representations share entities. Export independent, world-positioned solids.");
      groupFor.set(id, index);
      const { references, dependents } = entities.get(id)!;
      for (const linked of references) pending.push(linked);
      for (const linked of dependents) pending.push(linked);
    }
    return [];
  });
  if (groupFor.size !== entities.size)
    throw invalidGraph("the file contains geometry or metadata outside the independent solids.");
  for (const [id, { line }] of entities) groups[groupFor.get(id)!].push(line);
  return groups.map(lines => `${PLAIN_SOLID_HEADER}${lines.join("\n")}\n${FOOTER}\n`);
}
