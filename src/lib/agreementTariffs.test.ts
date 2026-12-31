import { describe, expect, it } from "vitest";
import { agreementTariffs } from "./agreementTariffs";

const rule = { hsCode: "6109100010", productName: "T-shirt", thirdCountryDuty: "12%", preferentialDuty: null, vat: "20%" };

describe("the tariffs printed on the agreement", () => {
  it("costs the standard rate, and VAT on top of the duty", () => {
    expect(agreementTariffs([rule], { "T-shirt": 1000 }, "USD")).toMatchObject([{ duty: "12%", dutyCost: "120.00", vatCost: "224.00", currency: "USD" }]);
  });

  it("uses the lower rate once it was chosen", () => {
    expect(agreementTariffs([{ ...rule, preferentialDuty: "0%" }], { "T-shirt": 1000 }, "")).toMatchObject([{ duty: "12% (pref 0%)", dutyCost: "0.00", vatCost: "200.00" }]);
  });

  it("never reads a duty by weight as a percentage", () => {
    const [t] = agreementTariffs([{ ...rule, thirdCountryDuty: "£85.00 / 100 kg" }], { "T-shirt": 1000 }, "");
    expect(t.duty).toBe("£85.00 / 100 kg");
    expect(t.dutyCost).toBeUndefined();
    expect(t.vatCost).toBeUndefined();
  });

  it("adds up products that share a code, and reads rates saved before", () => {
    expect(agreementTariffs([{ ...rule, productName: "A + B", thirdCountryDuty: "12.00 %", vat: "20.00%" }], { A: 100, B: 300 }, "")).toMatchObject([{ dutyCost: "48.00", vatCost: "89.60" }]);
  });
});
