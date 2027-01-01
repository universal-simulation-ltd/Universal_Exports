// Certificates that travel with one shipment: a health certificate for food,
// a plant health (phytosanitary) certificate, a certificate of conformity, an
// inspection or fumigation certificate, and so on. Somebody else issues them
// (a vet, an inspector, a lab, an insurer), so here they are recorded: which
// one, its number, who issued it and until when it is good, with the file
// attached (components/ShipmentCertificates.tsx).
//
// Kept with the project, in forms["certificates"].items, as JSON. The
// certificate of origin has its own section and is not one of these.

export const CERTIFICATE_KINDS = [
  "health",
  "phyto",
  "conformity",
  "inspection",
  "fumigation",
  "dangerous",
  "insurance",
  "licence",
  "other",
] as const;

export type CertificateKind = (typeof CERTIFICATE_KINDS)[number];

/** The kind's name on the generated documents, which stay in English (documentPdf.ts). */
export const CERTIFICATE_ENGLISH: Record<CertificateKind, string> = {
  health: "Health certificate",
  phyto: "Phytosanitary certificate",
  conformity: "Certificate of conformity",
  inspection: "Inspection certificate",
  fumigation: "Fumigation certificate",
  dangerous: "Dangerous goods declaration",
  insurance: "Insurance certificate",
  licence: "Export or import licence",
  other: "Certificate",
};

export interface ShipmentCertificate {
  id: string;
  kind: CertificateKind;
  /** What it is, in the person's own words: only for "other". */
  name?: string;
  reference: string;
  issuer: string;
  /** yyyy-mm-dd, or empty. */
  issued: string;
  expires: string;
}

const isKind = (k: unknown): k is CertificateKind => typeof k === "string" && (CERTIFICATE_KINDS as readonly string[]).includes(k);
const text = (v: unknown) => (typeof v === "string" ? v : "");
const day = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");

/** The section a certificate's files are attached under (lib/attachments.ts). */
export const certificateDocId = (id: string) => `certificate-${id}`;

export const newCertificateId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/** forms["certificates"].items as stored. Anything unreadable is left out. */
export function parseCertificates(raw: string | undefined): ShipmentCertificate[] {
  try {
    const parsed: unknown = JSON.parse(raw || "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((c): c is Record<string, unknown> => !!c && typeof c === "object" && typeof (c as { id?: unknown }).id === "string")
      .map((c) => ({
        id: c.id as string,
        kind: isKind(c.kind) ? c.kind : "other",
        ...(text(c.name).trim() ? { name: text(c.name) } : {}),
        reference: text(c.reference),
        issuer: text(c.issuer),
        issued: day(c.issued),
        expires: day(c.expires),
      }));
  } catch {
    return [];
  }
}

/** What it is called on a generated document. */
export function certificateEnglishName(c: ShipmentCertificate): string {
  return c.kind === "other" && c.name?.trim() ? c.name.trim() : CERTIFICATE_ENGLISH[c.kind];
}

/** Recorded: it has its number or the day it was issued. */
export const isRecorded = (c: ShipmentCertificate) => !!(c.reference.trim() || c.issued);

export type CertificateState = "ok" | "expired" | "expiresBeforeArrival";

/**
 * Whether a certificate is still good. `today` and `arrival` are yyyy-mm-dd;
 * a certificate with no expiry day is never flagged. One that runs out on the
 * day itself is still good that day.
 */
export function certificateState(c: ShipmentCertificate, today: string, arrival?: string): CertificateState {
  if (!c.expires) return "ok";
  if (c.expires < today) return "expired";
  if (arrival && /^\d{4}-\d{2}-\d{2}$/.test(arrival) && c.expires < arrival) return "expiresBeforeArrival";
  return "ok";
}
