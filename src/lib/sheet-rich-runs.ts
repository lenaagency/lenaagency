import { inflateRawSync } from "node:zlib";
import type { ExportTitle } from "@/lib/types";
import { SHEET_RUNS_MARK } from "@/lib/sheet-rich-text";

const TITLES_GID = "411705756";
const RICH_FIELDS = ["coverCopy", "coverCopyKo", "synopsis", "synopsisKo"] as const;

type RichField = (typeof RICH_FIELDS)[number];

type Rgb = { red?: number; green?: number; blue?: number };

/** Same shape as the Sheets API `textFormatRuns` entry. */
export type TextFormatRun = {
  startIndex?: number;
  format?: {
    bold?: boolean;
    italic?: boolean;
    foregroundColor?: Rgb;
    foregroundColorStyle?: { rgbColor?: Rgb };
  };
};

type RichCells = Partial<Record<RichField, string>>;

function escapeText(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function colorFromRgb(rgb: Rgb | undefined): string | null {
  if (!rgb) return null;
  const r = Math.round(Math.min(1, Math.max(0, rgb.red ?? 0)) * 255);
  const g = Math.round(Math.min(1, Math.max(0, rgb.green ?? 0)) * 255);
  const b = Math.round(Math.min(1, Math.max(0, rgb.blue ?? 0)) * 255);
  if (r + g + b < 24) return null;
  return `#${[r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("")}`;
}

function runStyle(format: TextFormatRun["format"]): string {
  if (!format) return "";
  const parts: string[] = [];
  if (format.bold) parts.push("font-weight:bold");
  if (format.italic) parts.push("font-style:italic");
  const color = colorFromRgb(
    format.foregroundColorStyle?.rgbColor || format.foregroundColor
  );
  if (color) parts.push(`color:${color}`);
  return parts.join(";");
}

/**
 * Turn Sheets textFormatRuns into sanitized span/br HTML.
 * Returns null when nothing is bold, italic, or a non-default color,
 * so unformatted cells keep their existing text.
 */
export function textFormatRunsToHtml(
  text: string,
  runs: TextFormatRun[] | null | undefined
): string | null {
  if (!text || !runs?.length) return null;
  const styled = runs.some((run) => runStyle(run.format));
  if (!styled) return null;

  const points = runs
    .map((run) => ({
      start: Math.max(0, run.startIndex ?? 0),
      style: runStyle(run.format),
    }))
    .sort((a, b) => a.start - b.start);

  let html = "";
  for (let i = 0; i < points.length; i++) {
    const start = points[i].start;
    const end = i + 1 < points.length ? points[i + 1].start : text.length;
    if (end <= start || start >= text.length) continue;
    const chunk = text.slice(start, Math.min(end, text.length));
    const body = escapeText(chunk).replace(/\n/g, "<br />");
    html += points[i].style
      ? `<span style="${points[i].style}">${body}</span>`
      : body;
  }
  const first = points[0]?.start ?? 0;
  if (first > 0) {
    html = escapeText(text.slice(0, first)).replace(/\n/g, "<br />") + html;
  }
  return html ? `${SHEET_RUNS_MARK}${html}` : null;
}

function decodeXml(value: string): string {
  return value
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) =>
      String.fromCodePoint(parseInt(n, 16))
    )
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function flagOn(xml: string, tag: string): boolean {
  const match = xml.match(new RegExp(`<${tag}\\b([^>]*)\\/?>`, "i"));
  if (!match) return false;
  return !/val\s*=\s*"(?:0|false)"/i.test(match[1] || "");
}

function runsFromOoxml(si: string): { text: string; runs: TextFormatRun[] } | null {
  if (!si.includes("<r>") && !si.includes("<r ")) return null;
  const parts = si.match(/<r\b[^>]*>[\s\S]*?<\/r>/g) || [];
  let text = "";
  const runs: TextFormatRun[] = [];
  for (const part of parts) {
    const pr = part.match(/<rPr\b[^>]*>[\s\S]*?<\/rPr>/)?.[0] || "";
    const chunks = [...part.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((m) =>
      decodeXml(m[1])
    );
    const piece = chunks.join("");
    const format: TextFormatRun["format"] = {};
    if (flagOn(pr, "b")) format.bold = true;
    if (flagOn(pr, "i")) format.italic = true;
    const rgb = pr.match(/\brgb="([0-9A-Fa-f]{6,8})"/);
    if (rgb) {
      const hex = rgb[1].length === 8 ? rgb[1].slice(2) : rgb[1];
      const n = parseInt(hex, 16);
      format.foregroundColor = {
        red: ((n >> 16) & 255) / 255,
        green: ((n >> 8) & 255) / 255,
        blue: (n & 255) / 255,
      };
    }
    runs.push({ startIndex: text.length, format });
    text += piece;
  }
  return { text, runs };
}

function readZipEntries(buf: Buffer): Map<string, Buffer> {
  const out = new Map<string, Buffer>();
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return out;
  const count = buf.readUInt16LE(eocd + 10);
  let offset = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < count && offset + 46 <= buf.length; n++) {
    if (buf.readUInt32LE(offset) !== 0x02014b50) break;
    const method = buf.readUInt16LE(offset + 10);
    const compSize = buf.readUInt32LE(offset + 20);
    const nameLen = buf.readUInt16LE(offset + 28);
    const extraLen = buf.readUInt16LE(offset + 30);
    const commentLen = buf.readUInt16LE(offset + 32);
    const local = buf.readUInt32LE(offset + 42);
    const name = buf
      .slice(offset + 46, offset + 46 + nameLen)
      .toString("utf8");
    offset += 46 + nameLen + extraLen + commentLen;
    if (local + 30 > buf.length || buf.readUInt32LE(local) !== 0x04034b50) continue;
    const localName = buf.readUInt16LE(local + 26);
    const localExtra = buf.readUInt16LE(local + 28);
    const start = local + 30 + localName + localExtra;
    const compressed = buf.slice(start, start + compSize);
    try {
      const data =
        method === 0
          ? compressed
          : method === 8
            ? inflateRawSync(compressed)
            : Buffer.alloc(0);
      out.set(name, data);
    } catch {
      /* skip a bad entry */
    }
  }
  return out;
}

function colIndex(letters: string): number {
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

function sharedStrings(xml: string): Array<{ text: string; html: string | null }> {
  const items = xml.match(/<si\b[^>]*>[\s\S]*?<\/si>/g) || [];
  return items.map((si) => {
    const rich = runsFromOoxml(si);
    if (rich) {
      return { text: rich.text, html: textFormatRunsToHtml(rich.text, rich.runs) };
    }
    const text = [...si.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)]
      .map((m) => decodeXml(m[1]))
      .join("");
    return { text, html: null };
  });
}

/** Read cover copy / synopsis rich text from a Titles-tab xlsx export. */
export function richFieldsFromXlsx(buf: Buffer): Map<string, RichCells> {
  const entries = readZipEntries(buf);
  const stringsXml = entries.get("xl/sharedStrings.xml");
  const sheetXml = [...entries.keys()]
    .filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/.test(name))
    .sort()
    .map((name) => entries.get(name))
    .find(Boolean);
  const out = new Map<string, RichCells>();
  if (!stringsXml || !sheetXml) return out;

  const strings = sharedStrings(stringsXml.toString("utf8"));
  const sheet = sheetXml.toString("utf8");
  const rows = [...sheet.matchAll(/<row\b[^>]*\br="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)];
  let header: string[] = [];

  for (const row of rows) {
    const cells = new Map<number, { text: string; html: string | null }>();
    const chunks = row[2].match(/<c\b[^>]*>[\s\S]*?<\/c>|<c\b[^>]*\/>/g) || [];
    for (const cell of chunks) {
      const ref = cell.match(/\br="([A-Z]+)\d+"/);
      if (!ref) continue;
      const index = colIndex(ref[1]);
      const kind = cell.match(/\bt="([^"]+)"/)?.[1] || "";
      if (kind === "s") {
        const at = Number(cell.match(/<v>(\d+)<\/v>/)?.[1]);
        const item = strings[at];
        if (item) cells.set(index, item);
      } else if (kind === "inlineStr") {
        const rich = runsFromOoxml(cell);
        const text = rich
          ? rich.text
          : [...cell.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)]
              .map((m) => decodeXml(m[1]))
              .join("");
        cells.set(index, {
          text,
          html: rich ? textFormatRunsToHtml(text, rich.runs) : null,
        });
      }
    }
    if (row[1] === "1") {
      header = [];
      for (const [index, cell] of cells) header[index] = cell.text.trim();
      continue;
    }
    const idAt = header.indexOf("id");
    const id = (idAt >= 0 ? cells.get(idAt)?.text : "")?.trim();
    if (!id) continue;
    const rich: RichCells = {};
    for (const field of RICH_FIELDS) {
      const at = header.indexOf(field);
      const html = at >= 0 ? cells.get(at)?.html : null;
      if (html) rich[field] = html;
    }
    if (Object.keys(rich).length) out.set(id, rich);
  }
  return out;
}

function applyRich(titles: ExportTitle[], rich: Map<string, RichCells>): ExportTitle[] {
  if (!rich.size) return titles;
  return titles.map((book) => {
    const extra = rich.get(book.id);
    if (!extra) return book;
    return { ...book, ...extra };
  });
}

async function richFieldsFromApi(spreadsheetId: string, apiKey: string) {
  const url = new URL(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}`
  );
  url.searchParams.set("includeGridData", "true");
  url.searchParams.set("ranges", "Titles!A1:AO400");
  url.searchParams.set(
    "fields",
    "sheets.data.rowData.values(formattedValue,textFormatRuns)"
  );
  url.searchParams.set("key", apiKey);
  const res = await fetch(`${url.origin}${url.pathname}?${url.searchParams}`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Sheets API ${res.status}`);
  const data = (await res.json()) as {
    sheets?: Array<{
      data?: Array<{
        rowData?: Array<{
          values?: Array<{
            formattedValue?: string;
            textFormatRuns?: TextFormatRun[];
          }>;
        }>;
      }>;
    }>;
  };
  const rows = data.sheets?.[0]?.data?.[0]?.rowData || [];
  const header = (rows[0]?.values || []).map((cell) =>
    (cell.formattedValue || "").trim()
  );
  const out = new Map<string, RichCells>();
  const idAt = header.indexOf("id");
  if (idAt < 0) return out;
  for (const row of rows.slice(1)) {
    const values = row.values || [];
    const id = (values[idAt]?.formattedValue || "").trim();
    if (!id) continue;
    const rich: RichCells = {};
    for (const field of RICH_FIELDS) {
      const at = header.indexOf(field);
      const cell = at >= 0 ? values[at] : undefined;
      const html = textFormatRunsToHtml(
        cell?.formattedValue || "",
        cell?.textFormatRuns
      );
      if (html) rich[field] = html;
    }
    if (Object.keys(rich).length) out.set(id, rich);
  }
  return out;
}

function xlsxUrl(): string | null {
  const fromEnv = process.env.GOOGLE_SHEETS_ID?.trim();
  const fromCsv = (process.env.GOOGLE_SHEETS_EXPORT_CSV_URL || "").match(
    /\/spreadsheets\/d\/([^/]+)/
  )?.[1];
  const id = fromEnv || fromCsv;
  if (!id) return null;
  const gid = process.env.GOOGLE_SHEETS_GID?.trim();
  const titlesGid = !gid || gid === "0" ? TITLES_GID : gid;
  return `https://docs.google.com/spreadsheets/d/${id}/export?format=xlsx&gid=${titlesGid}`;
}

/**
 * Replace cover copy and synopsis with Sheets rich text when a cell has
 * bold, italic, or a text color. Other fields, and plain cells, stay as they are.
 */
export async function overlayCoverSynopsisRichText(
  titles: ExportTitle[]
): Promise<ExportTitle[]> {
  if (!titles.length) return titles;
  try {
    const id =
      process.env.GOOGLE_SHEETS_ID?.trim() ||
      (process.env.GOOGLE_SHEETS_EXPORT_CSV_URL || "").match(
        /\/spreadsheets\/d\/([^/]+)/
      )?.[1];
    const apiKey =
      process.env.GOOGLE_SHEETS_API_KEY?.trim() ||
      process.env.GOOGLE_API_KEY?.trim();
    if (id && apiKey) {
      return applyRich(titles, await richFieldsFromApi(id, apiKey));
    }
    const url = xlsxUrl();
    if (!url) return titles;
    const res = await fetch(`${url}${url.includes("?") ? "&" : "?"}_=${Date.now()}`, {
      cache: "no-store",
      headers: { "User-Agent": "LENA-Agency-Site/1.0" },
    });
    if (!res.ok) return titles;
    const buf = Buffer.from(await res.arrayBuffer());
    return applyRich(titles, richFieldsFromXlsx(buf));
  } catch (err) {
    console.error(
      "[export-titles] rich text",
      err instanceof Error ? err.message : err
    );
    return titles;
  }
}
