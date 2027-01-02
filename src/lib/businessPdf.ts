import type { BusinessDoc, BusinessDocKind, BusinessLine, CurrencyCode, PdfImage } from "@unisim/doc";
import { currencyDecimals } from "./currency";
import { dealTotals, lineItems, shareOut } from "./lineItems";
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

const CURRENCIES: CurrencyCode[] = ["EUR", "GBP", "USD", "JPY"];

export interface ProductLineRow {
  catalogueId: string;
  units: string;
  discount?: string;
  discountAmount?: string;
}

export interface ExportsBusinessInput {
  docId: string;
  /** The document's own fields (referenceNo, date, notes, docCurrency…). */
  fields: Record<string, string>;
  /** Used when the document names none: the transaction's. */
  fallbackCurrency?: string;
  /** product-details.productLines, as stored. */
  productLines?: string;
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

/**
 * A completed Exports document as a BusinessDoc, or null when it can't print
 * that way (not one of BUSINESS_KINDS, no products, a currency the renderer
 * has no symbol for, or yen that would not come to the deal's own total) — the
 * caller then falls back to the rows.
 *
 * The renderer takes a line's discount off each unit, rounded, then multiplies.
 * In yen that is up to half a yen for every unit, so a yen discount that does
 * not divide evenly is taken off the whole document, and the total is checked
 * before the table is used.
 */
export function toBusinessDoc(input: ExportsBusinessInput): BusinessDoc | null {
  const kind = BUSINESS_KINDS[input.docId];
  if (!kind) return null;
  let rows: ProductLineRow[] = [];
  try {
    rows = JSON.parse(input.productLines || "[]");
  } catch {
    rows = [];
  }
  const code = (input.fields.docCurrency || input.fallbackCurrency || "GBP").trim().toUpperCase();
  if (!CURRENCIES.includes(code as CurrencyCode)) return null;
  const unit = 10 ** currencyDecimals(code);
  const minor = (major: number) => Math.round(major * unit);
  const exact = unit === 1 && kind !== "delivery-note" && kind !== "packing-list";
  const nets = exact ? lineItems(input.productLines, input.catalogue, code) : [];
  let wholeDiscount = 0;
  const printed: number[] = [];

  const lines: BusinessLine[] = [];
  for (const [i, row] of rows.entries()) {
    const product = input.catalogue.find((p) => p.id === row.catalogueId);
    if (!product) continue;
    const quantity = parseFloat(row.units) || 0;
    const percent = parseFloat(row.discount || "0") || 0;
    // Exports takes a fixed amount off the line's total; the renderer takes it off each unit.
    const fixed = parseFloat(row.discountAmount || "0") || 0;
    const unitPrice = minor(product.unitPrice);
    let discount: BusinessLine["discount"] =
      fixed > 0 && quantity > 0
        ? { amount: Math.round(unitPrice * (percent / 100) + minor(fixed) / quantity) }
        : percent > 0
          ? { percent }
          : undefined;
    if (exact) {
      // A price with a part of a yen in it can't be printed.
      if (unitPrice !== product.unitPrice) return null;
      // What the renderer makes of the line: the discount off one unit, rounded, then the quantity.
      const off = !discount ? 0 : "percent" in discount ? Math.round((unitPrice * discount.percent) / 100) : discount.amount;
      let total = Math.round(quantity * (unitPrice - Math.min(unitPrice, off)));
      if (total !== nets[i].net) {
        total = Math.round(quantity * unitPrice);
        wholeDiscount += total - nets[i].net;
        discount = undefined;
      }
      printed.push(total);
    }
    lines.push({
      code: product.code || undefined,
      description: [product.name, product.description, product.hsCode ? `HS code ${product.hsCode}` : ""].filter(Boolean).join("\n"),
      quantity,
      unitPrice,
      ...(discount ? { discount } : {}),
      taxRate: product.vatPercent || 0,
    });
  }
  if (!lines.length) return null;

  const taxed = lines.some((l) => (l.taxRate ?? 0) > 0);
  const from = input.from ?? {};
  const to = input.to ?? {};
  const ids = [from.vatNumber && `VAT ${from.vatNumber}`, from.eoriNumber && `EORI ${from.eoriNumber}`].filter(Boolean).join(" · ");
  // A picking list is dated by when it was picked.
  const own = input.docId === "picking-list" ? input.fields.datePicked : input.fields.date;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(own ?? "") ? own! : input.today;

  const doc: BusinessDoc = {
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
    ...(wholeDiscount > 0 ? { discount: { amount: wholeDiscount } } : {}),
    notes: input.fields.notes || undefined,
  };
  if (exact) {
    // The tax the renderer will print: its rates share the whole document's discount.
    const rates = lines.map((l) => l.taxRate ?? 0);
    const share = shareOut(wholeDiscount, printed, rates);
    const tax = [...new Set(rates)].reduce((sum, rate) => sum + Math.round((printed.reduce((base, n, i) => base + (rates[i] === rate ? n - share[i] : 0), 0) * rate) / 100), 0);
    if (tax !== dealTotals(input.productLines, input.catalogue, code).totalTax) return null;
  }
  return doc;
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
