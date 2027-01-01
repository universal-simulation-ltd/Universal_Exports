import { buildSectionPdf, type SectionPdfInput } from "@/lib/sectionPdf";

// One PDF of the shipment's paperwork, in the sidebar's order, for the step
// that still wants paper (customs, the border, a forwarder's file). Each
// document is built exactly as its own Download PDF builds it
// (lib/sectionPdf.ts) and the pages are joined here, in this browser: nothing
// is uploaded. pdf-lib loads on the first pack, not with the editor.

/** The documents a pack can hold, in the order they are printed. */
export const PACK_ORDER = [
  "estimate-quote",
  "purchase-order",
  "invoice",
  "picking-list",
  "delivery-note",
  "certificate-of-origin",
  "bill-of-lading",
  "receipt",
  "credit-note",
] as const;

/**
 * Which documents go in: the ones you issue that have been started (saved,
 * locked, or with something typed in). A document the other side sends is
 * recorded here by its reference only, so there is nothing of it to print.
 */
export function packDocIds(opts: {
  isReceived: (docId: string) => boolean;
  started: (docId: string) => boolean;
}): string[] {
  return PACK_ORDER.filter((id) => !opts.isReceived(id) && opts.started(id));
}

export interface PackResult {
  blob: Blob;
  pages: number;
  /** How many documents went in. */
  documents: number;
}

/** Build each document and join them, in the order given. */
export async function buildPrintPack(parts: SectionPdfInput[]): Promise<PackResult> {
  const { PDFDocument } = await import("pdf-lib");
  const pack = await PDFDocument.create();
  pack.setProducer("Universal Exports");
  pack.setCreator("Universal Exports");
  let documents = 0;
  for (const part of parts) {
    const blob = await buildSectionPdf(part);
    const source = await PDFDocument.load(await blob.arrayBuffer());
    const pages = await pack.copyPages(source, source.getPageIndices());
    for (const page of pages) pack.addPage(page);
    documents += 1;
  }
  const bytes = await pack.save();
  return { blob: new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/pdf" }), pages: pack.getPageCount(), documents };
}

export function packFileName(projectName: string): string {
  const base = projectName.replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "").toLowerCase() || "project";
  return `${base}-print-pack.pdf`;
}
