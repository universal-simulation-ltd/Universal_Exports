import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Chip, SignInDialog, useUniversal, useUser, useOrg, useCredits, useFileDrop, useHostedUploads, useAppFreeToken, withReturnUrl, type HostedUpload, buttonClass } from "@unisim/sdk";
import { isAttachmentPath } from "../lib/attachments";
import { storeExportPdf, deleteHostedExport, openHostedExport, HostedObjectMissingError } from "../lib/hostedStore";
import { BackupError, downloadBackup, readBackupFile } from "../lib/projectBackup";
import { fillNodes } from "../lib/i18n/format";
import { useDrafterI18n } from "../lib/i18n/drafter/useDrafterI18n";
import { type ProjectData } from "../lib/projectStore";
import { useFreeAllowance, nearFreeLimit } from "../lib/useFreeAllowance";

// Only its origin is used, by the in-app sign-in's "manage your account" link.
// Sign-in itself happens in <SignInDialog /> on top of this one: linking to the
// hub's /login navigated away from the agreement being worked on, and the hub
// then sent a newcomer on to the Assess portal, not back here.
const SIGNIN_URL = "https://app.unisim.co.uk/login";
// Nothing is for sale for the everyday apps (2026-10-03): at the free limit the
// note says how to make room, and one quiet link asks people who need more to
// tell us — that is the signal for when a paid tier is worth building.
const NEED_MORE_URL = "https://www.unisim.co.uk/support";
// Where a signed-in Universal ID with no company sets one up. Opened in a new
// tab so the agreement being worked on here is not navigated away from.
const SET_UP_COMPANY_URL = "https://app.unisim.co.uk/branding";

// "Back up this agreement" — the export PDF is generated on-device; the paid
// "Hosted by UNI·SIM" cloud option (one token per upload, refunded on delete) is
// gated behind a Universal ID. Backend: 0041 + the SDK hosted helpers. The blob +
// filename are passed in (Exports holds the PDF in local component state).
//
// Copy rule (2026-09-30): the allowance is never put in front of anyone before
// they reach it. Signed out, the card only invites them to create a Universal
// ID for FREE; signed in, there is no token talk at all (a purchased-token
// count is the one exception). The limit is explained only once it is hit.
// Near it (80%+ of the shared free "files" pool, migration 0199) one neutral
// line gives the MB used — numbers read from free_allowance_status, never
// hardcoded, and never shown below 80% or signed out.
export default function HostedStoreDialog({
  open,
  onClose,
  blob,
  fileName,
  project,
  onImportProject,
}: {
  open: boolean;
  onClose: () => void;
  blob: Blob | null;
  fileName: string;
  project: ProjectData;
  onImportProject: (project: ProjectData) => void;
}) {
  const { supabase, session, activeOrgId } = useUniversal();
  const { t, tf, tp, shortDate } = useDrafterI18n();
  // Online copies are kept with a company, so a signed-in ID that belongs to
  // none has nowhere to store one. Only a SUCCESSFUL empty read counts as "no
  // company" — a failed read is unknown, and never a reason to offer one.
  const { orgs, loading: orgsLoading, error: orgsError } = useOrg();
  const noCompany = !orgsLoading && !orgsError && orgs.length === 0;
  const { user } = useUser();
  const { credits, refresh: refreshCredits } = useCredits();
  // Every org gets one free returnable Exports token (migration 0045) — the RPC
  // spends it before the purchased wallet, so the button gates on either.
  const { status: freeToken, refresh: refreshFreeToken } = useAppFreeToken("exports");
  // Files attached to documents live in the same store (lib/attachments.ts);
  // they are listed with their document, not here among the agreements.
  const { uploads: allUploads, loading: listLoading, refresh: refreshList } = useHostedUploads("exports");
  const uploads = allUploads.filter((u) => !isAttachmentPath(u.storage_path));
  // The shared free "files" pool's numbers — only for the near-the-limit line.
  const { status: allowance, refresh: refreshAllowance } = useFreeAllowance("exports", open);

  const [busy, setBusy] = useState(false);
  const [signInOpen, setSignInOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [justStored, setJustStored] = useState(false);
  // The one listed backup that turned out to have no file behind it, if any.
  const [missingId, setMissingId] = useState<string | null>(null);
  const [importErr, setImportErr] = useState<string | null>(null);
  // Declared above the `if (!open)` bail-out — hooks must run on every render.
  const importPicker = useFileDrop({
    onFiles: (files) => { void onImportFile(files[0]); },
    accept: ".json,application/json",
    multiple: false,
    clickToBrowse: false,
  });

  if (!open) return null;

  const signedIn = !!session?.user && session.user.is_anonymous !== true;
  const tokens = credits ?? 0;
  const canStore = freeToken === "available" || tokens > 0;
  // Talk about the limit only once it is close: 80%+ used and still room. At
  // the limit the existing at-limit message takes over instead.
  const near = signedIn && !noCompany && freeToken === "available" ? nearFreeLimit(allowance) : null;
  // What we say once the free allowance is used up and nothing was bought.
  // 'held' can be freed by deleting a backup; 'spent' cannot.
  const limitMessage = (status: typeof freeToken) =>
    status === "spent" ? t("hosted.limitSpent") : t("hosted.limitHeld");
  const hasProject = Object.keys(project.forms ?? {}).length > 0;

  function close() {
    onClose();
    setError(null);
    setMissingId(null);
    setJustStored(false);
    setImportErr(null);
  }

  function onDownloadBackup() {
    if (!hasProject) return;
    downloadBackup(project);
  }

  async function onImportFile(file: File | undefined) {
    if (!file) return;
    setImportErr(null);
    try {
      const restored = await readBackupFile(file);
      close(); // loading the project replaces this agreement view
      onImportProject(restored);
    } catch (err) {
      setImportErr(err instanceof BackupError ? t(err.key) : (err as Error).message);
    }
  }

  async function onStore() {
    if (!blob || !activeOrgId || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await storeExportPdf(supabase, activeOrgId, blob, fileName);
      if (!res.ok) {
        setError(
          res.error === "no_credits" || res.error === "token_in_use"
            ? limitMessage(freeToken === "spent" ? "spent" : "held")
            : res.error ?? t("hosted.storeFailed"),
        );
      } else {
        setJustStored(true);
        refreshCredits();
        refreshFreeToken();
        refreshAllowance();
        refreshList();
        window.setTimeout(() => setJustStored(false), 2200);
      }
    } finally {
      setBusy(false);
    }
  }

  async function onOpen(upload: HostedUpload) {
    if (busy) return;
    setBusy(true);
    setError(null);
    setMissingId(null);
    try {
      await openHostedExport(supabase, upload);
    } catch (e) {
      // A genuinely absent file is not an error to shrug at the user — it is a
      // dead entry, and the only useful thing to say is which one and what to
      // do about it. Anything else (offline, session expired) still surfaces as
      // an ordinary message, because deleting the backup would be the wrong
      // advice.
      if (e instanceof HostedObjectMissingError) setMissingId(upload.id);
      else setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function onDelete(upload: HostedUpload) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await deleteHostedExport(supabase, upload);
      if (!res.ok) setError(res.error ?? t("hosted.deleteFailed"));
      else {
        setMissingId((id) => (id === upload.id ? null : id));
        refreshCredits();
        refreshFreeToken();
        refreshAllowance();
        refreshList();
      }
    } finally {
      setBusy(false);
    }
  }

  // ⚠️ The backdrop is z-[1100], not z-[80]. UniversalAppsNavBar sets an inline
  // `zIndex: 1000`, so every value below it — including the old one — put the
  // nav bar on top of the backdrop and, on a short screen, over this dialog's
  // own Close button.
  return createPortal(
    <div
      className="fixed inset-0 z-1100 flex items-center justify-center bg-slate-900/50 dark:bg-black/70 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))]"
      onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}
    >
      {/* One box that scrolls would take the title and the Close button with
          it — this dialog is far taller than a 390x844 screen. It is a flex
          column capped at the viewport instead, with the title row pinned
          OUTSIDE the scrolling body. */}
      <div className="flex max-h-[min(100%,100dvh)] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-card text-card-foreground shadow-xl">
        <div className="flex shrink-0 items-center justify-between border-b border-border px-5 py-4">
          <h2 className="text-base font-bold text-foreground">{t("hosted.title")}</h2>
          <button onClick={close} aria-label={t("common.close")} className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground">
            <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M5 5l10 10M15 5L5 15" strokeLinecap="round" /></svg>
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          {/* Tier 1 — Download the finished PDF (free, on-device). */}
          <div className="rounded-xl border border-border bg-muted/60 p-4">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-foreground">{t("hosted.download")}</span>
              <Chip size="sm">{t("hosted.free")}</Chip>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("hosted.downloadDesc")}
            </p>
          </div>

          {/* Tier 2 — Save to desktop: a re-importable backup of the whole project. */}
          <div className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-foreground">{t("hosted.desktop")}</span>
              <Chip size="sm">{t("hosted.reimport")}</Chip>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("hosted.desktopDesc")}
            </p>

            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onDownloadBackup}
                disabled={!hasProject}
                className={buttonClass()}
              >
                <span className="u-btn__key" aria-hidden="true">
                  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M10 3v10m0 0l-3.5-3.5M10 13l3.5-3.5M4 16h12" />
                  </svg>
                </span>
                {t("hosted.downloadBackup")}
              </button>
              <button
                type="button"
                onClick={importPicker.open}
                className={buttonClass()}
              >
                <span className="u-btn__key" aria-hidden="true">
                  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M10 17V7m0 0L6.5 10.5M10 7l3.5 3.5M4 4h12" />
                  </svg>
                </span>
                {t("hosted.importBackup")}
              </button>
              <input {...importPicker.inputProps} className="hidden" />
            </div>
            {!hasProject && <p className="mt-2 text-xs text-muted-foreground">{t("hosted.fillFirst")}</p>}
            {importErr && <p className="mt-2 text-sm text-rose-600 dark:text-destructive">{importErr}</p>}
          </div>

          {/* Tier 3 — Universal subscription: paid "Hosted by UNI·SIM" cloud (the PDF). */}
          <div className="rounded-xl border border-orange-200 dark:border-primary/40 bg-card p-4">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-foreground">{t("hosted.hostedTitle")}</span>
              <Chip size="sm">{t("hosted.freeWithId")}</Chip>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("hosted.hostedDesc")}
            </p>

            {!signedIn ? (
              <div className="mt-3 rounded-lg bg-muted/60 p-3">
                <p className="text-sm text-foreground">{fillNodes(t("hosted.createId"), { id: <strong>Universal ID</strong> })}</p>
                <button type="button" onClick={() => setSignInOpen(true)} className={`${buttonClass("primary")} mt-2`}>
                  {t("hosted.signIn")}
                </button>
                <SignInDialog open={signInOpen} onClose={() => setSignInOpen(false)} hubLoginHref={SIGNIN_URL} initialMode="signup" />
              </div>
            ) : (
              <div className="mt-3">
                <div className="flex items-center justify-between rounded-lg bg-orange-50/60 dark:bg-accent px-3 py-2 text-sm">
                  <span className="text-muted-foreground">{user?.email}</span>
                  {tokens > 0 && (
                    <span className="font-semibold text-orange-700 dark:text-primary">
                      {tp("hosted.tokens", tokens)}
                    </span>
                  )}
                </div>

                {noCompany ? (
                  <div className="mt-3" data-testid="hosted-no-company">
                    <p className="text-sm text-muted-foreground">
                      {t("hosted.noCompany")}
                    </p>
                    <a href={withReturnUrl(SET_UP_COMPANY_URL)} target="_blank" rel="noreferrer" className={`${buttonClass("primary")} mt-2`}>
                      {t("hosted.setUpCompany")}
                    </a>
                  </div>
                ) : blob ? (
                  canStore ? (
                    <button
                      onClick={onStore}
                      disabled={busy}
                      className={`${buttonClass("primary")} mt-3 w-full`}
                    >
                      {busy ? t("hosted.backingUp") : justStored ? `✓ ${t("hosted.backedUp")}` : t("hosted.backUpOnline")}
                    </button>
                  ) : freeToken === null ? null : (
                    <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/40 p-3">
                      <p className="text-sm text-amber-800 dark:text-amber-200">
                        {limitMessage(freeToken)}
                      </p>
                      <a href={NEED_MORE_URL} target="_blank" rel="noreferrer" className="mt-1.5 inline-block text-xs text-amber-800 underline underline-offset-2 hover:text-amber-950 dark:text-amber-200 dark:hover:text-amber-100">
                        {t("hosted.needMore")}
                      </a>
                    </div>
                  )
                ) : (
                  <p className="mt-3 text-xs text-muted-foreground">{t("hosted.generateFirst")}</p>
                )}

                {near && (
                  <p className="mt-2 text-xs text-muted-foreground" data-testid="free-storage-near-limit">
                    {tf("hosted.near", { used: near.usedMb, limit: near.limitMb })}
                  </p>
                )}

                {error && <p className="mt-2 text-sm text-rose-600 dark:text-destructive">{error}</p>}

                {/* The user's hosted agreements */}
                <div className="mt-4">
                  <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">{t("hosted.yourBackups")}</p>
                  {listLoading ? (
                    <p className="text-xs text-muted-foreground">{t("hosted.loading")}</p>
                  ) : uploads.length === 0 ? (
                    <p className="text-xs text-muted-foreground">{t("hosted.noneYet")}</p>
                  ) : (
                    <ul className="space-y-2">
                      {uploads.map((u) => (
                        <li key={u.id} className="rounded-lg border border-border bg-muted/60 p-2">
                          <div className="flex items-center gap-2">
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-xs font-medium text-foreground">{u.file_name || "export-agreement.pdf"}</span>
                              <span className="block text-[10px] text-muted-foreground">{shortDate(u.created_at)}</span>
                            </span>
                            <button onClick={() => onOpen(u)} disabled={busy} className={`${buttonClass(undefined, "sm")} shrink-0`}>{t("hosted.open")}</button>
                            <button onClick={() => onDelete(u)} disabled={busy} className="shrink-0 rounded-md px-2 py-1.5 text-xs font-medium text-muted-foreground hover:text-rose-600 dark:hover:text-destructive disabled:opacity-50" title={t("hosted.deleteTitle")}>{t("common.delete")}</button>
                          </div>

                          {/* A backup with nothing behind it. Say which file,
                              say plainly that the upload never finished, and
                              make clearing it up one click (the token comes
                              back with it, though the copy no longer says so —
                              no token talk below the limit). This replaces storage's bare "Object not
                              found", which read like the app had mislaid the
                              user's agreement. */}
                          {missingId === u.id && (
                            <div
                              role="alert"
                              data-testid="hosted-missing"
                              className="mt-2 rounded-md border border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/40 p-2"
                            >
                              <p className="text-[11px] leading-snug text-amber-900 dark:text-amber-100">
                                {fillNodes(t("hosted.missing"), {
                                  file: <strong className="font-semibold">{u.file_name || "export-agreement.pdf"}</strong>,
                                })}
                              </p>
                              <button
                                type="button"
                                onClick={() => onDelete(u)}
                                disabled={busy}
                                className={`${buttonClass("danger", "sm")} mt-2`}
                              >
                                {t("hosted.removeEntry")}
                              </button>
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
