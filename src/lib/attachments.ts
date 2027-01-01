import { storeHostedFile, deleteHostedUpload, downloadHostedObject, type HostedUpload } from "@unisim/sdk";
import { HOSTED_PRODUCT, newObjectId } from "./hostedPaths";

// Files attached to a document (2026-12-31): the supplier's invoice, a scanned
// purchase order, the bank's letter of credit.
//
// Signed-in only. A file is far too big for a guest's browser storage, so it
// is kept online with the person's Universal ID, in the same "Hosted by
// UNI·SIM" store the agreement backups use (hostedStore.ts): the same ledger
// (`hosted_uploads`), the same free files pool, the same policies. Nothing new
// on the server.
//
// What tells an attachment from an agreement backup is its path:
//
//   <org_id>/exports/attachments/<user_id>/<project_id>/<doc_id>/<object_id>-<name>
//
// The first two segments are the ones the server checks (0226). The user id is
// in there because projects belong to a person, not a company, and the example
// project has the same id for everybody.

type Supabase = Parameters<typeof storeHostedFile>[0];

/** 10 MB a file. */
export const ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;

/**
 * What can be attached, by extension, and the type it is stored as. The type
 * comes from this list, never from the browser's guess (`file.type`), so a
 * page of HTML or an SVG can't be stored as something a browser would run.
 *
 * PDFs, pictures, and since 2027-01-01 Word (.docx) and Excel (.xlsx). Only
 * those two Office types: not the old .doc and .xls, and nothing that can
 * carry macros (.docm, .xlsm). The store has to take a type on both backends
 * before it is offered here: the bucket's list and the hosted-files
 * function's (`isAllowedHostedType`), widened together in platform 0431.
 */
export const ATTACHMENT_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

/** The two Office extensions, which get the extra checks below. */
const OFFICE_EXTENSIONS = ["docx", "xlsx"];

/**
 * The file picker's `accept`: every extension, and the two Office types by
 * name as well, because some pickers (phones mostly) go by type and grey out
 * a file they know only by its extension.
 */
export const ATTACHMENT_ACCEPT = [
  ...Object.keys(ATTACHMENT_TYPES).map((ext) => `.${ext}`),
  ...OFFICE_EXTENSIONS.map((ext) => ATTACHMENT_TYPES[ext]),
].join(",");

const extensionOf = (name: string) => /\.([a-z0-9]+)$/i.exec(name.trim())?.[1]?.toLowerCase() ?? "";

/** The type a file is stored as, or null when it is not one we take. */
export function attachmentType(fileName: string): string | null {
  return ATTACHMENT_TYPES[extensionOf(fileName)] ?? null;
}

/** Which icon a file gets in the list. */
export type AttachmentKind = "word" | "sheet" | "other";

export function attachmentKind(fileName: string | null | undefined): AttachmentKind {
  const ext = extensionOf(fileName ?? "");
  return ext === "docx" ? "word" : ext === "xlsx" ? "sheet" : "other";
}

/**
 * What a browser may call a .docx or .xlsx. Often nothing at all (Windows
 * with no Office installed, some phones), sometimes just "a zip" or "some
 * bytes", so those pass. Anything else it names, a macro-enabled or old
 * Office type above all, is a file with the wrong name on it.
 */
const OFFICE_LOOSE_TYPES = ["", "application/zip", "application/x-zip-compressed", "application/octet-stream"];

function officeTypeFits(ext: string, browserType: string | undefined): boolean {
  const reported = (browserType ?? "").split(";")[0].trim().toLowerCase();
  return OFFICE_LOOSE_TYPES.includes(reported) || reported === ATTACHMENT_TYPES[ext];
}

export type AttachmentProblem = "wrongType" | "tooLarge" | "empty";

/**
 * Why a picked file can't be attached, or null when it can. By extension for
 * everything; a Word or Excel file must also not be reported by the browser
 * as some other type (an empty type is fine).
 */
export function attachmentProblem(file: { name: string; size: number; type?: string }): AttachmentProblem | null {
  if (!attachmentType(file.name)) return "wrongType";
  const ext = extensionOf(file.name);
  if (OFFICE_EXTENSIONS.includes(ext) && !officeTypeFits(ext, file.type)) return "wrongType";
  if (file.size <= 0) return "empty";
  if (file.size > ATTACHMENT_MAX_BYTES) return "tooLarge";
  return null;
}

const bytesOf = (s: string) => Array.from(s, (c) => c.charCodeAt(0));
const VBA_PROJECT = bytesOf("vbaProject.bin");

function includesBytes(hay: Uint8Array, needle: number[]): boolean {
  outer: for (let i = hay.indexOf(needle[0]); i !== -1 && i + needle.length <= hay.length; i = hay.indexOf(needle[0], i + 1)) {
    for (let j = 1; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer;
    return true;
  }
  return false;
}

/** A file's bytes. `Blob.arrayBuffer` where there is one, a FileReader otherwise (older WebViews). */
function bufferOf(file: Blob): Promise<ArrayBuffer> {
  if (typeof file.arrayBuffer === "function") return file.arrayBuffer();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(file);
  });
}

/**
 * A look inside a Word or Excel file, which the name alone cannot give: a
 * .docx or .xlsx is a zip, so it starts "PK", and one with macros in it (a
 * .docm or .xlsm given a new name) carries a part called vbaProject.bin,
 * whose name a zip keeps in the clear. True when the file is what its name
 * says; always true for a PDF or a picture, which are not looked into.
 *
 * Read on the device; nothing is sent anywhere. The server does not look
 * inside a file at all, so this is the only check of its kind.
 */
export async function attachmentContentFits(file: Blob & { name: string }): Promise<boolean> {
  if (!OFFICE_EXTENSIONS.includes(extensionOf(file.name))) return true;
  try {
    const bytes = new Uint8Array(await bufferOf(file));
    if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b || bytes[2] !== 0x03 || bytes[3] !== 0x04) return false;
    return !includesBytes(bytes, VBA_PROJECT);
  } catch {
    return false;
  }
}

/** One path segment: letters, digits, dot, dash and underscore only. */
const segment = (s: string) => s.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^[-.]+|[-.]+$/g, "") || "x";

/** The object's own name: the file's, made safe for a path, extension kept. */
export function safeAttachmentName(fileName: string): string {
  const ext = extensionOf(fileName);
  const base = segment(fileName.trim().replace(/\.[a-z0-9]+$/i, "")).slice(0, 80);
  return ext ? `${base}.${ext}` : base;
}

/** The folder one document's attachments are kept in (with the trailing slash). */
export function attachmentFolder(orgId: string, userId: string, projectId: string, docId: string): string {
  return `${orgId}/${HOSTED_PRODUCT}/attachments/${segment(userId)}/${segment(projectId)}/${segment(docId)}/`;
}

/** The folder all of one project's attachments are kept in. */
export function projectAttachmentFolder(orgId: string, userId: string, projectId: string): string {
  return `${orgId}/${HOSTED_PRODUCT}/attachments/${segment(userId)}/${segment(projectId)}/`;
}

/** True for an attachment's row, false for an agreement backup's. */
export function isAttachmentPath(path: string | null | undefined): boolean {
  return typeof path === "string" && path.split("/").slice(1, 3).join("/") === `${HOSTED_PRODUCT}/attachments`;
}

/** What went wrong, as the kind of message to show. */
export type AttachmentError = "noCompany" | "full" | "signIn" | "failed";

export function attachmentError(code: string | undefined): AttachmentError {
  if (code === "no_org") return "noCompany";
  if (code === "not_authenticated") return "signIn";
  if (code === "no_credits" || code === "token_in_use" || code === "storage_full") return "full";
  return "failed";
}

export type AttachResult = { ok: true } | { ok: false; error: AttachmentError };

/** Keep one file online against a document. Checked first; nothing is taken out of the file. */
export async function attachFile(
  supabase: Supabase,
  where: { orgId: string; userId: string; projectId: string; docId: string },
  file: File,
): Promise<AttachResult> {
  const contentType = attachmentType(file.name);
  if (!contentType || attachmentProblem(file)) return { ok: false, error: "failed" };
  if (!(await attachmentContentFits(file))) return { ok: false, error: "failed" };
  // Named before the place is reserved: see hostedPaths.ts for why.
  const path = `${attachmentFolder(where.orgId, where.userId, where.projectId, where.docId)}${newObjectId()}-${safeAttachmentName(file.name)}`;
  try {
    const stored = await storeHostedFile(supabase, {
      product: HOSTED_PRODUCT,
      storagePath: path,
      fileName: file.name,
      // Re-wrapped so the stored type is ours, whatever the browser called it.
      body: new Blob([file], { type: contentType }),
      contentType,
    });
    if (!stored.ok || !stored.upload_id) return { ok: false, error: attachmentError(stored.error) };
    return { ok: true };
  } catch {
    return { ok: false, error: "failed" };
  }
}

/**
 * Save an attachment to the device. Always as a download, never opened in a
 * tab: a file somebody else wrote must not be shown inside this app's pages.
 */
export async function downloadAttachment(supabase: Supabase, upload: HostedUpload): Promise<boolean> {
  try {
    const { data, error } = await downloadHostedObject(supabase, { backend: upload.storage_backend, path: upload.storage_path });
    if (!data || error) return false;
    const name = upload.file_name || "attachment";
    // Served as plain bytes unless it is one of ours, so nothing can be run from it.
    const blob = new Blob([data], { type: attachmentType(name) ?? "application/octet-stream" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return true;
  } catch {
    return false;
  }
}

/** Remove an attachment: the file, then its row, which gives the room back. */
export async function removeAttachment(supabase: Supabase, upload: HostedUpload): Promise<boolean> {
  try {
    const res = await deleteHostedUpload(supabase, upload);
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Remove every file attached to a project, when the project is deleted. Quiet:
 * a guest has none, and a failure here must not stop the project going.
 */
export async function removeProjectAttachments(supabase: Supabase, projectId: string): Promise<void> {
  try {
    const { data: auth } = await supabase.auth.getSession();
    const user = auth.session?.user;
    if (!user || user.is_anonymous) return;
    const { data } = await supabase
      .from("hosted_uploads")
      .select("id, org_id, user_id, product, storage_path, file_name, size_bytes, created_at, storage_backend")
      .eq("product", HOSTED_PRODUCT)
      .eq("user_id", user.id);
    for (const row of (data ?? []) as HostedUpload[]) {
      if (row.storage_path.startsWith(projectAttachmentFolder(row.org_id, user.id, projectId))) {
        await removeAttachment(supabase, row);
      }
    }
  } catch {
    // Nothing to tidy, or no way to ask: the project is deleted all the same.
  }
}
