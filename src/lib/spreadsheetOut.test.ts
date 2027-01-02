import { describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { dealFigures } from "./lineItems";
import { columnName, lineRows, pickingRows, sheetFileName, toCsv, writeXlsx } from "./spreadsheetOut";
import type { CatalogueProduct } from "./productCatalogueStore";

const catalogue: CatalogueProduct[] = [
  { id: "a", code: "A-1", hsCode: "9023000000", name: 'Trainer, 12" screen', description: "Line one\nline two", unitPrice: 99.995, vatPercent: 20 },
  { id: "b", code: "=B2", hsCode: "", name: "+44 stylus", description: "", unitPrice: 12.5, vatPercent: 0 },
];
const items = dealFigures({ productLines: JSON.stringify([
  { catalogueId: "a", units: "2" },
  { catalogueId: "gone", units: "3" },
  { catalogueId: "b", units: "4" },
]) }, catalogue).items;

describe("lineRows", () => {
  it("has a row for every line, the one with no product included", () => {
    const rows = lineRows({ items, currency: "GBP" });
    expect(rows).toHaveLength(4);
    expect(rows[0]).toEqual(["Line", "Code", "Product", "Description", "HS code", "Quantity", "Unit price", "Discount", "Net", "VAT %", "VAT", "Total", "Currency"]);
    expect(rows[2].slice(0, 6)).toEqual([2, "", "Unknown product", "", "", 3]);
  });

  it("rounds money to pence and keeps numbers as numbers", () => {
    const row = lineRows({ items, currency: "GBP" })[1];
    expect(row[6]).toBe(100);
    expect(row[8]).toBe(199.99);
    expect(row[11]).toBe(239.99);
  });

  it("adds Picked when the ticks are given", () => {
    const rows = lineRows({ items, currency: "EUR", picked: { 0: true } });
    expect(rows[0][rows[0].length - 1]).toBe("Picked");
    expect(rows.slice(1).map((r) => r[r.length - 1])).toEqual(["Yes", "No", "No"]);
  });
});

describe("pickingRows", () => {
  it("lists what to pick with no prices", () => {
    const rows = pickingRows({ items, currency: "GBP", picked: { 2: true } });
    expect(rows[0]).toEqual(["Line", "Code", "Product", "Description", "HS code", "Quantity", "Picked"]);
    expect(rows[3]).toEqual([3, "=B2", "+44 stylus", "", "", 4, "Yes"]);
  });
});

describe("toCsv", () => {
  const csv = toCsv(lineRows({ items, currency: "GBP" }));

  it("starts with a byte order mark and ends every row with CRLF", () => {
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv.endsWith("\r\n")).toBe(true);
  });

  it("quotes commas, quotes and line breaks", () => {
    expect(csv).toContain('"Trainer, 12"" screen"');
    expect(csv).toContain('"Line one\nline two"');
  });

  it("makes text that starts like a formula plain text, and leaves numbers alone", () => {
    expect(csv).toContain(",'=B2,'+44 stylus,");
    expect(toCsv([[-5, "-5"]])).toBe("\uFEFF-5,'-5\r\n");
  });
});

describe("writeXlsx", () => {
  it("makes a workbook Excel can open: the parts are there and the cells are in them", () => {
    const zip = unzipSync(writeXlsx([{ name: "Products", rows: lineRows({ items, currency: "GBP" }) }]));
    expect(Object.keys(zip).sort()).toEqual(["[Content_Types].xml", "_rels/.rels", "xl/_rels/workbook.xml.rels", "xl/styles.xml", "xl/workbook.xml", "xl/worksheets/sheet1.xml"]);
    const sheet = strFromU8(zip["xl/worksheets/sheet1.xml"]);
    expect(sheet).toContain('<c r="A1" s="1" t="inlineStr"><is><t xml:space="preserve">Line</t></is></c>');
    expect(sheet).toContain('<c r="F2"><v>2</v></c>');
    expect(sheet).toContain("Trainer, 12&quot; screen");
    expect(strFromU8(zip["xl/workbook.xml"])).toContain('<sheet name="Products"');
  });

  it("names columns past Z", () => {
    expect([0, 25, 26, 27].map(columnName)).toEqual(["A", "Z", "AA", "AB"]);
  });
});

describe("sheetFileName", () => {
  it("is made from the project's name", () => {
    expect(sheetFileName("Café order / 2027", "products", "csv")).toBe("caf-order-2027-products.csv");
    expect(sheetFileName("  ", "picking-list", "xlsx")).toBe("project-picking-list.xlsx");
  });
});
