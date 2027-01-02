import { plainAmount } from "./currency";
import type { AgreementTariff } from "./exportAgreementPdf";
import { percentOf, type AppliedRule } from "./tariff";

/**
 * The applied customs rules as the agreement prints them: the rates, and what
 * they come to where that can be worked out from the goods' value.
 */
export function agreementTariffs(rules: Partial<AppliedRule>[], goodsByName: Record<string, number>, currency: string): AgreementTariff[] {
  return rules
    .map((r) => {
      // Products sharing one HS code are applied as one rule named "A + B",
      // so its goods value is the sum of theirs.
      const name = r.productName || "";
      const goods = goodsByName[name] ?? name.split(" + ").reduce((sum, part) => sum + (goodsByName[part] ?? 0), 0);
      // A duty charged by weight has no cost that can be worked out here, and
      // so nor has the VAT on top of it.
      const dutyRate = percentOf(r.preferentialDuty || r.thirdCountryDuty);
      const vatRate = percentOf(r.vat);
      const dutyCost = goods > 0 && dutyRate !== null ? goods * (dutyRate / 100) : null;
      const vatCost = dutyCost !== null && vatRate !== null ? (goods + dutyCost) * (vatRate / 100) : null;
      return {
        product: name,
        hsCode: r.hsCode || "",
        duty: r.preferentialDuty ? `${r.thirdCountryDuty || ""} (pref ${r.preferentialDuty})`.trim() : (r.thirdCountryDuty || ""),
        vat: r.vat || "",
        dutyCost: dutyCost === null ? undefined : plainAmount(dutyCost, currency),
        vatCost: vatCost === null ? undefined : plainAmount(vatCost, currency),
        currency: currency || undefined,
      };
    })
    .filter((t) => t.product || t.hsCode);
}
