import { describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { computeTotals, layoutBusinessDoc } from "@unisim/doc";
import { toBusinessDoc } from "./businessPdf";
import { calcFor, calcMark, dealFigures } from "./lineItems";
import { lineRows, linesFile } from "./spreadsheetOut";
import type { CatalogueProduct } from "./productCatalogueStore";

const product = (id: string, unitPrice: number, vatPercent = 0): CatalogueProduct => ({ id, code: id, hsCode: "", name: id, description: "", unitPrice, vatPercent });
const catalogue = [product("kit", 1500, 20), product("pin", 15, 20), product("tea", 11, 5), product("book", 30), product("half", 12.5, 20)];
const line = (catalogueId: string, units: number, discount = "", discountAmount = "") => ({ catalogueId, units: String(units), discount, discountAmount });

// Each deal: its lines, the order's discount, and the shipping.
const deals: [string, ReturnType<typeof line>[], string, string][] = [
  ["one tax rate", [line("kit", 3)], "", ""],
  ["two tax rates", [line("kit", 3), line("tea", 7)], "", ""],
  ["a line discount that divides", [line("kit", 4, "", "40")], "", ""],
  ["line discounts that do not", [line("kit", 3, "", "100"), line("pin", 1000, "5"), line("tea", 7, "12.5", "3")], "", ""],
  ["an order discount", [line("kit", 3), line("tea", 7)], "123", ""],
  ["shipping", [line("kit", 3), line("tea", 7)], "", "45"],
  ["everything", [line("kit", 3, "7"), line("tea", 7, "", "5"), line("book", 2)], "123", "45"],
  ["no tax", [line("book", 3, "", "10")], "7", "45"],
  ["a part of a unit, and a price of a half", [line("book", 1.5), line("half", 333, "3")], "1", "2"],
  ["more off than there is", [line("tea", 1)], "5000", "45"],
  ["a product that is gone", [line("kit", 1), line("gone", 4)], "10", "5"],
];
// What is taken in a currency with decimals: prices with pennies in them.
const pennies = catalogue.map((p) => ({ ...p, unitPrice: p.id === "pin" ? 0.15 : p.id === "half" ? 0.125 : p.unitPrice + 0.99 }));

const sum = (rows: unknown[][], column: number) => Math.round(rows.reduce((total, r) => total + Number(r[column] || 0), 0) * 100) / 100;

describe.each(["GBP", "EUR", "USD", "JPY", "KRW"])("a deal in %s", (currency) => {
  const whole = currency === "JPY" || currency === "KRW";
  const products = whole ? catalogue : pennies;
  const unit = whole ? 1 : 100;

  it.each(deals)("%s: the screen, the PDF and the spreadsheets come to the same", (_, lines, globalDiscount, globalShipping) => {
    const form = { productLines: JSON.stringify(lines), globalDiscount, globalShipping };
    const deal = dealFigures(form, products, currency);
    expect(deal.totalIncTax * unit).toBeCloseTo(Math.round(deal.totalIncTax * unit), 6);
    expect(deal.totalIncTax).toBeCloseTo(deal.totalBeforeTax + deal.totalTax + deal.shipping, 6);

    for (const docId of ["invoice", "estimate-quote"]) {
      const pdf = toBusinessDoc({ docId, fields: { docCurrency: currency }, products: form, catalogue: products, today: "2027-01-02" });
      const totals = computeTotals(pdf!);
      expect(totals.gross).toBe(Math.round(deal.totalIncTax * unit));
      expect(totals.taxes.reduce((s, b) => s + b.tax, 0)).toBe(Math.round(deal.totalTax * unit));
      expect(layoutBusinessDoc(pdf!).length).toBeGreaterThan(0);
    }

    // Each column adds up to the total under it.
    const rows = lineRows({ items: deal.items, currency, figures: deal }).slice(1);
    const total = rows[rows.length - 1];
    expect(total[2]).toBe("Total");
    for (const column of [8, 10, 11]) expect(sum(rows.slice(0, -1), column)).toBe(total[column]);
    expect(total[11]).toBeCloseTo(deal.totalIncTax, 6);
  });
});

describe("how a deal prints", () => {
  const pdf = (lines: object[], more: Record<string, string> = {}) =>
    toBusinessDoc({ docId: "invoice", fields: { docCurrency: "GBP" }, products: { productLines: JSON.stringify(lines), ...more }, catalogue: pennies, today: "2027-01-02" })!;

  it("takes a discount off each unit when it comes out right there, else off the line", () => {
    expect(pdf([line("pin", 1000, "5")]).lines).toMatchObject([{ quantity: 1000, unitPrice: 15, lineDiscount: { amount: 750, percent: 5 } }]);
    expect(pdf([line("pin", 1000, "5")]).lines[0].discount).toBeUndefined();
    expect(pdf([line("book", 4, "", "4")]).lines).toMatchObject([{ quantity: 4, discount: { amount: 100 } }]);
    expect(pdf([line("book", 1, "10")]).lines[0].discount).toEqual({ percent: 10 });
  });

  it("has the order's discount in the totals, or as lines when there is shipping it must not touch", () => {
    expect(pdf([line("kit", 1), line("tea", 1)], { globalDiscount: "10" }).discount).toEqual({ amount: 1000 });
    const both = pdf([line("kit", 1), line("tea", 1)], { globalDiscount: "10", globalShipping: "5" });
    expect(both.discount).toBeUndefined();
    expect(both.lines.slice(2)).toMatchObject([
      { description: "Order discount (on goods at 5% VAT)", unitPrice: -8, taxRate: 5 },
      { description: "Order discount (on goods at 20% VAT)", unitPrice: -992, taxRate: 20 },
      { description: "Shipping", unitPrice: 500, taxRate: 0 },
    ]);
  });

  it("puts no prices, discounts or shipping on a delivery note", () => {
    const note = toBusinessDoc({ docId: "delivery-note", fields: {}, products: { productLines: JSON.stringify([line("pin", 1000, "5")]), globalShipping: "5" }, catalogue: pennies, today: "2027-01-02" })!;
    expect(note.lines).toHaveLength(1);
  });

  it("is the same in the Excel file as in the CSV", async () => {
    const deal = dealFigures({ productLines: JSON.stringify([line("kit", 1)]), globalDiscount: "10", globalShipping: "5" }, pennies, "GBP");
    const input = { items: deal.items, currency: "GBP", figures: deal };
    const sheet = strFromU8(unzipSync(new Uint8Array(await linesFile(input, "products", "xlsx").arrayBuffer()))["xl/worksheets/sheet1.xml"]);
    const numbers = [...sheet.matchAll(/<v>([^<]*)<\/v>/g)].map((m) => Number(m[1]));
    expect(numbers).toEqual(lineRows(input).flat().filter((c) => typeof c === "number"));
  });
});

// A deal accepted before the order's discount and the shipping were counted.
// The figures are what the app printed for it then (commit 5060ee5).
describe("a section accepted the first way", () => {
  const forms: Record<string, Record<string, string>> = {
    "product-details": { productLines: JSON.stringify([line("kit", 3, "", "100"), line("pin", 1000, "5"), line("tea", 7, "12.5", "3")]), globalDiscount: "123", globalShipping: "45" },
    invoice: { docCurrency: "GBP", date: "2026-12-01", referenceNo: "INV-1" },
  };
  const locked = (...ids: string[]) => (id: string) => ids.includes(id);
  const both = locked("product-details", "invoice");
  const printed = (isLocked: (id: string) => boolean, all = forms) =>
    computeTotals(toBusinessDoc({ docId: "invoice", fields: all.invoice, products: all["product-details"], calc: calcFor("invoice", all, isLocked), catalogue: pennies, today: "2027-01-02" })!).gross;

  it("prints what it printed", () => {
    expect(calcFor("invoice", forms, both)).toBe(1);
    expect(printed(both)).toBe(552552);
    const deal = dealFigures(forms["product-details"], pennies, "GBP", calcFor("product-details", forms, both));
    expect(deal.totalIncTax).toBe(5528.5246875);
    expect(lineRows({ items: deal.items, currency: "GBP", figures: deal })).toHaveLength(4);
  });

  it("still does once the products are opened and accepted again, until it is opened itself", () => {
    const later = { ...forms, "product-details": { ...forms["product-details"], ...calcMark("product-details", forms, locked("invoice")) } };
    expect(calcFor("product-details", later, both)).toBe(2);
    expect(printed(both, later)).toBe(552552);
    expect(printed(locked("product-details"), later)).toBe(Math.round(dealFigures(forms["product-details"], pennies, "GBP").totalIncTax * 100));
  });

  it("is what a new document follows while the products are still as accepted then", () => {
    expect(calcFor("invoice", forms, locked("product-details"))).toBe(1);
    expect(calcMark("invoice", forms, locked("product-details"))).toEqual({ calc: "" });
    expect(calcMark("invoice", forms, locked())).toEqual({ calc: "2" });
    expect(calcMark("shipment", forms, locked())).toEqual({});
  });
});
