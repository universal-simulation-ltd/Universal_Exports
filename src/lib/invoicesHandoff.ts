// "Start from a Universal Invoices document". The two apps are served from one
// web address (opensource.unisim.co.uk), so Invoices leaves the document in
// this browser's localStorage and opens /exports/app; nothing is sent to a
// server. Exports takes it once and makes a project from it.
//
// The contract, version 1:
//   localStorage["universal:handoff:invoices-to-exports"] = JSON.stringify({
//     v: 1,
//     sentAt: Date.now(),
//     accountId: <signed-in user's id, or null when signed out>,
//     document: <the Invoices document: kind, number, date, currency, taxMode,
//                lines, discount?, notes, paymentTerms, client, issuer>,
//   })
// Money is in the currency's minor units, as Invoices stores it: hundredths,
// or whole yen (lib/currency.ts). Pictures are not needed.

import { currencyDecimals } from "./currency";
import type { CompanyDetails } from "./contactStore";
import type { CatalogueProduct } from "./productCatalogueStore";

export const HANDOFF_KEY = "universal:handoff:invoices-to-exports";
/** An older note was left behind, not just sent. */
export const HANDOFF_MAX_AGE_MS = 60 * 60 * 1000;

type Discount = { percent?: number; amount?: number };

interface InvoicesDocument {
  kind: string;
  number?: string;
  date?: string;
  currency?: string;
  taxMode?: string;
  notes?: string;
  paymentTerms?: string;
  discount?: Discount;
  lines: { code?: string; description?: string; quantity: number; unitPrice: number; taxRate?: number; discount?: Discount }[];
  client?: { name?: string; address?: string[]; vatNumber?: string; country?: string; contact?: { name?: string; email?: string } };
  issuer?: {
    name?: string;
    shortName?: string;
    address?: string[];
    country?: string;
    registeredCountry?: string;
    contact?: { name?: string; phone?: string; email?: string };
    legalIds?: Record<string, string | undefined>;
  };
}

export interface Handoff {
  accountId: string | null;
  document: InvoicesDocument;
}

/** Takes the waiting document, once. Null when there is none; "unreadable" when what waits is not one. */
export function takeHandoff(now = Date.now(), storage: Pick<Storage, "getItem" | "removeItem"> = localStorage): Handoff | "unreadable" | null {
  let raw: string | null;
  try {
    raw = storage.getItem(HANDOFF_KEY);
    if (raw === null) return null;
    storage.removeItem(HANDOFF_KEY);
  } catch {
    return null;
  }
  try {
    const value = JSON.parse(raw) as { v?: unknown; sentAt?: unknown; accountId?: unknown; document?: Partial<InvoicesDocument> };
    if (typeof value.sentAt === "number" && now - value.sentAt > HANDOFF_MAX_AGE_MS) return null;
    const doc = value.document;
    const numbers = (n: unknown) => typeof n === "number" && Number.isFinite(n) && n >= 0;
    // Credit lines (below nothing) have no place in Exports' totals.
    if (value.v !== 1 || !doc || !Array.isArray(doc.lines) || !doc.lines.every((l) => l && numbers(l.quantity) && numbers(l.unitPrice))) return "unreadable";
    return { accountId: typeof value.accountId === "string" ? value.accountId : null, document: doc as InvoicesDocument };
  } catch {
    return "unreadable";
  }
}

const SECTION: Record<string, string> = {
  quote: "estimate-quote",
  estimate: "estimate-quote",
  proforma: "invoice",
  invoice: "invoice",
  "delivery-note": "delivery-note",
};

const off = (of: number, d?: Discount) =>
  Math.max(0, Math.min(of, d?.percent !== undefined ? (of * d.percent) / 100 : (d?.amount ?? 0)));

function countryName(value: string | undefined): string {
  if (!value || value.length !== 2) return value ?? "";
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(value.toUpperCase()) ?? value;
  } catch {
    return value;
  }
}

const joined = (lines?: string[]) => (lines ?? []).map((l) => l.trim()).filter(Boolean).join(", ");
const plain = (markup: string) => markup.replace(/\*\*|__|(?<![\w*])\*|\*(?![\w*])/g, "");

export function projectFromHandoff(doc: InvoicesDocument, id: string): {
  name: string;
  forms: Record<string, Record<string, string>>;
  otherParty: CompanyDetails;
  issuer: CompanyDetails;
} {
  const clientName = doc.client?.name?.trim() ?? "";
  const otherParty: CompanyDetails = {
    registeredName: clientName,
    tradingName: "",
    companyNumber: "",
    vatNumber: doc.client?.vatNumber ?? "",
    eoriNumber: "",
    address: joined(doc.client?.address),
    country: countryName(doc.client?.country),
    contactName: doc.client?.contact?.name ?? "",
    telephone: "",
    email: doc.client?.contact?.email ?? "",
  };
  const issuer: CompanyDetails = {
    registeredName: doc.issuer?.name ?? "",
    tradingName: doc.issuer?.shortName ?? "",
    companyNumber: doc.issuer?.legalIds?.registration ?? "",
    vatNumber: doc.issuer?.legalIds?.vat ?? "",
    eoriNumber: doc.issuer?.legalIds?.eori ?? "",
    address: joined(doc.issuer?.address),
    country: countryName(doc.issuer?.registeredCountry || doc.issuer?.country),
    contactName: doc.issuer?.contact?.name ?? "",
    telephone: doc.issuer?.contact?.phone ?? "",
    email: doc.issuer?.contact?.email ?? "",
  };

  // Each line's amount after its own discount, in minor units. The document's
  // discount goes in as the order's, which dealFigures (lib/lineItems.ts) takes
  // off as Invoices does, so the totals match.
  const gross = doc.lines.map((l) => l.quantity * l.unitPrice);
  const lineNet = doc.lines.map((l) => Math.round(l.quantity * (l.unitPrice - Math.round(off(l.unitPrice, l.discount)))));
  const subtotal = lineNet.reduce((a, b) => a + b, 0);
  const wholeOff = Math.round(off(subtotal, doc.discount));
  const rates = doc.lines.map((l) => (doc.taxMode === "standard" ? (l.taxRate ?? 0) : 0));
  const unit = 10 ** currencyDecimals(doc.currency);

  const products: CatalogueProduct[] = doc.lines.map((l, i) => {
    const [first = "", ...rest] = (l.description ?? "").split("\n");
    return {
      id: `inv-${id}-${i}`,
      code: l.code ?? "",
      hsCode: "",
      name: first.trim() || l.code || `${i + 1}`,
      description: rest.join(" ").trim(),
      unitPrice: l.unitPrice / unit,
      vatPercent: rates[i],
    };
  });
  const lines = doc.lines.map((l, i) => {
    const fixed = Math.round(gross[i]) - lineNet[i];
    return { catalogueId: products[i].id, units: String(l.quantity), discount: "", discountAmount: fixed > 0 ? String(fixed / unit) : "" };
  });

  const section = SECTION[doc.kind] ?? "invoice";
  const currency = doc.currency ?? "";
  const forms: Record<string, Record<string, string>> = {
    transaction: {
      currency,
      drawer: issuer.registeredName,
      drawee: clientName,
      paymentTerms: doc.paymentTerms ?? "",
    },
    "product-details": {
      productLines: JSON.stringify(lines),
      ownProducts: JSON.stringify(products),
      ...(wholeOff > 0 ? { globalDiscount: String(wholeOff / unit) } : {}),
    },
    [section]: {
      referenceNo: doc.number ?? "",
      date: doc.date ?? "",
      issuedBy: issuer.registeredName,
      counterparty: clientName,
      docCurrency: currency,
      notes: plain(doc.notes ?? ""),
    },
  };
  const name = [doc.number, clientName].filter(Boolean).join(" · ") || "Universal Invoices";
  return { name, forms, otherParty, issuer };
}

/** The products a project carries itself (brought from Invoices), not in the catalogue. */
export function ownProducts(forms: Record<string, Record<string, string>>): CatalogueProduct[] {
  try {
    const list: unknown = JSON.parse(forms["product-details"]?.ownProducts || "[]");
    return Array.isArray(list) ? (list as CatalogueProduct[]) : [];
  } catch {
    return [];
  }
}
