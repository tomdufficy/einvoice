import { strFromU8, unzipSync } from "fflate";

/**
 * Minimal .xlsx reader: sheet names, cell values as Excel last saved them, formulas, and header/footer text.
 * It reads the file's own stored values and never recalculates formulas.
 */
export interface Cell {
  ref: string;   // e.g. "F24"
  row: number;   // 1-based
  col: number;   // 0-based (A = 0)
  value: string | number | boolean | undefined;
  formula?: string;
}

export interface Sheet {
  name: string;
  /** All cells with a value or formula, in reading order (row by row, left to right). */
  cells: Cell[];
  at(row: number, col: number): Cell | undefined;
  /** Page header and footer texts, with Excel's &-codes removed. */
  headerFooter: string[];
}

export interface Workbook {
  sheets: Sheet[];
  /** Mac Excel's 1904 date system: date serials count from 1904-01-01. */
  date1904: boolean;
}

/** An error the user can act on, in English and German. */
export class ReadError extends Error {
  constructor(message: string, readonly de: string) {
    super(message);
  }
}

const MAX_BYTES = 20_000_000;
/** Limit on the unpacked size, so a crafted file cannot freeze the browser. */
const MAX_UNPACKED = 100_000_000;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
export const unescapeXml = (s: string) =>
  s
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) =>
      e[0] === "#"
        ? String.fromCodePoint(e[1]?.toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10))
        : (ENTITIES[e] ?? m))
    .replace(/_x([0-9A-Fa-f]{4})_/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)));

const attrs = (s: string) => Object.fromEntries([...s.matchAll(/([\w:]+)="([^"]*)"/g)].map((m) => [m[1]!, unescapeXml(m[2]!)]));

/** Text of all <t> runs, without phonetic hints. */
const runText = (xml: string) =>
  [...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "").matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((m) => unescapeXml(m[1]!)).join("");

export function colIndex(letters: string): number {
  let n = 0;
  for (const ch of letters.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/** Excel's header/footer codes (&L, &C, &P, &"Font,Style", &9 …) → plain text parts. */
function headerFooterText(s: string): string[] {
  return s
    .split(/&[LCR]/)
    .map((p) => p.replace(/&"[^"]*"/g, "").replace(/&\d+/g, "").replace(/&[A-Za-z&]/g, " ").trim())
    .filter(Boolean);
}

export function readXlsx(bytes: Uint8Array): Workbook {
  if (bytes.length > MAX_BYTES) throw new ReadError("The file is larger than 20 MB.", "Die Datei ist größer als 20 MB.");
  // Password-protected workbooks and old .xls files are not zip files but OLE containers (D0 CF 11 E0).
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0)
    throw new ReadError("The file is password-protected or an old .xls file. Save it in Excel as \"Excel Workbook (.xlsx)\" without a password.",
      "Die Datei ist passwortgeschützt oder eine alte .xls-Datei. Bitte in Excel ohne Passwort als „Excel-Arbeitsmappe (.xlsx)“ speichern.");
  let files: Record<string, Uint8Array>;
  let unpacked = 0;
  try {
    files = unzipSync(bytes, {
      filter: (f) => {
        if (!(f.name.endsWith(".xml") || f.name.endsWith(".rels"))) return false;
        unpacked += f.originalSize;
        if (unpacked > MAX_UNPACKED) throw new Error("too large");
        return true;
      },
    });
  } catch (e) {
    if (e instanceof Error && e.message === "too large") throw new ReadError("The workbook is too large to read (over 100 MB unpacked).", "Die Arbeitsmappe ist zu groß (über 100 MB entpackt).");
    throw notXlsx();
  }
  const text = (path: string) => (files[path] ? strFromU8(files[path]!) : undefined);
  const workbook = text("xl/workbook.xml");
  if (!workbook) throw notXlsx();

  const rels = new Map(
    [...(text("xl/_rels/workbook.xml.rels") ?? "").matchAll(/<Relationship\b([^>]*)\/?>/g)].map((m) => {
      const a = attrs(m[1]!);
      const target = a.Target!.startsWith("/") ? a.Target!.slice(1) : `xl/${a.Target}`;
      return [a.Id!, target];
    }),
  );
  const shared = [...(text("xl/sharedStrings.xml") ?? "").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => runText(m[1]!));

  const sheets: Sheet[] = [];
  for (const m of workbook.matchAll(/<sheet\b([^>]*)\/>/g)) {
    const a = attrs(m[1]!);
    const xml = text(rels.get(a["r:id"]!) ?? "");
    if (!xml) continue;
    const cells: Cell[] = [];
    for (const c of xml.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ca = attrs(c[1]!);
      const body = c[2] ?? "";
      const pos = /^([A-Z]+)(\d+)$/.exec(ca.r ?? "");
      if (!pos) continue;
      const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
      const f = /<f\b[^>]*>([\s\S]*?)<\/f>/.exec(body)?.[1] ?? (/<f\b[^>]*\/>/.test(body) ? "" : undefined);
      let value: Cell["value"];
      switch (ca.t) {
        case "s": value = v === undefined ? undefined : shared[Number(v)]; break;
        case "str": value = v === undefined ? undefined : unescapeXml(v); break;
        case "inlineStr": value = runText(body); break;
        case "b": value = v === "1"; break;
        case "e": value = undefined; break;
        default: value = v === undefined ? undefined : Number(v);
      }
      if (typeof value === "string" && value.trim() === "") value = undefined;
      if (value === undefined && f === undefined) continue;
      cells.push({ ref: ca.r!, row: Number(pos[2]), col: colIndex(pos[1]!), value, ...(f !== undefined ? { formula: unescapeXml(f) } : {}) });
    }
    const index = new Map(cells.map((c) => [`${c.row}:${c.col}`, c]));
    const headerFooter = [...xml.matchAll(/<(?:odd|even|first)(?:Header|Footer)>([\s\S]*?)<\/(?:odd|even|first)(?:Header|Footer)>/g)]
      .flatMap((h) => headerFooterText(unescapeXml(h[1]!)));
    sheets.push({ name: a.name ?? "", cells, at: (r, c) => index.get(`${r}:${c}`), headerFooter });
  }
  if (sheets.length === 0) throw new ReadError("The workbook has no sheets.", "Die Arbeitsmappe hat keine Tabellenblätter.");
  return { sheets, date1904: /<workbookPr\b[^>]*\bdate1904="(?:1|true)"/.test(workbook) };
}

const notXlsx = () => new ReadError("This is not an .xlsx file. Save it in Excel as \"Excel Workbook (.xlsx)\".",
  "Dies ist keine .xlsx-Datei. Bitte in Excel als „Excel-Arbeitsmappe (.xlsx)“ speichern.");

/** Excel date serial → YYYY-MM-DD. `date1904` for workbooks saved with Mac Excel's 1904 date system. */
export function excelDate(serial: number, date1904 = false): string {
  const epoch = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
  return new Date(epoch + Math.round(serial) * 86_400_000).toISOString().slice(0, 10);
}
