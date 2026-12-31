import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useRevealOnOpen } from "@unisim/sdk";
import { AlertCircle, Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useDrafterI18n } from "@/lib/i18n/drafter/useDrafterI18n";
import { searchCommodities, TariffLookupError, type CommodityChoice } from "@/lib/tariff";

/**
 * Finds a commodity code by describing the goods, or by the first digits of a
 * code, and lists only codes that can go on a declaration.
 */
const CommodityFinder = ({ initial = "", onPick }: {
  /** Searched for straight away. */
  initial?: string;
  onPick: (choice: CommodityChoice) => void;
}) => {
  const { t, tf } = useDrafterI18n();
  const id = useId();
  const [query, setQuery] = useState(initial);
  const [choices, setChoices] = useState<CommodityChoice[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const latest = useRef(0);
  const revealRef = useRevealOnOpen();

  const search = useCallback(async (q: string) => {
    if (!q.trim()) return;
    const mine = ++latest.current;
    setBusy(true);
    setError("");
    try {
      const found = await searchCommodities(q);
      if (mine === latest.current) setChoices(found);
    } catch (err) {
      if (mine !== latest.current) return;
      setChoices(null);
      setError(err instanceof TariffLookupError ? tf(err.key, err.vars) : t("customs.lookupFailed"));
    } finally {
      if (mine === latest.current) setBusy(false);
    }
  }, [t, tf]);

  useEffect(() => {
    void search(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, for what it opened with
  }, []);

  return (
    <div ref={revealRef} className="space-y-2">
      <label className="text-sm font-medium text-foreground block" htmlFor={id}>{t("code.label")}</label>
      <div className="flex gap-2 max-w-md">
        <Input
          id={id}
          placeholder={t("code.placeholder")}
          className="bg-secondary/50"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void search(query); } }}
        />
        <Button type="button" aria-label={t("customs.lookupButton")} title={t("customs.lookupButton")} onClick={() => void search(query)} disabled={!query.trim() || busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
        </Button>
      </div>
      <div aria-live="polite">
        {error && (
          <p className="text-sm text-destructive flex items-center gap-2"><AlertCircle className="h-4 w-4 shrink-0" /> {error}</p>
        )}
        {choices?.length === 0 && <p className="text-sm text-muted-foreground">{t("code.none")}</p>}
      </div>
      {!!choices?.length && (
        <ul className="max-h-72 overflow-y-auto rounded-md border border-border divide-y divide-border bg-card">
          {choices.map((c) => (
            <li key={c.code}>
              <button type="button" onClick={() => onPick(c)} className="w-full px-3 py-2.5 text-left hover:bg-secondary/50 transition-colors">
                <span className="flex flex-wrap items-baseline gap-x-3">
                  <span className="font-mono text-xs text-orange-700 dark:text-primary">{c.code}</span>
                  <span className="text-sm font-medium text-foreground">{c.description}</span>
                </span>
                {c.path.length > 0 && <span className="block text-xs text-muted-foreground">{c.path.join(" › ")}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default CommodityFinder;
