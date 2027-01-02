import { currencyDecimals } from "./currency";
import type { CatalogueProduct } from "./productCatalogueStore";

// The deal's product lines and what they come to, worked out once: the screens,
// the PDFs, the spreadsheets, the agreement and its XML all take their figures
// from dealFigures, so they cannot disagree.
//
// There are two ways of working it out. Today's (2) rounds each line to the
// currency's smallest unit, takes the order's discount off every tax rate in
// proportion, rounds the tax once per rate (as Universal Invoices does:
// computeTotals in @unisim/doc), and adds shipping, which carries no tax. The
// first (1) left the order's discount and the shipping out. A section locked
// before today's way existed keeps the first, so its PDF still prints what it
// printed then; see calcFor.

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

/** The two ways of working a deal out (see the top of this file). */
export type Calc = 1 | 2;

type Forms = Record<string, Record<string, string> | undefined>;

/** The field a section keeps its way in, written when it is locked. None means the first. */
const CALC_FIELD = "calc";
const PRICED = new Set(["product-details", "estimate-quote", "purchase-order", "invoice", "delivery-note", "receipt", "credit-note"]);

/** How a section's figures are worked out: a locked one as when it was locked, an open one as the products are. */
export function calcFor(sectionId: string, forms: Forms, isLocked: (sectionId: string) => boolean): Calc {
  if (isLocked(sectionId)) return forms[sectionId]?.[CALC_FIELD] === "2" ? 2 : 1;
  return sectionId === "product-details" ? 2 : calcFor("product-details", forms, isLocked);
}

/** What to keep with a section as it is locked. */
export function calcMark(sectionId: string, forms: Forms, isLocked: (sectionId: string) => boolean): Record<string, string> {
  if (!PRICED.has(sectionId)) return {};
  const open = (id: string) => id !== sectionId && isLocked(id);
  return { [CALC_FIELD]: calcFor(sectionId, forms, open) === 2 ? "2" : "" };
}

const num = (s?: string) => parseFloat(s || "") || 0;

function readLine(line: StoredLine, i: number, catalogue: CatalogueProduct[]) {
  const product = catalogue.find((p) => p.id === line.catalogueId);
  const gross = (product?.unitPrice ?? 0) * num(line.units);
  return {
    item: {
      position: i + 1,
      matched: !!product,
      code: product?.code || "",
      name: product?.name || "",
      description: product?.description || "",
      hsCode: product?.hsCode || "",
      units: num(line.units),
      unitPrice: product?.unitPrice ?? 0,
      vatPercent: product?.vatPercent || 0,
    },
    gross,
    net: product ? Math.max(0, gross - gross * (num(line.discount) / 100) - num(line.discountAmount)) : 0,
  };
}

/** One tax rate of the deal. */
export interface RateFigures {
  rate: number;
  /** The order's discount that falls on this rate, and the tax it takes with it. */
  discount: number;
  taxOff: number;
}

export interface DealFigures {
  calc: Calc;
  /** Every line, in order. One whose product is gone is kept, unmatched and unpriced. */
  items: LineItem[];
  rates: RateFigures[];
  orderDiscount: number;
  /** The lines less the order's discount. Shipping is not in it. */
  totalBeforeTax: number;
  totalTax: number;
  shipping: number;
  totalIncTax: number;
}

/** A sum in the currency's smallest unit. The detour by text undoes 1.005 × 100 = 100.49999. */
export const inMinor = (amount: number, currency?: string) => Math.round(Number((amount * 10 ** currencyDecimals(currency)).toFixed(6)));

/** The deal, from its product section as stored. */
export function dealFigures(products: Record<string, string> | undefined, catalogue: CatalogueProduct[], currency?: string, calc: Calc = 2): DealFigures {
  const read = parseLines(products?.productLines).map((l, i) => readLine(l, i, catalogue));
  if (calc === 1) {
    const items = read.map(({ item, gross, net }) => {
      const vat = net * (item.vatPercent / 100);
      return { ...item, discount: gross - net, net, vat, total: net + vat };
    });
    const totalBeforeTax = items.reduce((sum, l) => sum + l.net, 0);
    const totalTax = items.reduce((sum, l) => sum + l.vat, 0);
    return { calc, items, rates: [], orderDiscount: 0, totalBeforeTax, totalTax, shipping: 0, totalIncTax: totalBeforeTax + totalTax };
  }

  const unit = 10 ** currencyDecimals(currency);
  const nets = read.map((l) => inMinor(l.net, currency));
  const subtotal = nets.reduce((a, b) => a + b, 0);
  const off = Math.min(subtotal, Math.max(0, inMinor(num(products?.globalDiscount), currency)));
  const shipping = Math.max(0, inMinor(num(products?.globalShipping), currency));
  const bands = shareOut(off, nets, read.map((l) => l.item.vatPercent));

  // A line's tax is its part of its rate's, so the lines add up to the total.
  const sofar = new Map<number, { net: number; tax: number }>();
  const items = read.map(({ item, gross }, i) => {
    const at = sofar.get(item.vatPercent) ?? { net: 0, tax: 0 };
    const net = at.net + nets[i];
    const tax = Math.round((net * item.vatPercent) / 100);
    sofar.set(item.vatPercent, { net, tax });
    const vat = tax - at.tax;
    return { ...item, discount: inMinor(gross, currency) / unit - nets[i] / unit, net: nets[i] / unit, vat: vat / unit, total: (nets[i] + vat) / unit };
  });
  const taxed = bands.map((b) => ({ ...b, before: Math.round((b.base * b.rate) / 100), after: Math.round(((b.base - b.off) * b.rate) / 100) }));
  const tax = taxed.reduce((sum, b) => sum + b.after, 0);
  return {
    calc,
    items,
    rates: taxed.map((b) => ({ rate: b.rate, discount: b.off / unit, taxOff: (b.before - b.after) / unit })),
    orderDiscount: off / unit,
    totalBeforeTax: (subtotal - off) / unit,
    totalTax: tax / unit,
    shipping: shipping / unit,
    totalIncTax: (subtotal - off + tax + shipping) / unit,
  };
}

/**
 * A whole order's discount, shared over its tax rates as Invoices does
 * (computeTotals in @unisim/doc): each rate's new base is rounded, and the
 * largest takes what is left.
 */
function shareOut(whole: number, lineNet: number[], rates: number[]): { rate: number; base: number; off: number }[] {
  const subtotal = lineNet.reduce((a, b) => a + b, 0);
  const bands = [...new Set(rates)].sort((a, b) => a - b).map((rate) => ({ rate, base: lineNet.reduce((sum, n, i) => (rates[i] === rate ? sum + n : sum), 0), off: 0 }));
  if (!whole || !subtotal) return bands;
  const largest = bands.reduce((a, b) => (b.base > a.base ? b : a));
  for (const b of bands) if (b !== largest) b.off = b.base - Math.round((b.base * (subtotal - whole)) / subtotal);
  largest.off = whole - bands.reduce((sum, b) => sum + b.off, 0);
  return bands;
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
