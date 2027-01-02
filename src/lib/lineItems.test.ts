import { describe, expect, it } from "vitest";
import { dealFigures, parseLines, quantityFindings } from "./lineItems";
import type { CatalogueProduct } from "./productCatalogueStore";

const catalogue: CatalogueProduct[] = [
  { id: "a", code: "A-1", hsCode: "9023000000", name: "Trainer", description: "Dental trainer", unitPrice: 100, vatPercent: 20 },
  { id: "b", code: "B-2", hsCode: "", name: "Stylus", description: "", unitPrice: 12.5, vatPercent: 0 },
];
const lines = JSON.stringify([
  { catalogueId: "a", units: "2", discount: "10", discountAmount: "5" },
  { catalogueId: "gone", units: "3" },
  { catalogueId: "b", units: "4" },
]);

describe("dealFigures", () => {
  it("works a line out as the documents do: percentage and fixed amount off, then VAT", () => {
    const [first] = dealFigures({ productLines: lines }, catalogue).items;
    expect(first).toMatchObject({ position: 1, matched: true, units: 2, unitPrice: 100, discount: 25, net: 175, vat: 35, total: 210 });
  });

  it("keeps a line whose product is gone, unmatched and unpriced", () => {
    const items = dealFigures({ productLines: lines }, catalogue).items;
    expect(items).toHaveLength(3);
    expect(items[1]).toMatchObject({ position: 2, matched: false, units: 3, total: 0 });
  });

  it("reads nothing from text that is not a list", () => {
    expect(parseLines("{")).toEqual([]);
    expect(parseLines('{"a":1}')).toEqual([]);
    expect(dealFigures(undefined, catalogue).items).toEqual([]);
  });
});

describe("quantityFindings", () => {
  const items = dealFigures({ productLines: lines }, catalogue).items;

  it("names the lines that have lost their product and adds up the units", () => {
    expect(quantityFindings(items, undefined)).toEqual({ unmatched: [2], totalUnits: 9, picking: null });
  });

  it("says nothing about picking until the picking list is started", () => {
    expect(quantityFindings(items, { pickedItems: "{}" }).picking).toBeNull();
    expect(quantityFindings(items, { pickedItems: '{"0":false}' }).picking).toBeNull();
  });

  it("counts the ticks against the lines once it is started", () => {
    expect(quantityFindings(items, { pickedItems: '{"0":true,"2":true}' }).picking).toEqual({ picked: 2, of: 3 });
    expect(quantityFindings(items, { pickedBy: "Sam" }).picking).toEqual({ picked: 0, of: 3 });
    // A tick left behind for a line that has since been removed is not counted.
    expect(quantityFindings(items.slice(0, 1), { pickedItems: '{"0":true,"5":true}' }).picking).toEqual({ picked: 1, of: 1 });
  });
});
