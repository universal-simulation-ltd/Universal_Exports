import { describe, expect, it } from "vitest";
import { importCosts, priceCovers, readLines } from "./importCosts";
import { isReceivedDoc, tradeParties } from "./docRoles";

const product = (id: string, hsCode: string, unitPrice: number) => ({ id, code: "", hsCode, name: id, description: "", unitPrice, vatPercent: 0 });
const tee = product("tee", "6109.10.00.10", 4);
const lap = product("lap", "8471300000", 300);
const rates = {
  "6109100010": { thirdCountryDuty: "12.00 %", vat: "20.00%" },
  "8471300000": { thirdCountryDuty: "0.00 %", vat: "20.00%" },
};

describe("importCosts", () => {
  it("charges duty on goods and freight, and VAT on that, the duty and UK costs", () => {
    const c = importCosts({ lines: [{ catalogueId: "tee", units: "500" }], catalogue: [tee], rates, rate: 1.25, freight: 300, insurance: 100, ukCosts: 60 })!;
    expect(c.goods).toBeCloseTo(1600);
    expect(c.customsValue).toBeCloseTo(2000);
    expect(c.duty).toBeCloseTo(240);
    expect(c.vat).toBeCloseTo((2000 + 240 + 60) * 0.2);
    expect(c.landed).toBeCloseTo(2300);
    expect(c.total).toBeCloseTo(2760);
    expect(c.lines[0].landedPerUnit).toBeCloseTo(4.6);
  });

  it("shares whole-shipment costs by value, and the lines add up", () => {
    const c = importCosts({ lines: [{ catalogueId: "tee", units: "500", discount: "50" }, { catalogueId: "lap", units: "10" }], catalogue: [tee, lap], rates, rate: 1, freight: 400, orderDiscount: 400, supplierShipping: 100, extraDuty: 40, ukCosts: 80 })!;
    expect(c.goods).toBeCloseTo(3600);
    expect(c.transport).toBeCloseTo(500);
    expect(c.duty).toBeCloseTo(4100 * 0.25 * 0.12 + 40);
    expect(c.lines.reduce((s, l) => s + l.landed, 0)).toBeCloseTo(c.landed);
  });

  it("uses the lower rate only when it was chosen", () => {
    const at = (preferentialDuty: string | null) => importCosts({ lines: [{ catalogueId: "tee", units: "100" }], catalogue: [tee], rates: { "6109100010": { ...rates["6109100010"], preferentialDuty } }, rate: 1 })!.duty;
    expect(at(null)).toBeCloseTo(48);
    expect(at("0.00 %")).toBe(0);
  });

  it("adds no duty when the seller pays it (DDP), whether or not the rate is known", () => {
    const c = importCosts({ lines: [{ catalogueId: "tee", units: "100" }], catalogue: [tee], rates: { "6109100010": { thirdCountryDuty: "£85.00 / 100 kg", vat: "20%" } }, rate: 1, extraDuty: 50, dutyInPrice: true })!;
    expect(c).toMatchObject({ duty: 0, landed: 400, vat: 80, incomplete: [] });
  });

  it("names the lines it can't work out instead of guessing", () => {
    const c = importCosts({ lines: [{ catalogueId: "tee", units: "1" }, { catalogueId: "lap", units: "1" }], catalogue: [tee, lap], rates: { "6109100010": { thirdCountryDuty: "£85.00 / 100 kg", vat: "20%" } }, rate: 1 })!;
    expect(c.incomplete).toEqual(["tee", "lap"]);
    expect(c.duty).toBe(0);
  });

  it("has nothing to say without a rate or priced goods", () => {
    expect(importCosts({ lines: [{ catalogueId: "tee", units: "1" }], catalogue: [tee], rates, rate: 0 })).toBeNull();
    expect(importCosts({ lines: [], catalogue: [tee], rates, rate: 1 })).toBeNull();
    expect(readLines("not json")).toEqual([]);
  });

  it("knows what each Incoterm's price covers", () => {
    expect(["FOB", "CFR", "CIF", "DDP", ""].map(priceCovers)).toEqual(["nothing", "freight", "freightAndInsurance", "duty", null]);
  });
});

describe("who makes and sends what", () => {
  it("puts the seller as the exporter whichever side you are", () => {
    expect(tradeParties("seller", "me", "them")).toEqual({ exporter: "me", importer: "them" });
    expect(tradeParties("buyer", "me", "them")).toEqual({ exporter: "them", importer: "me" });
  });
  it("has a buyer receive the invoice and a seller receive the order", () => {
    expect(isReceivedDoc("buyer", "invoice")).toBe(true);
    expect(isReceivedDoc("buyer", "purchase-order")).toBe(false);
    expect(isReceivedDoc("seller", "invoice")).toBe(false);
    expect(isReceivedDoc("seller", "purchase-order")).toBe(true);
  });
});
