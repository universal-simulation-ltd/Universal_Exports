import { useI18n } from "@/lib/i18n";
import { fill, formatDateTime } from "@/lib/i18n/format";

/** Offers typing that was never saved, after a crash or a closed tab. Discard is the way to say no. */
const UnfinishedWorkBanner = ({ name, savedAt, onRestore, onDiscard }: {
  name: string;
  savedAt: Date;
  onRestore: () => void;
  onDiscard: () => void;
}) => {
  const { t, lang } = useI18n();
  const button = "min-h-9 px-2 font-medium underline-offset-2 hover:underline";
  return (
    <div role="status" className="mb-2 flex shrink-0 flex-wrap items-center justify-center gap-x-2 border-b border-border bg-secondary/60 px-4 py-1 text-center text-xs text-muted-foreground md:rounded-lg md:border">
      <span className="min-w-0 break-words">{fill(t("draft.found"), { name, when: formatDateTime(lang, savedAt) })}</span>
      <span>
        <button type="button" onClick={onRestore} className={`${button} text-orange-700 dark:text-primary`}>{t("draft.restore")}</button>
        <button type="button" onClick={onDiscard} className={button}>{t("unsaved.discard")}</button>
      </span>
    </div>
  );
};

export default UnfinishedWorkBanner;
