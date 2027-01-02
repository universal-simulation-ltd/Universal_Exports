import { strToU8, zipSync } from "fflate";
import type { DealFigures, LineItem } from "./lineItems";

// The deal's lines as a spreadsheet, for a freight forwarder or a customs
// agent who works from a table and not a PDF. Two files from the same rows:
// a CSV and an Excel workbook (.xlsx).
//
// The headings are in English and the numbers are plain (a dot for decimals,
// no thousands separator), like the generated PDFs (documentPdf.ts), so the
// file reads the same whoever opens it.
//
// The .xlsx writer is the write half of Universal Invoices' lib/xlsx.ts, a
// second copy: a few XML files zipped with fflate, no spreadsheet library.
// Keep the two in step if either changes.

export type Cell = string | number | boolean | null | undefined;

export interface Sheet {
  name: string;
  rows: Cell[][];
  /** Column widths in characters. The first row is bold and frozen. */
  widths?: number[];
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export interface LineSheetInput {
  items: LineItem[];
  currency: string;
  /** The deal the lines belong to: its discount, shipping and total go under them. */
  figures?: DealFigures;
  /** The picking list's ticks by the line's place from 0; given, a Picked column is added. */
  picked?: Record<number, boolean>;
}

/** Every line, none left out: one whose product is gone keeps its row, with "Unknown product". */
export function lineRows({ items, currency, figures, picked }: LineSheetInput): Cell[][] {
  const header: Cell[] = ["Line", "Code", "Product", "Description", "HS code", "Quantity", "Unit price", "Discount", "Net", "VAT %", "VAT", "Total", "Currency"];
  if (picked) header.push("Picked");
  const rows: Cell[][] = [header];
  for (const l of items) {
    const row: Cell[] = l.matched
      ? [l.position, l.code, l.name, l.description, l.hsCode, l.units, round2(l.unitPrice), round2(l.discount), round2(l.net), l.vatPercent, round2(l.vat), round2(l.total), currency]
      : [l.position, "", "Unknown product", "", "", l.units, "", "", "", "", "", "", currency];
    if (picked) row.push(picked[l.position - 1] ? "Yes" : "No");
    rows.push(row);
  }
  // Under the lines, so that each column adds up to the total. Not for a deal
  // accepted before these were counted (lib/lineItems.ts).
  if (figures?.calc === 2 && items.length) {
    const under = (name: string, net: number, rate: Cell, vat: number): Cell[] => ["", "", name, "", "", "", "", "", round2(net), rate, round2(vat), round2(net + vat), currency];
    for (const r of figures.rates) if (r.discount) rows.push(under("Order discount", -r.discount, r.rate, -r.taxOff));
    if (figures.shipping) rows.push(under("Shipping", figures.shipping, 0, 0));
    rows.push(under("Total", figures.totalBeforeTax + figures.shipping, "", figures.totalTax));
  }
  return rows;
}

/** The picking list's own columns: what to pick and whether it has been. */
export function pickingRows({ items, picked = {} }: LineSheetInput): Cell[][] {
  const rows: Cell[][] = [["Line", "Code", "Product", "Description", "HS code", "Quantity", "Picked"]];
  for (const l of items) {
    rows.push([l.position, l.code, l.matched ? l.name : "Unknown product", l.description, l.hsCode, l.units, picked[l.position - 1] ? "Yes" : "No"]);
  }
  return rows;
}

// ---- CSV ----

/**
 * A cell that starts with = + - or @ is run as a formula by Excel and Sheets,
 * and names here come from pasted lists and other people's documents. A
 * leading apostrophe makes it text. Numbers are never touched.
 */
function guard(text: string): string {
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
}

function csvCell(v: Cell): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  const text = guard(v);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** RFC 4180 rows, CRLF, with a byte order mark so Excel reads it as UTF-8. */
export function toCsv(rows: Cell[][]): string {
  return "\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

// ---- Excel (.xlsx) ----

/** Excel's own cap on a cell's text. */
const CELL_MAX = 32767;

const esc = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    // Control characters other than tab and newline are not allowed in XML 1.0.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");

/** 0 → A, 25 → Z, 26 → AA. */
export function columnName(i: number): string {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

// Styles: 0 plain, 1 bold (the header), 2 wrapped (text with line breaks).
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf></cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

function sheetXml(sheet: Sheet): string {
  const cols = sheet.widths?.length
    ? `<cols>${sheet.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>`
    : "";
  const rows = sheet.rows
    .map((row, r) => {
      const cells = row
        .map((v, c) => {
          if (v === null || v === undefined || v === "") return "";
          const ref = `${columnName(c)}${r + 1}`;
          const style = r === 0 ? ' s="1"' : typeof v === "string" && v.includes("\n") ? ' s="2"' : "";
          if (typeof v === "number") return Number.isFinite(v) ? `<c r="${ref}"${style}><v>${v}</v></c>` : "";
          if (typeof v === "boolean") return `<c r="${ref}"${style} t="b"><v>${v ? 1 : 0}</v></c>`;
          // An inline string is text to Excel whatever it starts with, so no guard is needed here.
          return `<c r="${ref}"${style} t="inlineStr"><is><t xml:space="preserve">${esc(v.slice(0, CELL_MAX))}</t></is></c>`;
        })
        .join("");
      return `<row r="${r + 1}">${cells}</row>`;
    })
    .join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>${cols}<sheetData>${rows}</sheetData></worksheet>`;
}

/** Sheet names: at most 31 characters, none of : \ / ? * [ ]. */
const sheetName = (s: string) => s.replace(/[:\\/?*[\]]/g, " ").slice(0, 31) || "Sheet";

export function writeXlsx(sheets: Sheet[]): Uint8Array {
  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets
      .map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
      .join("")}</Types>`),
    "_rels/.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    "xl/workbook.xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets
      .map((s, i) => `<sheet name="${esc(sheetName(s.name))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
      .join("")}</sheets></workbook>`),
    "xl/_rels/workbook.xml.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets
      .map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
      .join("")}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`),
    "xl/styles.xml": strToU8(STYLES),
  };
  sheets.forEach((s, i) => {
    files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(sheetXml(s));
  });
  return zipSync(files, { level: 6 });
}

// ---- the two downloads ----

const LINE_WIDTHS = [6, 14, 30, 40, 14, 10, 12, 12, 12, 8, 12, 12, 10, 8];
const PICKING_WIDTHS = [6, 14, 30, 40, 14, 10, 8];

/** A file name from the project's name: letters, digits and dashes only. */
export function sheetFileName(projectName: string, what: "products" | "picking-list", ext: "csv" | "xlsx"): string {
  const base = projectName.replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "").toLowerCase() || "project";
  return `${base}-${what}.${ext}`;
}

export function linesFile(input: LineSheetInput, what: "products" | "picking-list", format: "csv" | "xlsx"): Blob {
  const rows = what === "picking-list" ? pickingRows(input) : lineRows(input);
  if (format === "csv") return new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" });
  const bytes = writeXlsx([{ name: what === "picking-list" ? "Picking list" : "Products", rows, widths: what === "picking-list" ? PICKING_WIDTHS : LINE_WIDTHS }]);
  return new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

/** Save a built file. Always a download, never opened in a tab. */
export function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
