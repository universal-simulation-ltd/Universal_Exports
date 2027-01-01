import { useMemo, useState } from "react";
import { Download, FileSpreadsheet, FileText, Loader2, Paperclip, X } from "lucide-react";
import { SignInDialog, useFileDrop, useHostedUploads, useUniversal, withReturnUrl, type HostedUpload } from "@unisim/sdk";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useDrafterI18n } from "@/lib/i18n/drafter/useDrafterI18n";
import type { MessageKey } from "@/lib/i18n";
import {
  ATTACHMENT_ACCEPT,
  attachFile,
  attachmentContentFits,
  attachmentFolder,
  attachmentKind,
  attachmentProblem,
  downloadAttachment,
  removeAttachment,
  type AttachmentError,
} from "@/lib/attachments";

// Only its origin is used, by the sign-in's "manage your account" link.
const SIGNIN_URL = "https://app.unisim.co.uk/login";
// Where a signed-in Universal ID with no company sets one up (new tab, so the
// document being worked on is not navigated away from).
const SET_UP_COMPANY_URL = "https://app.unisim.co.uk/branding";

const ERROR_KEYS: Record<AttachmentError, MessageKey> = {
  noCompany: "att.noCompany",
  full: "att.full",
  signIn: "att.needsId",
  failed: "att.failed",
};

interface DocAttachmentsProps {
  projectId: string;
  /** The section the files belong to. */
  docId: string;
  /** What the button says. */
  label: string;
  /** Told the attached file names after each change, first one first. */
  onChange?: (names: string[]) => void;
  /** Sits beside the button, on the same row (Generate Document). */
  children?: React.ReactNode;
  className?: string;
}

/**
 * Attach files to a document: the supplier's invoice, a scan, the bank's
 * letter of credit. Signed-in only (lib/attachments.ts): a guest who presses
 * the button is asked to sign in with a free Universal ID, in place, and no
 * file is picked until they have.
 */
export default function DocAttachments({ projectId, docId, label, onChange, children, className }: DocAttachmentsProps) {
  const { t, tf, lang } = useDrafterI18n();
  const { supabase, session, activeOrgId } = useUniversal();
  const { uploads, refresh } = useHostedUploads("exports");
  const [signInOpen, setSignInOpen] = useState(false);
  const [asked, setAsked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [working, setWorking] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [problem, setProblem] = useState<AttachmentError | null>(null);

  const user = session?.user && session.user.is_anonymous !== true ? session.user : null;
  const folder = user && activeOrgId ? attachmentFolder(activeOrgId, user.id, projectId, docId) : null;
  const files = useMemo(
    () => (folder ? uploads.filter((u) => u.storage_path.startsWith(folder)) : []),
    [uploads, folder],
  );

  const megabytes = (bytes: number) =>
    new Intl.NumberFormat(lang, { maximumFractionDigits: 1 }).format(Math.max(0.1, bytes / (1024 * 1024)));

  const onFile = async (file: File | undefined) => {
    if (!file || !user || busy) return;
    const bad = attachmentProblem(file);
    if (bad) {
      toast.error(t(bad === "tooLarge" ? "att.tooLarge" : bad === "empty" ? "att.empty" : "att.wrongType"));
      return;
    }
    if (!activeOrgId) {
      setProblem("noCompany");
      return;
    }
    setBusy(true);
    // A Word or Excel file is looked into first: it must be what its name says.
    if (!(await attachmentContentFits(file))) {
      setBusy(false);
      toast.error(t("att.wrongType"));
      return;
    }
    setProblem(null);
    const res = await attachFile(supabase, { orgId: activeOrgId, userId: user.id, projectId, docId }, file);
    setBusy(false);
    if (res.ok === false) {
      setProblem(res.error);
      return;
    }
    toast.success(tf("coo.attached", { name: file.name }));
    onChange?.([...files.map((f) => f.file_name || ""), file.name].filter(Boolean));
    refresh();
  };

  const picker = useFileDrop({
    onFiles: (picked) => { void onFile(picked[0]); },
    accept: ATTACHMENT_ACCEPT,
    multiple: false,
    clickToBrowse: false,
  });

  const onAttach = () => {
    if (!user) {
      // Ask first: nothing is picked, and nothing leaves the device, as a guest.
      setAsked(true);
      setSignInOpen(true);
      return;
    }
    picker.open();
  };

  const onDownload = async (file: HostedUpload) => {
    setWorking(file.id);
    const ok = await downloadAttachment(supabase, file);
    setWorking(null);
    if (!ok) toast.error(t("att.downloadFailed"));
  };

  const onRemove = async (file: HostedUpload) => {
    setWorking(file.id);
    const ok = await removeAttachment(supabase, file);
    setWorking(null);
    setConfirming(null);
    if (!ok) {
      toast.error(t("att.removeFailed"));
      return;
    }
    onChange?.(files.filter((f) => f.id !== file.id).map((f) => f.file_name || "").filter(Boolean));
    refresh();
  };

  return (
    <div className={cn("space-y-3", className)} data-testid="doc-attachments">
      <input {...picker.inputProps} className="hidden" />
      <div className="flex gap-3">
        <Button variant="outline" className="flex-1 justify-center" onClick={onAttach} disabled={busy}>
          {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Paperclip className="mr-2 h-4 w-4" />}
          {busy ? t("att.attaching") : label}
        </Button>
        {children}
      </div>

      {!user && asked && (
        <div className="rounded-lg bg-muted/60 p-3" role="status" data-testid="attach-needs-id">
          <p className="text-sm text-foreground">{t("att.needsId")}</p>
          <button type="button" onClick={() => setSignInOpen(true)} className="mt-1.5 text-sm font-medium text-orange-700 underline-offset-2 hover:underline dark:text-primary">
            {t("hosted.signIn")}
          </button>
        </div>
      )}
      <SignInDialog open={signInOpen && !user} onClose={() => setSignInOpen(false)} hubLoginHref={SIGNIN_URL} initialMode="signup" />

      {user && <p className="text-xs text-muted-foreground">{t("att.hint")}</p>}

      {user && problem && (
        <div role="alert" className="rounded-md border border-amber-200 bg-amber-50 p-3 dark:border-amber-900 dark:bg-amber-950/40" data-testid="attach-problem">
          <p className="text-sm text-amber-900 dark:text-amber-100">{t(ERROR_KEYS[problem])}</p>
          {problem === "noCompany" && (
            <a href={withReturnUrl(SET_UP_COMPANY_URL)} target="_blank" rel="noreferrer" className="mt-1.5 inline-block text-sm font-medium text-amber-900 underline underline-offset-2 dark:text-amber-100">
              {t("hosted.setUpCompany")}
            </a>
          )}
        </div>
      )}

      {files.length > 0 && (
        <ul className="space-y-2" aria-label={t("att.files")}>
          {files.map((file) => {
            const name = file.file_name || t("att.files");
            const kind = attachmentKind(file.file_name);
            const Icon = kind === "word" ? FileText : kind === "sheet" ? FileSpreadsheet : Paperclip;
            return (
              <li key={file.id} className="flex items-center gap-2 rounded-md border border-border bg-secondary/30 px-3 py-1.5 text-sm">
                <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-foreground">{name}</span>
                  <span className="block text-xs text-muted-foreground">{tf("att.size", { size: megabytes(file.size_bytes) })}</span>
                </span>
                {confirming === file.id ? (
                  <>
                    <span className="text-xs text-muted-foreground">{t("att.removeAsk")}</span>
                    <Button variant="outline" size="sm" disabled={working === file.id} onClick={() => void onRemove(file)}>{t("att.removeYes")}</Button>
                    <Button variant="ghost" size="sm" disabled={working === file.id} onClick={() => setConfirming(null)}>{t("setup.cancel")}</Button>
                  </>
                ) : (
                  <>
                    <button type="button" disabled={working === file.id} onClick={() => void onDownload(file)} aria-label={tf("att.download", { name })} title={tf("att.download", { name })} className="shrink-0 text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50">
                      {working === file.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                    </button>
                    <button type="button" disabled={working === file.id} onClick={() => setConfirming(file.id)} aria-label={tf("att.remove", { name })} title={tf("att.remove", { name })} className="shrink-0 text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50">
                      <X className="h-4 w-4" />
                    </button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
