import type { BusinessDoc } from "@unisim/doc";
import { currencyDecimals } from "@/lib/currency";
import { translate, type MessageKey } from "@/lib/i18n";
import { saveBlob } from "@/lib/spreadsheetOut";
import type { DocPdfParty } from "@/lib/documentPdf";

/** The issuer's logo and details, the other party and the project, stamped on a document's PDF. */
export interface DocBranding {
  from?: DocPdfParty | null;
  to?: DocPdfParty | null;
  logoDataUrl?: string;
  projectName?: string;
}

export interface SectionPdfInput {
  /** The section's name, as a message key. */
  title: MessageKey;
  /** [label key, value] rows. */
  fields: [MessageKey, string][];
  colSpanFields?: MessageKey[];
  branding?: DocBranding;
  /** The quote, invoice, delivery note or packing list as a line-item
   *  document (lib/businessPdf.ts): printed in place of the rows. */
  businessDoc?: BusinessDoc | null;
}

// Titles and labels are message keys so the screen can show them in the app's
// language while the PDF keeps printing them in English: the generated
// documents stay in English on purpose (see documentPdf.ts).
const english = (key: MessageKey) => translate("en", key);

/**
 * The line-item table, or null for the rows: no such document, or one in yen
 * with letters the table's font can't spell (Tōkyō). The rows' font can, and
 * yen printed as rows before the table could show it.
 */
async function buildTable({ title, branding, businessDoc }: SectionPdfInput): Promise<{ blob: Blob; fileName: string } | null> {
  if (!businessDoc) return null;
  const { buildBusinessPdf } = await import("@/lib/businessPdf");
  const built = await buildBusinessPdf(businessDoc, english(title), branding?.logoDataUrl);
  return built.dropped.length && currencyDecimals(businessDoc.currency) === 0 ? null : built;
}

/**
 * Build one document's PDF in this browser and download it. Used by a locked
 * section's Download PDF and by Generate Document on the open form, so both
 * give the same file. jsPDF loads on the first download, not with the editor.
 */
export async function downloadSectionPdf(input: SectionPdfInput): Promise<void> {
  const table = await buildTable(input);
  if (table) {
    saveBlob(table.blob, table.fileName);
    return;
  }
  const { title, fields, colSpanFields = [], branding } = input;
  const { downloadDocumentPdf } = await import("@/lib/documentPdf");
  await downloadDocumentPdf({
    title: english(title),
    fields: fields.map(([label, value]) => [english(label), value]),
    colSpanFields: colSpanFields.map(english),
    from: branding?.from,
    to: branding?.to,
    logoDataUrl: branding?.logoDataUrl,
    projectName: branding?.projectName,
  });
}

/**
 * The same file as downloadSectionPdf, handed back and not downloaded: the
 * print pack (lib/printPack.ts) joins several of them into one.
 */
export async function buildSectionPdf(input: SectionPdfInput): Promise<Blob> {
  const table = await buildTable(input);
  if (table) return table.blob;
  const { title, fields, colSpanFields = [], branding } = input;
  const { buildDocumentPdf } = await import("@/lib/documentPdf");
  const built = await buildDocumentPdf({
    title: english(title),
    fields: fields.map(([label, value]) => [english(label), value]),
    colSpanFields: colSpanFields.map(english),
    from: branding?.from,
    to: branding?.to,
    logoDataUrl: branding?.logoDataUrl,
    projectName: branding?.projectName,
  });
  URL.revokeObjectURL(built.url);
  return built.blob;
}
