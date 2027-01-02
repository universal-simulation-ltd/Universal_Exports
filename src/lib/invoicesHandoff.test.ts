import { describe, expect, it } from "vitest";
import { dealFigures } from "./lineItems";
import { HANDOFF_KEY, ownProducts, projectFromHandoff, takeHandoff } from "./invoicesHandoff";

const document = {
  kind: "invoice",
  number: "INV-2026-007",
  date: "2026-12-01",
  currency: "EUR",
  taxMode: "standard",
  notes: "**Ex works** Lyon",
  paymentTerms: "30 days",
  discount: { percent: 10 },
  client: { name: "Dubois SAS", address: ["8 Rue X", "Saint-Malo"], country: "FR", contact: { name: "Claire", email: "c@example.com" } },
  issuer: { name: "Seller Ltd", address: ["1 High St", "London"], registeredCountry: "GB", legalIds: { vat: "GB1" } },
  lines: [
    { code: "A", description: "Cutter set\nTen pieces", quantity: 3, unitPrice: 10000, taxRate: 20 },
    { code: "B", description: "Drill", quantity: 7, unitPrice: 875, taxRate: 20, discount: { percent: 5 } },
  ],
};

function storage(value: string | null) {
  let held = value;
  return {
    getItem: (key: string) => (key === HANDOFF_KEY ? held : null),
    removeItem: () => { held = null; },
  };
}

describe("a document from Universal Invoices", () => {
  it("is taken once", () => {
    const s = storage(JSON.stringify({ v: 1, sentAt: 1000, accountId: null, document }));
    expect(takeHandoff(2000, s)).toMatchObject({ accountId: null, document: { number: "INV-2026-007" } });
    expect(takeHandoff(2000, s)).toBeNull();
  });

  it("is left alone when old, and refused when it is not one", () => {
    expect(takeHandoff(9_000_000, storage(JSON.stringify({ v: 1, sentAt: 1000, document })))).toBeNull();
    expect(takeHandoff(0, storage("nonsense"))).toBe("unreadable");
    expect(takeHandoff(0, storage(JSON.stringify({ v: 2, document })))).toBe("unreadable");
    expect(takeHandoff(0, storage(JSON.stringify({ v: 1, document: { ...document, lines: [{ quantity: -1, unitPrice: 5 }] } })))).toBe("unreadable");
  });

  it("becomes a project with the same total as Invoices'", () => {
    const { name, forms, otherParty, issuer } = projectFromHandoff(document, "p1");
    expect(name).toBe("INV-2026-007 · Dubois SAS");
    expect(otherParty).toMatchObject({ registeredName: "Dubois SAS", country: "France", address: "8 Rue X, Saint-Malo" });
    expect(issuer).toMatchObject({ registeredName: "Seller Ltd", country: "United Kingdom", vatNumber: "GB1" });
    expect(forms.invoice).toMatchObject({ referenceNo: "INV-2026-007", docCurrency: "EUR", notes: "Ex works Lyon" });

    const products = ownProducts(forms);
    expect(products.map((p) => p.name)).toEqual(["Cutter set", "Drill"]);
    // Invoices: 30000 + 7 x (875 - 44) = 35817, less 10% (3582) = 32235 minor units.
    // Taken once: the lines are whole, the discount is the order's.
    const deal = dealFigures(forms["product-details"], products, "EUR");
    expect(deal.items.map((l) => l.net)).toEqual([300, 58.17]);
    expect([deal.orderDiscount, deal.totalBeforeTax, deal.totalTax, deal.totalIncTax]).toEqual([35.82, 322.35, 64.47, 386.82]);
  });
});
