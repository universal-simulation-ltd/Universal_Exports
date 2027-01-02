import { describe, expect, it } from "vitest";
import { parseProducts, readNumber } from "./productPaste";

describe("parseProducts", () => {
  it("reads a spreadsheet paste by its headings, in any order", () => {
    const { products, skipped } = parseProducts("SKU\tQty\tProduct name\tHS Code\tUnit price\nTEE-01\t500\tCotton T-shirt\t6109100010\t$4.00\n");
    expect(products).toEqual([{ code: "TEE-01", units: "500", name: "Cotton T-shirt", hsCode: "6109100010", unitPrice: 4, vatPercent: 0, description: "" }]);
    expect(skipped).toEqual([]);
  });
  it("takes name, units, price, HS code and code when there are no headings", () => {
    expect(parseProducts("Laptop,10,300,8471300000,LAP")).toMatchObject({ products: [{ name: "Laptop", units: "10", unitPrice: 300, hsCode: "8471300000", code: "LAP" }] });
  });
  it("reads headings in other languages and semicolon files", () => {
    expect(parseProducts("Produkt;Menge;Stückpreis\nSchal;100;6,50").products[0]).toMatchObject({ name: "Schal", units: "100", unitPrice: 6.5 });
    expect(parseProducts("Ürün;Adet;Birim fiyat\nAtkı;100;6,50").products[0]).toMatchObject({ name: "Atkı", units: "100", unitPrice: 6.5 });
  });
  it("keeps quoted commas, quotes and new lines", () => {
    expect(parseProducts('name,description\n"Cup, blue","9"" tall\nboxed"').products[0]).toMatchObject({ name: "Cup, blue", description: '9" tall\nboxed' });
  });
  it("leaves out rows it can't read and says which", () => {
    const r = parseProducts("Name\tQty\tPrice\nCup\tlots\t2\n\t5\t2\nMug\t5\t2");
    expect(r.products.map((p) => p.name)).toEqual(["Mug"]);
    expect(r.skipped).toEqual([2, 3]);
  });
  it("has nothing for nothing", () => {
    expect(parseProducts("  \n ")).toEqual({ products: [], skipped: [] });
  });
});

describe("readNumber", () => {
  it("reads both ways of writing thousands and decimals", () => {
    expect(["1,234.50", "1.234,50", "£4", "12 %", "1,200", "6,5", "1.234.567"].map((s) => readNumber(s))).toEqual([1234.5, 1234.5, 4, 12, 1200, 6.5, 1234567]);
    expect(readNumber("lots")).toBeNaN();
  });
});
