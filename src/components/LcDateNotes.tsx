import { useState } from "react";
import { CalendarClock, X } from "lucide-react";
import { lcNotes, localToday, type LcDates, type LcNote } from "@/lib/lcDates";
import { useDrafterI18n } from "@/lib/i18n/drafter/useDrafterI18n";

const DISMISSED_KEY = "exports.lcNotes.dismissed.v1";
const SOURCE = "https://academy.iccwbo.org/trade-finance/article/isbp-insights-avoiding-common-lc-discrepancies/";

function readDismissed(): string[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(DISMISSED_KEY) ?? "[]");
    return Array.isArray(list) ? (list as string[]) : [];
  } catch {
    return [];
  }
}

/** What makes a note the same note: its dates, not the number of days left, so it stays put away until a date changes. */
export function noteId(projectId: string, note: LcNote): string {
  const { left: _left, ...dates } = note as LcNote & { left?: number };
  return `${projectId}|${Object.values(dates).join("|")}`;
}

const LcDateNotes = ({ projectId, example, ...dates }: Omit<LcDates, "today"> & { projectId: string; example?: boolean }) => {
  const { t, tf, date } = useDrafterI18n();
  const [dismissed, setDismissed] = useState(readDismissed);

  // The example project's dates are fixed in the past: judged from its own
  // shipping date, so it doesn't open covered in "has passed".
  const today = example ? dates.shipped || localToday() : localToday();
  const notes = lcNotes({ ...dates, today }).filter((n) => !dismissed.includes(noteId(projectId, n)));
  if (!notes.length) return null;

  const dismiss = (note: LcNote) => {
    const next = [...readDismissed(), noteId(projectId, note)].slice(-200);
    try { localStorage.setItem(DISMISSED_KEY, JSON.stringify(next)); } catch { /* storage blocked: put away for this visit */ }
    setDismissed(next);
  };

  const text = (note: LcNote) => {
    switch (note.rule) {
      case "expiryBeforeIssue": return t("lc.note.expiryBeforeIssue");
      case "latestAfterExpiry": return tf("lc.note.latestAfterExpiry", { latest: date(note.latest), expiry: date(note.expiry) });
      case "shippedAfterLatest": return tf("lc.note.shippedAfterLatest", { ship: date(note.ship), latest: date(note.latest) });
      case "shippedAfterExpiry": return tf("lc.note.shippedAfterExpiry", { ship: date(note.ship), expiry: date(note.expiry) });
      case "presentBy": return tf("lc.note.presentBy", { date: date(note.date), ship: date(note.ship), days: note.days, count: note.left });
      case "presentPassed": return tf("lc.note.presentPassed", { date: date(note.date) });
      case "tightWindow": return tf("lc.note.tightWindow", { latest: date(note.latest), days: note.days, count: note.left });
      case "expired": return tf("lc.note.expired", { expiry: date(note.expiry) });
      case "expiresSoon": return tf("lc.note.expiresSoon", { expiry: date(note.expiry), count: note.left });
    }
  };

  return (
    <div className="max-w-lg rounded-md border border-primary/30 bg-primary/5 px-3 py-2">
      <ul aria-live="polite">
        {notes.map((note) => (
          <li key={note.rule} className="flex items-start gap-2 text-sm text-foreground">
            <CalendarClock aria-hidden className="mt-2 h-4 w-4 shrink-0 text-primary" />
            <span className="min-w-0 flex-1 py-1.5">{text(note)}</span>
            <button type="button" onClick={() => dismiss(note)} aria-label={t("lc.note.dismiss")} title={t("lc.note.dismiss")} className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground">
              <X aria-hidden className="h-3.5 w-3.5" />
            </button>
          </li>
        ))}
      </ul>
      <p className="pt-1 text-xs text-muted-foreground">
        {t("lc.note.footer")}{" "}
        <a href={SOURCE} target="_blank" rel="noreferrer" className="underline underline-offset-2">{t("lc.note.source")}</a>
      </p>
    </div>
  );
};

export default LcDateNotes;
