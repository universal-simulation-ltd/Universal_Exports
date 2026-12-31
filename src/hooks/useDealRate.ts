import { useEffect, useState } from "react";
import { hmrcRate } from "@/lib/tariff";

export interface DealRate {
  /** How much of the currency £1 buys, as typed or from HMRC. "" while unknown. */
  text: string;
  /** The month HMRC's rate is for ("2026-12"); null once somebody typed their own. */
  month: string | null;
}

/**
 * The exchange rate for a deal's currency: the one kept with the project
 * (`fxRate`, only while it is for this currency), else HMRC's for this month.
 */
export function useDealRate(currency: string, values: Record<string, string>): DealRate {
  const [found, setFound] = useState<{ currency: string; month: string; rate: number } | null>(null);
  const kept = values.fxCurrency === currency && values.fxRate !== undefined;
  const wanted = currency !== "GBP" && !kept;

  useEffect(() => {
    if (!wanted) return;
    let gone = false;
    const month = new Date().toISOString().slice(0, 7);
    hmrcRate(currency, month)
      .then((rate) => { if (!gone && rate) setFound({ currency, month, rate }); })
      .catch(() => { /* offline: the rate can be typed */ });
    return () => { gone = true; };
  }, [currency, wanted]);

  if (currency === "GBP") return { text: "1", month: null };
  if (kept) return { text: values.fxRate, month: values.fxMonth || null };
  return found?.currency === currency ? { text: String(found.rate), month: found.month } : { text: "", month: null };
}
