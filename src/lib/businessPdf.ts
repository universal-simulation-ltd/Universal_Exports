import type { BusinessDoc, BusinessDocKind, BusinessLine, CurrencyCode, PdfImage } from "@unisim/doc";
import { currencyDecimals, plainPrice } from "./currency";
import { dealFigures, inMinor, parseLines, type Calc } from "./lineItems";
import type { CatalogueProduct } from "./productCatalogueStore";
import type { DocPdfParty } from "./documentPdf";

/**
 * The documents that print with a proper line-item table through the shared
 * business renderer (`@unisim/doc`, the one Universal Invoices uses), instead
 * of documentPdf.ts's label/value rows (2026-11-10, with the editor redesign).
 * Everything else — purchase order, certificates, bill of lading, letter of
 * credit — keeps documentPdf.ts.
 */
export const BUSINESS_KINDS: Record<string, BusinessDocKind> = {
  "estimate-quote": "quote",
  invoice: "invoice",
  "delivery-note": "delivery-note",
  "picking-list": "packing-list",
};

const CURRENCIES: CurrencyCode[] = [
  "EUR", "GBP", "USD",
  // No decimals (lib/currency.ts).
  "JPY", "KRW", "VND", "CLP", "ISK", "UGX", "XAF", "XOF", "XPF", "PYG", "RWF", "KMF", "GNF", "DJF", "BIF", "VUV", "UYI",
];

export interface ExportsBusinessInput {
  docId: string;
  /** The document's own fields (referenceNo, date, notes, docCurrency…). */
  fields: Record<string, string>;
  /** Used when the document names none: the transaction's. */
  fallbackCurrency?: string;
  /** The project's product section, as stored. */
  products?: Record<string, string>;
  /** How its figures are worked out (calcFor, lib/lineItems.ts). */
  calc?: Calc;
  catalogue: CatalogueProduct[];
  from?: DocPdfParty | null;
  to?: DocPdfParty | null;
  /** Today, when the document has no date of its own. */
  today: string;
}

const textLines = (s?: string) => (s ?? "").split(/\n|,(?=\s)/).map((x) => x.trim()).filter(Boolean);

function partyName(p?: DocPdfParty | null) {
  return (p?.registeredName || p?.tradingName || "").trim();
}

/** The lines as they were printed first, for a section locked then: a discount taken off each unit, rounded, and no order discount or shipping. */
function firstLines(input: ExportsBusinessInput, code: string): BusinessLine[] {
  return parseLines(input.products?.productLines).flatMap((row) => {
    const product = input.catalogue.find((p) => p.id === row.catalogueId);
    if (!product) return [];
    const quantity = parseFloat(row.units) || 0;
    const percent = parseFloat(row.discount || "0") || 0;
    const fixed = parseFloat(row.discountAmount || "0") || 0;
    const unitPrice = Math.round(product.unitPrice * 10 ** currencyDecimals(code));
    const discount: BusinessLine["discount"] =
      fixed > 0 && quantity > 0
        ? { amount: Math.round(unitPrice * (percent / 100) + Math.round(fixed * 10 ** currencyDecimals(code)) / quantity) }
        : percent > 0
          ? { percent }
          : undefined;
    return [{ ...describe(product), quantity, unitPrice, ...(discount ? { discount } : {}), taxRate: product.vatPercent || 0 }];
  });
}

const describe = (p: Pick<CatalogueProduct, "code" | "name" | "description" | "hsCode">) => ({
  code: p.code || undefined,
  description: [p.name, p.description, p.hsCode ? `HS code ${p.hsCode}` : ""].filter(Boolean).join("\n"),
});

/**
 * The lines, order discount and shipping, so that the renderer's total is the
 * deal's own (dealFigures). It takes a line's `discount` off one unit, rounded,
 * and then multiplies: one that comes out differently that way is taken off the
 * line as a whole (`lineDiscount`). It has no row for shipping, so that is a
 * line, and the order's discount is then one line for each tax
 * rate, as the renderer would take part of it off the shipping.
 */
function pricedLines(input: ExportsBusinessInput, code: string): { lines: BusinessLine[]; discount?: BusinessDoc["discount"] } {
  const minor = (amount: number) => inMinor(amount, code);
  const figures = dealFigures(input.products, input.catalogue, code);
  const rows = parseLines(input.products?.productLines);
  const lines: BusinessLine[] = [];
  for (const [i, item] of figures.items.entries()) {
    if (!item.matched) continue;
    const net = minor(item.net);
    const taxRate = item.vatPercent;
    const unitPrice = minor(item.unitPrice);
    // A price of half a penny can't be printed as one, so the line is printed whole.
    if (Math.abs(unitPrice - item.unitPrice * 10 ** currencyDecimals(code)) > 1e-6) {
      const { description, ...rest } = describe(item);
      const price = Math.abs(item.unitPrice * 100 - Math.round(item.unitPrice * 100)) > 1e-6 ? String(item.unitPrice) : plainPrice(item.unitPrice, code);
      lines.push({ ...rest, description: `${description}\n${item.units} at ${price} each`, quantity: 1, unitPrice: minor(item.net + item.discount), taxRate });
    } else {
      lines.push({ ...describe(item), quantity: item.units, unitPrice, taxRate });
    }
    const line = lines[lines.length - 1];
    const off = Math.round(line.quantity * line.unitPrice) - net;
    if (!off) continue;
    const percent = parseFloat(rows[i].discount || "") || 0;
    const fixed = parseFloat(rows[i].discountAmount || "") || 0;
    const comesTo = (each: number) => Math.round(line.quantity * (line.unitPrice - Math.min(line.unitPrice, each))) === net;
    if (!fixed && comesTo(Math.round((line.unitPrice * percent) / 100))) line.discount = { percent };
    else if (comesTo(Math.round(off / line.quantity))) line.discount = { amount: Math.round(off / line.quantity) };
    else line.lineDiscount = { amount: off, ...(percent && !fixed ? { percent } : {}) };
  }
  if (!lines.length) return { lines };
  const whole = minor(figures.orderDiscount);
  const shipping = minor(figures.shipping);
  const taxed = figures.items.some((l) => l.vatPercent > 0);
  if (shipping && whole && taxed) {
    const shared = figures.rates.filter((r) => r.discount);
    for (const r of shared) lines.push({ description: shared.length > 1 ? `Order discount (on goods at ${r.rate}% VAT)` : "Order discount", quantity: 1, unitPrice: -minor(r.discount), taxRate: r.rate });
  }
  if (shipping) lines.push({ description: "Shipping", quantity: 1, unitPrice: shipping, taxRate: 0 });
  return { lines, ...(whole && !(shipping && taxed) ? { discount: { amount: whole } } : {}) };
}

/**
 * A completed Exports document as a BusinessDoc, or null when it can't print
 * that way (not one of BUSINESS_KINDS, no products, or a currency the renderer
 * does not know) and the caller falls back to the rows.
 */
export function toBusinessDoc(input: ExportsBusinessInput): BusinessDoc | null {
  const kind = BUSINESS_KINDS[input.docId];
  if (!kind) return null;
  const code = (input.fields.docCurrency || input.fallbackCurrency || "GBP").trim().toUpperCase();
  if (!CURRENCIES.includes(code as CurrencyCode)) return null;
  // Yen and the others without decimals were printed as rows then.
  if (input.calc === 1 && currencyDecimals(code) === 0) return null;
  // No prices are printed on these, so nothing is added for them.
  const unpriced = kind === "delivery-note" || kind === "packing-list";
  const { lines, discount } = input.calc === 1 || unpriced ? { lines: firstLines(input, code), discount: undefined } : pricedLines(input, code);
  if (!lines.length) return null;

  const taxed = lines.some((l) => (l.taxRate ?? 0) > 0);
  const from = input.from ?? {};
  const to = input.to ?? {};
  const ids = [from.vatNumber && `VAT ${from.vatNumber}`, from.eoriNumber && `EORI ${from.eoriNumber}`].filter(Boolean).join(" · ");
  // A picking list is dated by when it was picked.
  const own = input.docId === "picking-list" ? input.fields.datePicked : input.fields.date;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(own ?? "") ? own! : input.today;

  return {
    kind,
    // The generated documents stay in English on purpose (documentPdf.ts).
    language: "en",
    numberStyle: "en",
    currency: code as CurrencyCode,
    taxMode: taxed ? "standard" : "export-exempt",
    number: input.fields.referenceNo || "",
    date,
    issuer: {
      name: partyName(from),
      address: [...textLines(from.address), from.country ?? ""].filter(Boolean),
      contact: { name: from.contactName || undefined, phone: from.telephone || undefined, email: from.email || undefined },
      footer: [partyName(from), ids].filter(Boolean),
    },
    client: {
      name: partyName(to) || input.fields.counterparty || "",
      address: [...textLines(to.address), to.country ?? ""].filter(Boolean),
      ...(to.contactName || to.email ? { contact: { name: to.contactName || undefined, email: to.email || undefined } } : {}),
    },
    lines,
    ...(discount ? { discount } : {}),
    notes: input.fields.notes || undefined,
  };
}

/** A logo of any format as the renderer's JPEG, on white (it has no transparency). */
async function jpegOf(dataUrl: string): Promise<PdfImage | null> {
  try {
    const img = new Image();
    img.src = dataUrl;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);
    const jpeg = canvas.toDataURL("image/jpeg", 0.9);
    const binary = atob(jpeg.slice(jpeg.indexOf(",") + 1));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return { jpeg: bytes, width: canvas.width, height: canvas.height };
  } catch {
    return null;
  }
}

/** Build the document through the shared renderer: the file, the name it is saved under, and the letters its font could not spell. */
export async function buildBusinessPdf(doc: BusinessDoc, title: string, logoDataUrl?: string): Promise<{ blob: Blob; fileName: string; dropped: string[] }> {
  const { businessDocToPdf } = await import("@unisim/doc");
  const logo = logoDataUrl ? await jpegOf(logoDataUrl) : null;
  const { blob, dropped } = businessDocToPdf({ ...doc, issuer: { ...doc.issuer, logo } }, { producer: "Universal Exports" });
  const safe = [title, doc.number].filter(Boolean).join(" ").replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "").toLowerCase() || "document";
  return { blob, fileName: `${safe}.pdf`, dropped };
}
