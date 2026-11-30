import { STYLES, type DrawingSheet, type SheetPath, type SheetText } from "../cad/inspection/drawingSheet";

const MM_PER_POINT = 25.4 / 72;
const A3_WIDTH = 420;
const A3_HEIGHT = 297;
const MARGIN = 8;
const ENCODER = new TextEncoder();
const EXPORT_MAX_BYTES = 16 * 1024 * 1024;
const format = (value: number) => value.toFixed(3);

function encodeExport(value: string): ArrayBuffer {
  const bytes = ENCODER.encode(value);
  if (bytes.byteLength > EXPORT_MAX_BYTES)
    throw new Error("Drawing exceeds the 16 MiB export limit. Select a simpler part.");
  return bytes.buffer;
}

/** Both formats use the same fitted A3 paper-space coordinates. */
function pageTransform(sheet: DrawingSheet) {
  const scale = Math.min((A3_WIDTH - 2 * MARGIN) / sheet.width, (A3_HEIGHT - 2 * MARGIN) / sheet.height);
  const side = (A3_WIDTH - sheet.width * scale) / 2;
  const bottom = (A3_HEIGHT - sheet.height * scale) / 2;
  return {
    scale,
    x: (value: number) => side + value * scale,
    y: (value: number) => bottom + (sheet.height - value) * scale,
  };
}

const ASCII_REPLACEMENTS: Record<string, string> = { "−": "-", "–": "-", "—": "-", "…": "..." };

function pdfLiteral(value: string) {
  // These scripts can be read with the built-in Helvetica/WinAnsi font. The
  // byte escapes keep stream and cross-reference offsets independent of UTF-8.
  const encoded = Array.from(value, character => {
    const code = character.charCodeAt(0);
    if (code >= 32 && code < 127) return character.replace(/[\\()]/g, "\\$&");
    if (code >= 160 && code <= 255) return `\\${code.toString(8).padStart(3, "0")}`;
    return ASCII_REPLACEMENTS[character] ?? "?";
  }).join("");
  return `(${encoded})`;
}

function pdfColor(hex: string) {
  return [1, 3, 5].map(start => format(Number.parseInt(hex.slice(start, start + 2), 16) / 255)).join(" ");
}

function pdfPage(sheet: DrawingSheet) {
  const page = pageTransform(sheet);
  const x = (value: number) => format(page.x(value) / MM_PER_POINT);
  const y = (value: number) => format(page.y(value) / MM_PER_POINT);
  const path = (mark: SheetPath) => mark.subpaths.map(line =>
    line.map(([a, b], index) => `${x(a)} ${y(b)} ${index === 0 ? "m" : "l"}`).join("\n") + (mark.closed ? "\nh" : "")
  ).join("\n");
  const units = (value: number) => format(value * page.scale / MM_PER_POINT);
  function text(mark: SheetText) {
    const size = mark.size, extent = mark.value.length * size * 0.26, offset = mark.center ? extent : 0;
    const matrix = mark.rotate ? `0 1 -1 0 ${x(mark.x)} ${y(mark.y + offset)}` : `1 0 0 1 ${x(mark.x - offset)} ${y(mark.y)}`;
    return `BT /F1 ${units(size)} Tf ${matrix} Tm ${pdfLiteral(mark.value)} Tj ET`;
  }
  const content = ["1 J", "0.09 0.18 0.22 rg"];
  for (const { marks } of sheet.groups) for (const mark of marks) {
    if (mark.type === "text") { content.push(text(mark)); continue; }
    const style = STYLES[mark.layer];
    const lines = path(mark);
    if (!lines) continue;
    if (mark.hatch) {
      // The even-odd clip preserves the holes in section loops.
      const points = mark.subpaths.flat();
      const left = Math.min(...points.map(point => point[0]));
      const right = Math.max(...points.map(point => point[0]));
      const top = Math.min(...points.map(point => point[1]));
      const bottom = Math.max(...points.map(point => point[1]));
      content.push("q", lines, "W* n", "0.5 0.59 0.61 RG", `${units(0.7)} w`);
      for (let start = left - (bottom - top); start <= right; start += 9) {
        content.push(`${x(start)} ${y(bottom)} m ${x(start + bottom - top)} ${y(top)} l S`);
      }
      content.push("Q");
    }
    content.push(`${pdfColor(style.stroke)} RG`, `${units(style.width)} w`, lines, "S");
  }
  return content.join("\n");
}

export function exportDrawingPdf(sheet: DrawingSheet): ArrayBuffer {
  const stream = pdfPage(sheet);
  const width = format(A3_WIDTH / MM_PER_POINT), height = format(A3_HEIGHT / MM_PER_POINT);
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((body, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
    return offset;
  });
  const start = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.map(offset => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  return encodeExport(pdf + `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`);
}

function dxfLiteral(value: string) {
  // Keep every TEXT value on one physical line. Escaping backslashes prevents
  // user text from becoming a DXF Unicode escape or formatting directive.
  return value.replace(/[\\%\x00-\x1f\u007f-\uffff]/g, character => {
    const code = character.charCodeAt(0);
    return code < 32 ? " " : `\\U+${code.toString(16).padStart(4, "0").toUpperCase()}`;
  });
}

export function exportDrawingDxf(sheet: DrawingSheet): ArrayBuffer {
  const page = pageTransform(sheet);
  const layers = Object.keys(STYLES);
  const entries: string[] = [
    "0", "SECTION", "2", "HEADER", "9", "$ACADVER", "1", "AC1015",
    "9", "$INSUNITS", "70", "4", "0", "ENDSEC",
    "0", "SECTION", "2", "TABLES", "0", "TABLE", "2", "LAYER", "70", String(layers.length),
  ];
  for (const layer of layers) {
    entries.push("0", "LAYER", "100", "AcDbSymbolTableRecord", "100", "AcDbLayerTableRecord",
      "2", layer, "70", "0", "62", "7", "6", "CONTINUOUS");
  }
  entries.push("0", "ENDTAB", "0", "ENDSEC", "0", "SECTION", "2", "ENTITIES");
  const x = (value: number) => format(page.x(value)), y = (value: number) => format(page.y(value));
  for (const { marks } of sheet.groups) for (const mark of marks) {
    if (mark.type === "text") {
      entries.push("0", "TEXT", "100", "AcDbEntity", "8", mark.layer, "100", "AcDbText",
        "10", x(mark.x), "20", y(mark.y), "30", "0", "40", format(mark.size * page.scale),
        "1", dxfLiteral(mark.value), "50", mark.rotate ? "90" : "0");
      if (mark.center)
        entries.push("72", "1", "11", x(mark.x), "21", y(mark.y), "31", "0");
      entries.push("100", "AcDbText", "73", "0");
      continue;
    }
    for (const points of mark.subpaths) {
      const segments = points.length - (mark.closed ? 0 : 1);
      for (let index = 0; index < segments; index++) {
        const [a, b] = points[index], [c, d] = points[(index + 1) % points.length];
        entries.push("0", "LINE", "100", "AcDbEntity", "8", mark.layer, "100", "AcDbLine",
          "10", x(a), "20", y(b), "30", "0", "11", x(c), "21", y(d), "31", "0");
      }
    }
  }
  entries.push("0", "ENDSEC", "0", "EOF", "");
  return encodeExport(entries.join("\r\n"));
}
