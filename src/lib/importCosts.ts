/**
 * What goods cost once they are in the UK: duty and import VAT on top of the
 * price. An estimate, worked out the way GOV.UK describes it (both read
 * 2026-12-31):
 *
 *  - Customs value: the price paid, plus transport and insurance to the UK border.
 *    https://www.gov.uk/guidance/delivery-costs-to-include-in-the-customs-value
 *  - VAT value: the customs value, plus the duty, plus costs to the first UK
 *    destination.
 *    https://www.gov.uk/guidance/working-out-the-vat-value-using-the-customs-value-of-the-imported-goods
 */
import type { CatalogueProduct } from "./productCatalogueStore";
import { percentOf, tenDigits } from "./tariff";

export interface OrderLine {
  catalogueId: string;
  units: string;
  discount?: string;
  discountAmount?: string;
}

const num = (s?: string) => parseFloat(s ?? "") || 0;

export function readLines(raw?: string): OrderLine[] {
  try {
    const lines: unknown = JSON.parse(raw || "[]");
    return Array.isArray(lines) ? lines : [];
  } catch {
    return [];
  }
}

/** A line's value before tax, after its discounts. */
export function lineValue(line: OrderLine, product: CatalogueProduct): number {
  const gross = product.unitPrice * num(line.units);
  return Math.max(0, gross - gross * (num(line.discount) / 100) - num(line.discountAmount));
}

/** The duty and VAT to use for a code. `preferentialDuty` only when chosen. */
export interface Rates {
  thirdCountryDuty: string;
  preferentialDuty?: string | null;
  vat: string;
}

export interface ImportCostInput {
  lines: OrderLine[];
  catalogue: CatalogueProduct[];
  /** By the code's ten digits. */
  rates: Record<string, Rates | undefined>;
  /** Taken off the whole order, and the supplier's own shipping charge, in the deal's currency. */
  orderDiscount?: number;
  supplierShipping?: number;
  /** How much of the deal's currency £1 buys. */
  rate: number;
  /** In pounds. */
  freight?: number;
  insurance?: number;
  /** Anti-dumping, or a duty charged by weight. */
  extraDuty?: number;
  /** The seller pays the duty (DDP): it is in the price already. */
  dutyInPrice?: boolean;
  /** Clearance, handling and delivery inside the UK. */
  ukCosts?: number;
}

export interface ImportCostLine {
  name: string;
  hsCode: string;
  units: number;
  /** In pounds. */
  goods: number;
  dutyRate: number | null;
  vatRate: number | null;
  duty: number;
  vat: number;
  landed: number;
  landedPerUnit: number | null;
}

export interface ImportCosts {
  lines: ImportCostLine[];
  goods: number;
  transport: number;
  customsValue: number;
  duty: number;
  ukCosts: number;
  vat: number;
  /** Everything but the VAT, which a VAT-registered business can usually reclaim. */
  landed: number;
  total: number;
  /** Lines left out of the duty and VAT, because the rate isn't known or isn't a percentage. */
  incomplete: string[];
}

/** Null when there is nothing to work out yet. */
export function importCosts(input: ImportCostInput): ImportCosts | null {
  if (!(input.rate > 0)) return null;
  const priced = input.lines.flatMap((line) => {
    const product = input.catalogue.find((p) => p.id === line.catalogueId);
    return product ? [{ product, units: num(line.units), value: lineValue(line, product) }] : [];
  });
  const listed = priced.reduce((sum, l) => sum + l.value, 0);
  if (listed <= 0) return null;

  const goods = Math.max(0, listed - (input.orderDiscount ?? 0)) / input.rate;
  const transport = (input.supplierShipping ?? 0) / input.rate + (input.freight ?? 0) + (input.insurance ?? 0);
  const extraDuty = input.dutyInPrice ? 0 : input.extraDuty ?? 0;
  const ukCosts = input.ukCosts ?? 0;

  const incomplete: string[] = [];
  const lines = priced.map(({ product, units, value }): ImportCostLine => {
    // Costs for the whole shipment are shared out by value.
    const share = value / listed;
    const rates = input.rates[tenDigits(product.hsCode)];
    const dutyRate = input.dutyInPrice ? 0 : rates ? percentOf(rates.preferentialDuty || rates.thirdCountryDuty) : null;
    const vatRate = rates ? percentOf(rates.vat) : null;
    if (dutyRate === null || vatRate === null) incomplete.push(product.name);
    const border = (goods + transport) * share;
    const duty = border * ((dutyRate ?? 0) / 100) + extraDuty * share;
    const beforeVat = border + duty + ukCosts * share;
    return {
      name: product.name,
      hsCode: product.hsCode,
      units,
      goods: goods * share,
      dutyRate,
      vatRate,
      duty,
      vat: beforeVat * ((vatRate ?? 0) / 100),
      landed: beforeVat,
      landedPerUnit: units > 0 ? beforeVat / units : null,
    };
  });

  const duty = lines.reduce((sum, l) => sum + l.duty, 0);
  const vat = lines.reduce((sum, l) => sum + l.vat, 0);
  const customsValue = goods + transport;
  const landed = customsValue + duty + ukCosts;
  return { lines, goods, transport, customsValue, duty, ukCosts, vat, landed, total: landed + vat, incomplete };
}

/** Whether the price already covers freight and insurance to the UK, by Incoterm. */
export function priceCovers(incoterm: string): "nothing" | "freight" | "freightAndInsurance" | "duty" | null {
  if (["EXW", "FCA", "FAS", "FOB"].includes(incoterm)) return "nothing";
  if (["CFR", "CPT"].includes(incoterm)) return "freight";
  if (["CIF", "CIP", "DAP", "DPU"].includes(incoterm)) return "freightAndInsurance";
  if (incoterm === "DDP") return "duty";
  return null;
}
