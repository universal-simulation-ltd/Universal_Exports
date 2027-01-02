import { currencyDecimals, wholeIn } from "./currency";
import type { CatalogueProduct } from "./productCatalogueStore";

// The deal's product lines, worked out once: the spreadsheet download and the
// agreement's checks both read them from here. The sums are the ones every
// document uses (dealTotals below, businessPdf.ts): a percentage and a fixed
// amount off the line, then VAT on what is left. In a currency with no
// decimals (lib/currency.ts) each line comes to a whole amount, and the tax to
// a whole amount per rate, as Universal Invoices works it out.

export interface StoredLine {
  catalogueId: string;
  units: string;
  discount?: string;
  discountAmount?: string;
}

export interface LineItem {
  /** Its place in the list, from 1. */
  position: number;
  /** False when the line names a product that is no longer in the catalogue. */
  matched: boolean;
  code: string;
  name: string;
  description: string;
  hsCode: string;
  units: number;
  unitPrice: number;
  /** Taken off the line, percentage and fixed amount together. */
  discount: number;
  net: number;
  vatPercent: number;
  vat: number;
  total: number;
}

/** product-details.productLines as stored; anything unreadable is no lines. */
export function parseLines(raw: string | undefined): StoredLine[] {
  try {
    const parsed: unknown = JSON.parse(raw || "[]");
    return Array.isArray(parsed) ? (parsed as StoredLine[]).filter((l) => l && typeof l === "object") : [];
  } catch {
    return [];
  }
}

/** Every line, in order. One whose product is gone is kept, unmatched and unpriced. */
export function lineItems(raw: string | undefined, catalogue: CatalogueProduct[], currency?: string): LineItem[] {
  return parseLines(raw).map((line, i) => {
    const product = catalogue.find((p) => p.id === line.catalogueId);
    const units = parseFloat(line.units) || 0;
    if (!product) {
      return { position: i + 1, matched: false, code: "", name: "", description: "", hsCode: "", units, unitPrice: 0, discount: 0, net: 0, vatPercent: 0, vat: 0, total: 0 };
    }
    const percent = parseFloat(line.discount || "0") || 0;
    const fixed = parseFloat(line.discountAmount || "0") || 0;
    const gross = product.unitPrice * units;
    const net = wholeIn(Math.max(0, gross - gross * (percent / 100) - fixed), currency);
    const vat = wholeIn(net * (product.vatPercent / 100), currency);
    return {
      position: i + 1,
      matched: true,
      code: product.code || "",
      name: product.name || "",
      description: product.description || "",
      hsCode: product.hsCode || "",
      units,
      unitPrice: product.unitPrice,
      discount: gross - net,
      net,
      vatPercent: product.vatPercent || 0,
      vat,
      total: net + vat,
    };
  });
}

export interface DealTotals {
  totalBeforeTax: number;
  totalTax: number;
  totalIncTax: number;
}

/** What the lines come to. One whose product is gone counts for nothing. */
export function dealTotals(raw: string | undefined, catalogue: CatalogueProduct[], currency?: string): DealTotals {
  let totalBeforeTax = 0;
  // In yen the tax is rounded once for each rate, not once for each line.
  const byRate = currencyDecimals(currency) === 0;
  const taxes = new Map<number, number>();
  for (const l of lineItems(raw, catalogue, currency)) {
    totalBeforeTax += l.net;
    const key = byRate ? l.vatPercent : l.position;
    taxes.set(key, (taxes.get(key) ?? 0) + l.net * (l.vatPercent / 100));
  }
  let totalTax = 0;
  for (const tax of taxes.values()) totalTax += wholeIn(tax, currency);
  return { totalBeforeTax, totalTax, totalIncTax: totalBeforeTax + totalTax };
}

/**
 * A whole document's discount, shared over its lines. First over the tax
 * rates, as Invoices does (computeTotals in @unisim/doc: each rate's new base
 * is rounded, the largest takes what is left), so the tax comes to the same;
 * then over each rate's lines by value, rounded as they add up, so no share is
 * ever below nothing.
 */
export function shareOut(whole: number, lineNet: number[], rates: number[]): number[] {
  const subtotal = lineNet.reduce((a, b) => a + b, 0);
  const share = lineNet.map(() => 0);
  if (!whole || !subtotal) return share;
  const bands = [...new Set(rates)].sort((a, b) => a - b).map((rate) => {
    const at = rates.flatMap((r, i) => (r === rate ? [i] : []));
    return { at, base: at.reduce((sum, i) => sum + lineNet[i], 0), off: 0 };
  });
  const largest = bands.reduce((a, b) => (b.base > a.base ? b : a));
  for (const b of bands) if (b !== largest) b.off = b.base - Math.round((b.base * (subtotal - whole)) / subtotal);
  largest.off = whole - bands.reduce((sum, b) => sum + b.off, 0);
  for (const { at, base, off } of bands) {
    let upTo = 0;
    let given = 0;
    for (const i of at) {
      upTo += lineNet[i];
      share[i] = base ? Math.round((off * upTo) / base) - given : 0;
      given += share[i];
    }
  }
  return share;
}

/** The picking list's ticks, keyed by the line's place from 0 (picking-list.pickedItems). */
export function parsePicked(raw: string | undefined): Record<number, boolean> {
  try {
    const parsed: unknown = JSON.parse(raw || "{}");
    return parsed && typeof parsed === "object" ? (parsed as Record<number, boolean>) : {};
  } catch {
    return {};
  }
}

export interface QuantityFindings {
  /** Places (from 1) of lines whose product is no longer in the catalogue. */
  unmatched: number[];
  totalUnits: number;
  /** Null until the picking list has been started. */
  picking: { picked: number; of: number } | null;
}

/**
 * What the agreement's checklist says about quantities. The quote, invoice,
 * picking list and delivery note all print from the one list of products, so
 * their quantities cannot disagree; what can go wrong is a line that has lost
 * its product (it drops out of the totals and every PDF) and a picking list
 * left part ticked.
 */
export function quantityFindings(items: LineItem[], pickingForm: Record<string, string> | undefined): QuantityFindings {
  const picked = parsePicked(pickingForm?.pickedItems);
  const started = !!(pickingForm?.pickedBy?.trim() || pickingForm?.datePicked?.trim() || Object.values(picked).some(Boolean));
  return {
    unmatched: items.filter((l) => !l.matched).map((l) => l.position),
    totalUnits: items.reduce((sum, l) => sum + l.units, 0),
    picking: started && items.length ? { picked: items.filter((_, i) => picked[i]).length, of: items.length } : null,
  };
}
