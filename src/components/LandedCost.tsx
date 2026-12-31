import { useId, useMemo } from "react";
import { AlertTriangle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useDealRate, type DealRate } from "@/hooks/useDealRate";
import type { MessageKey } from "@/lib/i18n";
import { useDrafterI18n } from "@/lib/i18n/drafter/useDrafterI18n";
import { importCosts, priceCovers, readLines, type Rates } from "@/lib/importCosts";
import type { CatalogueProduct } from "@/lib/productCatalogueStore";
import { readNumber } from "@/lib/productPaste";
import { tenDigits, type AppliedRule } from "@/lib/tariff";

const COSTS = [
  { key: "importFreight", label: "landed.freight" },
  { key: "importInsurance", label: "landed.insurance" },
  { key: "importExtraDuty", label: "landed.extraDuty" },
  { key: "importUkCosts", label: "landed.ukCosts" },
] as const satisfies readonly { key: string; label: MessageKey }[];

const COVERS: Record<NonNullable<ReturnType<typeof priceCovers>>, MessageKey> = {
  nothing: "landed.coversNothing",
  freight: "landed.coversFreight",
  freightAndInsurance: "landed.coversAll",
  duty: "landed.coversDuty",
};

/** What an import will cost in pounds once it has arrived (lib/importCosts.ts). */
const LandedCost = ({ products, catalogue, rates, currency, incoterm, fx, values, onChange }: {
  /** The project's product section. */
  products: Record<string, string>;
  catalogue: CatalogueProduct[];
  rates: Record<string, Rates | undefined>;
  currency: string;
  incoterm: string;
  fx: DealRate;
  /** The customs section, where the costs typed here are kept. */
  values: Record<string, string>;
  /** Without it the costs are shown, not asked for. */
  onChange?: (field: string, value: string) => void;
}) => {
  const { t, tf, lang, money } = useDrafterI18n();
  const id = useId();
  const amount = (s?: string) => Math.max(0, readNumber(s ?? "") || 0);

  const covers = priceCovers(incoterm);
  const dutyInPrice = covers === "duty";
  const costs = useMemo(() => importCosts({
    lines: readLines(products.productLines),
    catalogue,
    rates,
    orderDiscount: amount(products.globalDiscount),
    supplierShipping: amount(products.globalShipping),
    rate: amount(fx.text),
    freight: amount(values.importFreight),
    insurance: amount(values.importInsurance),
    extraDuty: amount(values.importExtraDuty),
    ukCosts: amount(values.importUkCosts),
    dutyInPrice,
  }), [products, catalogue, rates, fx.text, values, dutyInPrice]);

  const month = fx.month && new Intl.DateTimeFormat(lang, { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${fx.month}-01T12:00:00Z`));
  const pounds = (n: number) => `£${money(n)}`;
  const percent = (n: number | null) => (n === null ? "-" : `${new Intl.NumberFormat(lang, { maximumFractionDigits: 2 }).format(n)}%`);

  return (
    <section className="space-y-4 border-t border-border pt-5" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`} className="text-sm font-semibold text-foreground">{t("landed.title")}</h3>
      {covers && <p className="text-sm text-muted-foreground">{tf(COVERS[covers], { incoterm })}</p>}

      {onChange && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-lg">
          {currency !== "GBP" && (
            <div className="sm:col-span-2">
              <label htmlFor={`${id}-rate`} className="text-sm font-medium text-foreground mb-1.5 block">{tf("landed.rate", { currency })}</label>
              <Input
                id={`${id}-rate`}
                inputMode="decimal"
                className="bg-secondary/50"
                value={fx.text}
                onChange={(e) => { onChange("fxCurrency", currency); onChange("fxMonth", ""); onChange("fxRate", e.target.value); }}
              />
              {month && <p className="text-xs text-muted-foreground mt-1">{tf("landed.rateHmrc", { month })}</p>}
              {!amount(fx.text) && <p className="text-xs text-muted-foreground mt-1">{t("landed.rateMissing")}</p>}
            </div>
          )}
          {COSTS.filter((c) => !dutyInPrice || c.key !== "importExtraDuty").map((c) => (
            <div key={c.key}>
              <label htmlFor={`${id}-${c.key}`} className="text-sm font-medium text-foreground mb-1.5 block">{t(c.label)}</label>
              <Input id={`${id}-${c.key}`} inputMode="decimal" placeholder="0.00" className="bg-secondary/50" value={values[c.key] || ""} onChange={(e) => onChange(c.key, e.target.value)} />
            </div>
          ))}
        </div>
      )}

      {!costs ? (
        amount(fx.text) > 0 && <p className="text-sm text-muted-foreground">{t("landed.needPrices")}</p>
      ) : (
        <>
          {costs.incomplete.length > 0 && (
            <p className="text-sm text-amber-700 dark:text-amber-400 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" /> {tf("landed.incomplete", { names: costs.incomplete.join(", ") })}
            </p>
          )}
          <dl className="max-w-lg rounded-md border border-border divide-y divide-border text-sm">
            {([
              ["landed.goods", costs.goods],
              ["landed.transport", costs.transport],
              ...(dutyInPrice ? [] : [["tariff.duty", costs.duty]]),
              ["landed.ukCostsRow", costs.ukCosts],
              ["landed.beforeVat", costs.landed, true],
              ["landed.vat", costs.vat],
              ["landed.total", costs.total, true],
            ] as [MessageKey, number, boolean?][]).map(([label, value, strong]) => (
              <div key={label} className={`flex justify-between gap-4 px-4 py-2 ${strong ? "bg-secondary/30 font-semibold text-foreground" : "text-muted-foreground"}`}>
                <dt>{t(label)}</dt>
                <dd className="text-foreground tabular-nums">{pounds(value)}</dd>
              </div>
            ))}
          </dl>
          <div className="overflow-x-auto rounded-md border border-border">
            <table className="w-full text-sm">
              <thead className="bg-secondary/30 text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">{t("product.colProduct")}</th>
                  <th className="px-3 py-2 text-right font-medium">{t("product.units")}</th>
                  {!dutyInPrice && <th className="px-3 py-2 text-right font-medium">{t("tariff.duty")}</th>}
                  <th className="hidden sm:table-cell px-3 py-2 text-right font-medium">{t("landed.beforeVat")}</th>
                  <th className="px-3 py-2 text-right font-medium">{t("landed.perUnit")}</th>
                </tr>
              </thead>
              <tbody>
                {costs.lines.map((l, i) => (
                  <tr key={i} className="border-t border-border tabular-nums">
                    <td className="px-3 py-2 text-foreground">{l.name}</td>
                    <td className="px-3 py-2 text-right text-muted-foreground">{l.units}</td>
                    {!dutyInPrice && <td className="px-3 py-2 text-right text-muted-foreground">{percent(l.dutyRate)}</td>}
                    <td className="hidden sm:table-cell px-3 py-2 text-right text-foreground">{pounds(l.landed)}</td>
                    <td className="px-3 py-2 text-right font-medium text-foreground">{l.landedPerUnit === null ? "-" : pounds(l.landedPerUnit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted-foreground max-w-lg">{t("landed.note")}</p>
        </>
      )}
    </section>
  );
};

export default LandedCost;

/** The same costs once the section is locked, from the rules that were applied. */
export const LockedLandedCost = ({ rules, ...rest }: Omit<Parameters<typeof LandedCost>[0], "rates" | "fx" | "onChange"> & { rules: AppliedRule[] }) => {
  const fx = useDealRate(rest.currency, rest.values);
  const rates = Object.fromEntries(rules.map((r) => [tenDigits(r.hsCode), r]));
  return <LandedCost {...rest} rates={rates} fx={fx} />;
};
