import { describe, expect, it } from "vitest";
import { computeTotals, currencyDecimals as docDecimals, layoutBusinessDoc, ZERO_DECIMAL_CURRENCIES, type BusinessDoc, type CurrencyCode } from "@unisim/doc";
import { agreementTariffs } from "./agreementTariffs";
import { toBusinessDoc } from "./businessPdf";
import { currencyDecimals, plainAmount, plainPrice } from "./currency";
import { formatAmount } from "./i18n/drafter/format";
import { ownProducts, projectFromHandoff } from "./invoicesHandoff";
import { dealFigures } from "./lineItems";
import { catalogueDisplayTitle, type CatalogueProduct } from "./productCatalogueStore";
import { parseProducts } from "./productPaste";
import { lineRows } from "./spreadsheetOut";

const product = (id: string, unitPrice: number, vatPercent = 0): CatalogueProduct => ({ id, code: id, hsCode: "", name: id, description: "", unitPrice, vatPercent });
const text = (doc: BusinessDoc) => layoutBusinessDoc(doc).flatMap((p) => p.ops.flatMap((o) => (o.op === "text" ? [o.text] : [])));

describe("how many decimals", () => {
  it("is none for yen, won and the like, two for the rest", () => {
    for (const c of ["JPY", "jpy", "KRW", "VND", "CLP", "ISK", "XOF"]) expect(currencyDecimals(c)).toBe(0);
    for (const c of ["GBP", "EUR", "USD", "HUF", "XXX", "", undefined]) expect(currencyDecimals(c)).toBe(2);
  });

  it("is the document package's own rule, so Universal Invoices' too, for every currency it offers", () => {
    for (const c of ["EUR", "GBP", "USD", "INR", "JPY", "CHF", "CAD", "AUD", "NZD", "SEK", "NOK", "DKK", "PLN", "CZK", "TRY", "AED", "SGD", "HKD", "ZAR", "MXN", "BRL", ...ZERO_DECIMAL_CURRENCIES] as CurrencyCode[]) {
      expect(currencyDecimals(c)).toBe(docDecimals(c));
    }
  });

  it("writes amounts with them", () => {
    expect([plainAmount(1500, "GBP"), plainAmount(1500, "JPY"), plainAmount(1500.5, "KRW")]).toEqual(["1500.00", "1500", "1501"]);
    expect([plainPrice(12.5, "GBP"), plainPrice(12.5, "JPY"), plainPrice(1500, "JPY")]).toEqual(["12.50", "12.5", "1500"]);
    expect([formatAmount("en", 1234.5), formatAmount("en", 1234.5, "EUR"), formatAmount("en", 1234, "JPY"), formatAmount("de", 1234, "KRW")]).toEqual(["1,234.50", "1,234.50", "1,234", "1.234"]);
    expect([catalogueDisplayTitle(product("Kit", 1500)), catalogueDisplayTitle(product("Kit", 1500), "JPY")]).toEqual(["Kit (1500.00)", "Kit (1500)"]);
  });
});

describe("a deal in yen", () => {
  const catalogue = [product("a", 1115, 10), product("b", 333, 8)];
  const raw = JSON.stringify([{ catalogueId: "a", units: "3", discount: "5" }, { catalogueId: "b", units: "1.5" }, { catalogueId: "b", units: "1" }]);

  const deal = (currency: string) => dealFigures({ productLines: raw }, catalogue, currency);

  it("comes to whole yen, the tax once per rate", () => {
    expect(deal("JPY").items.map((l) => l.net)).toEqual([3178, 500, 333]);
    // 10% of 3178 is 318, 8% of 833 is 67 (not 40 + 27).
    expect(deal("JPY")).toMatchObject({ totalBeforeTax: 4011, totalTax: 385, totalIncTax: 4396 });
  });

  it("goes into the spreadsheet, the tariffs and a pasted list as whole yen", () => {
    expect(lineRows({ items: deal("JPY").items, currency: "JPY" })[1].slice(6)).toEqual([1115, 167, 3178, 10, 318, 3496, "JPY"]);
    const rule = { productName: "Kit", hsCode: "1", thirdCountryDuty: "2.5%", vat: "20%" };
    expect(agreementTariffs([rule], { Kit: 1501 }, "JPY")[0]).toMatchObject({ dutyCost: "38", vatCost: "308" });
    expect(agreementTariffs([rule], { Kit: 1501 }, "GBP")[0]).toMatchObject({ dutyCost: "37.52", vatCost: "307.71" });
    const prices = (currency: string) => parseProducts("Name\tPrice\nA\t1.500\nB\t1,500\nC\t12.5\nD\t¥12.500", currency).products.map((p) => p.unitPrice);
    expect(prices("JPY")).toEqual([1500, 1500, 12.5, 12500]);
    expect(prices("GBP")).toEqual([1.5, 1500, 12.5, 12.5]);
  });
});

describe("a yen document's table", () => {
  it("is there for every currency with no decimals, in whole units; one accepted earlier stays as rows", () => {
    for (const code of ZERO_DECIMAL_CURRENCIES) {
      const input = { docId: "invoice", fields: { docCurrency: code }, products: { productLines: JSON.stringify([{ catalogueId: "a", units: "2" }]) }, catalogue: [product("a", 1500)], today: "2027-01-02" };
      expect(text(toBusinessDoc(input)!)).toContain(code === "JPY" ? "¥3,000" : `${code}\u00a03,000`);
      expect(toBusinessDoc({ ...input, calc: 1 })).toBeNull();
    }
  });

  const made = (lines: object[], catalogue: CatalogueProduct[], docId = "invoice") =>
    toBusinessDoc({ docId, fields: { docCurrency: "JPY", date: "2027-01-02" }, products: { productLines: JSON.stringify(lines) }, catalogue, today: "2027-01-02" });

  it("prints whole yen, never a hundredth of them", () => {
    const doc = made([{ catalogueId: "a", units: "2" }], [product("a", 1500, 10)])!;
    expect(doc.lines[0].unitPrice).toBe(1500);
    expect(text(doc)).toEqual(expect.arrayContaining(["1,500", "3,000", "¥3,000", "¥300", "¥3,300"]));
    expect(text(doc).join(" ")).not.toMatch(/\d\.\d\d/);
  });

  it("prints a price with part of a yen in it as one sum, but not where no prices print", () => {
    const fraction = [product("a", 12.5)];
    expect(made([{ catalogueId: "a", units: "1001" }], fraction)!.lines).toMatchObject([{ description: "a\n1001 at 12.5 each", quantity: 1, unitPrice: 12513 }]);
    expect(made([{ catalogueId: "a", units: "1001" }], fraction, "delivery-note")!.lines).toMatchObject([{ description: "a", quantity: 1001 }]);
  });
});

describe("a document from Universal Invoices", () => {
  // A small generator with a fixed seed: the same documents on every run.
  let seed = 7;
  const pick = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
  const documents = Array.from({ length: 800 }, (_, n) => ({
    kind: "invoice",
    currency: ["JPY", "EUR", "GBP", "USD"][n % 4],
    taxMode: pick(3) ? "standard" : "export-exempt",
    ...(pick(2) ? { discount: pick(2) ? { percent: 1 + pick(40) } : { amount: 1 + pick(500) } } : {}),
    lines: Array.from({ length: 1 + pick(5) }, (_, i) => ({
      code: `C${i}`,
      description: `Item ${i}`,
      quantity: pick(4) ? 1 + pick(300) : (1 + pick(50)) / 2,
      unitPrice: 500 + pick(20000),
      taxRate: [10, 8, 0][pick(3)],
      ...(pick(3) ? {} : { discount: pick(2) ? { percent: 1 + pick(30) } : { amount: 1 + pick(400) } }),
    })),
  }));

  it("comes to Invoices' own total, on screen and in the PDF's table", () => {
    for (const doc of documents) {
      const invoices = computeTotals(doc as unknown as BusinessDoc);
      const { forms } = projectFromHandoff(doc, "p");
      const catalogue = ownProducts(forms);
      const unit = doc.currency === "JPY" ? 1 : 100;
      const deal = dealFigures(forms["product-details"], catalogue, doc.currency);
      expect(catalogue.map((p) => p.unitPrice * unit)).toEqual(doc.lines.map((l) => expect.closeTo(l.unitPrice, 6)));
      expect([deal.orderDiscount, deal.totalBeforeTax, deal.totalIncTax].map((n) => Math.round(n * unit))).toEqual([invoices.discount, invoices.net, invoices.gross]);
      const pdf = computeTotals(toBusinessDoc({ docId: "invoice", fields: forms.invoice, products: forms["product-details"], catalogue, today: "2027-01-02" })!);
      expect(pdf).toMatchObject({ discount: invoices.discount, net: invoices.net, gross: invoices.gross });
      // Each rate's base and tax too, where Invoices charges any.
      const charged = (bands: typeof pdf.taxes) => bands.filter((b) => b.tax);
      expect(charged(pdf.taxes)).toEqual(charged(invoices.taxes));
    }
  });

  it("is still divided by 100 in euros", () => {
    const { forms } = projectFromHandoff({ kind: "invoice", currency: "EUR", lines: [{ description: "A", quantity: 3, unitPrice: 1050, discount: { amount: 50 } }] }, "p");
    expect(ownProducts(forms)[0].unitPrice).toBe(10.5);
    expect(JSON.parse(forms["product-details"].productLines)[0].discountAmount).toBe("1.5");
  });
});
