import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { AlertCircle, AlertTriangle, Check, ChevronDown, ChevronUp, ExternalLink, Loader2, Plus, Search, ShieldCheck, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import CommodityFinder from "@/components/CommodityFinder";
import LandedCost from "@/components/LandedCost";
import { useDealRate } from "@/hooks/useDealRate";
import { fillNodes } from "@/lib/i18n/format";
import { useDrafterI18n } from "@/lib/i18n/drafter/useDrafterI18n";
import { readLines, type Rates } from "@/lib/importCosts";
import { loadCatalogue, updateCatalogueProduct, type CatalogueProduct } from "@/lib/productCatalogueStore";
import {
  countryIdOf, countryName, isUkBased, loadCountries, lookupCommodity, tenDigits, tidyRate, TariffLookupError,
  type AppliedRule, type CommodityChoice, type Country, type TariffResult,
} from "@/lib/tariff";

interface Props {
  allForms: Record<string, Record<string, string>>;
  /** The customs section. */
  formData: Record<string, string>;
  onFieldChange: (field: string, value: string) => void;
  role: string;
  /** Products kept outside the catalogue: the project's own, and the example's. */
  extraProducts: CatalogueProduct[];
  /** The project's own products, which are changed in the project. */
  ownProducts: CatalogueProduct[];
  onOwnProductsChange: (products: CatalogueProduct[]) => void;
  exporterCountry?: string;
  importerCountry?: string;
}

const list = <T,>(raw?: string): T[] => {
  try {
    const value: unknown = JSON.parse(raw || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
};

/** How many codes are asked for at once. */
const AT_ONCE = 4;

const CustomsLookup = ({ allForms, formData, onFieldChange, role, extraProducts, ownProducts, onOwnProductsChange, exporterCountry, importerCountry }: Props) => {
  const { t, tf, tp, lang } = useDrafterI18n();
  const id = useId();
  const [stored, setStored] = useState<CatalogueProduct[]>([]);
  const [countries, setCountries] = useState<Country[]>([]);
  const [countriesAsked, setCountriesAsked] = useState(false);
  // Answers by code and origin, so one that arrives late never lands under another country.
  const [results, setResults] = useState<Record<string, TariffResult>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState<Record<string, boolean>>({});
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [finding, setFinding] = useState("");
  const [finderOpen, setFinderOpen] = useState(false);
  const [manual, setManual] = useState("");
  const [appliedOpen, setAppliedOpen] = useState(false);

  useEffect(() => {
    void loadCatalogue().then(setStored);
    loadCountries().then(setCountries).catch(() => { /* offline: standard rates only */ }).finally(() => setCountriesAsked(true));
  }, []);

  const catalogue = useMemo(() => {
    const extra = new Set(extraProducts.map((p) => p.id));
    return [...extraProducts, ...stored.filter((p) => !extra.has(p.id))];
  }, [extraProducts, stored]);

  const noCountries = !exporterCountry?.trim() && !importerCountry?.trim();
  const isUkTrade = noCountries || isUkBased(exporterCountry) || isUkBased(importerCountry);
  const intoUk = isUkBased(importerCountry) || (role === "buyer" && !importerCountry?.trim());

  // Where the goods were made decides the rate. Goods can be sold from one
  // country and made in another, so it can be changed from what is known.
  const origin = formData.originId ?? countryIdOf(allForms["coo"]?.countryOfOrigin || exporterCountry, countries, lang);
  const originReady = formData.originId !== undefined || countriesAsked;
  const sortedCountries = useMemo(
    () => countries.map((c) => ({ id: c.id, name: countryName(lang, c) })).sort((a, b) => a.name.localeCompare(b.name, lang)),
    [countries, lang],
  );
  const originName = sortedCountries.find((c) => c.id === origin)?.name ?? origin;

  // Products sharing a code are one row.
  const productLines = allForms["product-details"]?.productLines;
  const groups = useMemo(() => {
    const map = new Map<string, CatalogueProduct[]>();
    for (const line of readLines(productLines)) {
      const product = catalogue.find((p) => p.id === line.catalogueId);
      if (!product) continue;
      const code = tenDigits(product.hsCode);
      const group = map.get(code) ?? [];
      if (!group.includes(product)) map.set(code, [...group, product]);
    }
    return map;
  }, [productLines, catalogue]);
  const coded = [...groups].filter(([code]) => code);
  const uncoded = groups.get("") ?? [];

  const keyOf = (code: string) => `${code}|${origin}`;
  const asked = useRef(new Set<string>());

  const lookup = useCallback(async (code: string) => {
    const key = `${code}|${origin}`;
    asked.current.add(key);
    setLoading((p) => ({ ...p, [key]: true }));
    setErrors((p) => ({ ...p, [key]: "" }));
    try {
      const result = await lookupCommodity(code, origin);
      setResults((p) => ({ ...p, [key]: result }));
    } catch (err) {
      setErrors((p) => ({ ...p, [key]: err instanceof TariffLookupError ? tf(err.key, err.vars) : t("customs.lookupFailed") }));
    } finally {
      setLoading((p) => ({ ...p, [key]: false }));
    }
  }, [origin, t, tf]);

  const codes = [...coded.map(([code]) => code), ...(manual ? [manual] : [])].join(",");
  useEffect(() => {
    if (!isUkTrade || !originReady || !codes) return;
    const queue = codes.split(",").filter((code) => !asked.current.has(`${code}|${origin}`));
    const next = async (): Promise<void> => {
      const code = queue.shift();
      if (!code) return;
      await lookup(code);
      return next();
    };
    for (let i = 0; i < AT_ONCE; i++) void next();
  }, [codes, origin, originReady, isUkTrade, lookup]);

  // The lower rate is only used where it was chosen: it needs proof of origin.
  const lowerRate = useMemo(() => new Set(list<string>(formData.lowerRate)), [formData.lowerRate]);
  const applied = useMemo(() => list<AppliedRule>(formData.appliedRules), [formData.appliedRules]);
  const setApplied = (rules: AppliedRule[]) => onFieldChange("appliedRules", JSON.stringify(rules));

  const ruleFor = (result: TariffResult, productName: string, lower = lowerRate.has(result.hsCode)): AppliedRule => ({
    hsCode: result.hsCode,
    productName,
    description: result.description,
    thirdCountryDuty: result.thirdCountryDuty,
    preferentialDuty: lower ? result.preferentialDuty : null,
    vat: result.vat,
    additionalDuties: result.additionalDuties,
    measures: result.measures,
  });
  const groupName = (products: CatalogueProduct[]) => products.map((p) => p.name).join(" + ");
  const sameRule = (a: AppliedRule, b: AppliedRule) =>
    a.productName === b.productName && a.hsCode === b.hsCode && tidyRate(a.thirdCountryDuty) === b.thirdCountryDuty
    && tidyRate(a.preferentialDuty || "") === (b.preferentialDuty || "") && tidyRate(a.vat) === b.vat;
  const isApplied = (rule: AppliedRule) => applied.some((r) => sameRule(r, rule));

  const currency = (allForms["transaction"]?.currency || allForms["invoice"]?.docCurrency || "GBP").toUpperCase();
  const incoterm = allForms["shipment"]?.incoterms || allForms["transaction"]?.incoterms || "";
  const fx = useDealRate(currency, formData);

  /** Applies these, in place of what was applied to the same products before. */
  const apply = (rules: AppliedRule[]) => {
    const names = new Set(rules.map((r) => r.productName));
    setApplied([...applied.filter((r) => !names.has(r.productName)), ...rules]);
    // The rate the costs were worked out at stays with the deal.
    if (intoUk && fx.month && fx.text) {
      onFieldChange("fxCurrency", currency);
      onFieldChange("fxMonth", fx.month);
      onFieldChange("fxRate", fx.text);
    }
  };

  const chooseRate = (result: TariffResult, productName: string, lower: boolean) => {
    const next = new Set(lowerRate);
    if (lower) next.add(result.hsCode); else next.delete(result.hsCode);
    onFieldChange("lowerRate", JSON.stringify([...next]));
    if (applied.some((r) => r.productName === productName)) {
      setApplied(applied.map((r) => (r.productName === productName ? ruleFor(result, productName, lower) : r)));
    }
  };

  const setCode = async (products: CatalogueProduct[], choice: CommodityChoice) => {
    const ids = new Set(products.map((p) => p.id));
    const own = new Set(ownProducts.map((p) => p.id));
    try {
      for (const p of products) if (!own.has(p.id)) await updateCatalogueProduct({ ...p, hsCode: choice.code });
    } catch {
      toast.error(t("product.saveFailed"));
      return;
    }
    if (ownProducts.some((p) => ids.has(p.id))) {
      onOwnProductsChange(ownProducts.map((p) => (ids.has(p.id) ? { ...p, hsCode: choice.code } : p)));
    }
    setStored((prev) => prev.map((p) => (ids.has(p.id) ? { ...p, hsCode: choice.code } : p)));
    setFinding("");
    toast.success(tf("customs.codeSet", { code: choice.code, name: products.map((p) => p.name).join(", ") }));
  };
  // The example's products are not kept anywhere they could be changed.
  const canSetCode = (products: CatalogueProduct[]) => products.every((p) => !p.id.startsWith("demo-"));

  const rates: Record<string, Rates | undefined> = {};
  for (const [code] of coded) {
    const result = results[keyOf(code)];
    if (result?.declarable) rates[code] = { thirdCountryDuty: result.thirdCountryDuty, preferentialDuty: lowerRate.has(result.hsCode) ? result.preferentialDuty : null, vat: result.vat };
  }

  const heading = (
    <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
      <ShieldCheck className="h-5 w-5" /> {t("customs.title")}
    </h2>
  );

  if (!isUkTrade) {
    return (
      <div className="space-y-6">
        {heading}
        <div className="rounded-md border border-amber-500/30 bg-amber-500/10 px-4 py-4 space-y-1.5">
          <p className="text-sm font-semibold text-amber-700 dark:text-amber-400 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" /> {t("customs.ukOnlyTitle")}
          </p>
          <p className="text-sm text-muted-foreground">{t("customs.ukOnlyBody")}</p>
        </div>
      </div>
    );
  }

  const applyButton = (rule: AppliedRule) => {
    const done = isApplied(rule);
    return (
      <Button
        size="sm"
        variant={done ? "secondary" : "default"}
        disabled={done}
        onClick={() => { apply([rule]); setAppliedOpen(true); toast.success(tf("customs.appliedFor", { name: rule.productName })); }}
      >
        {done ? <><Check className="mr-1 h-3.5 w-3.5" /> {t("customs.applied")}</> : <><Plus className="mr-1 h-3.5 w-3.5" /> {t("customs.apply")}</>}
      </Button>
    );
  };

  const details = (result: TariffResult, productName: string) => (
    <div className="px-4 py-3 space-y-4 text-sm">
      <TariffDetails result={result} />
      {result.declarable && result.preferentialDuty && result.preferentialDuty !== result.thirdCountryDuty && (
        <fieldset className="space-y-1.5">
          <legend className="text-xs text-muted-foreground mb-1">{t("customs.rateToUse")}</legend>
          {[false, true].map((lower) => (
            <label key={String(lower)} className="flex items-center gap-2.5 py-1 cursor-pointer text-foreground">
              <input
                type="radio"
                name={`${id}-rate-${productName}`}
                className="h-4 w-4 accent-primary"
                checked={lowerRate.has(result.hsCode) === lower}
                onChange={() => chooseRate(result, productName, lower)}
              />
              {lower
                ? tf("customs.lowerRate", { rate: result.preferentialDuty ?? "", country: originName })
                : tf("customs.standardRate", { rate: result.thirdCountryDuty })}
            </label>
          ))}
          <p className="text-xs text-muted-foreground">{t("customs.lowerRateProof")}</p>
        </fieldset>
      )}
      {result.declarable && applyButton(ruleFor(result, productName))}
    </div>
  );

  const manualResult = manual ? results[keyOf(manual)] : undefined;
  const ready = coded.flatMap(([code, products]) => {
    const result = results[keyOf(code)];
    return result?.declarable ? [ruleFor(result, groupName(products))] : [];
  });
  const toApply = ready.filter((rule) => !isApplied(rule));

  return (
    <div className="space-y-6">
      <div>
        {heading}
        {!intoUk && <p className="text-sm text-muted-foreground mt-1">{t("customs.notUkImport")}</p>}
      </div>

      <div className="max-w-md">
        <label htmlFor={`${id}-origin`} className="text-sm font-medium text-foreground mb-1.5 block">{t("customs.origin")}</label>
        <select
          id={`${id}-origin`}
          className="flex h-10 w-full rounded-md border border-input bg-secondary/50 px-3 py-2 text-sm focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
          value={origin}
          onChange={(e) => onFieldChange("originId", e.target.value)}
        >
          <option value="">{t("customs.originUnknown")}</option>
          {origin && !sortedCountries.some((c) => c.id === origin) && <option value={origin}>{origin}</option>}
          {sortedCountries.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>

      {groups.size === 0 && <p className="text-sm text-muted-foreground">{t("sidebar.needsProducts")}</p>}

      {groups.size > 0 && (
        <div className="space-y-2">
          {coded.map(([code, products]) => {
            const key = keyOf(code);
            const result = results[key];
            const error = errors[key];
            const name = groupName(products);
            const expanded = !!open[code];
            const wrongCode = !!error || result?.declarable === false;
            return (
              <div key={code} className="rounded-md border border-border overflow-hidden">
                <button
                  type="button"
                  className="w-full flex items-center justify-between gap-2 px-4 py-3 bg-secondary/20 hover:bg-secondary/30 transition-colors text-left"
                  aria-expanded={result ? expanded : undefined}
                  aria-controls={result ? `${id}-${code}` : undefined}
                  onClick={() => { if (result) setOpen((p) => ({ ...p, [code]: !p[code] })); else if (!loading[key]) void lookup(code); }}
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 text-sm font-medium text-foreground">
                      {products.map((p) => p.name).join(", ")}
                      {loading[key] && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />}
                    </span>
                    <span className="block text-xs text-muted-foreground">HS: {products[0].hsCode}</span>
                    {result?.declarable && (
                      <span className="flex items-center gap-1 flex-wrap mt-1">
                        <Rate>{tf("customs.chipDuty", { rate: result.thirdCountryDuty })}</Rate>
                        {result.preferentialDuty && result.preferentialDuty !== result.thirdCountryDuty && <Rate>{tf("customs.chipPref", { rate: result.preferentialDuty })}</Rate>}
                        <Rate>{tf("customs.chipVat", { rate: result.vat })}</Rate>
                        {result.additionalDuties.map((m, i) => <Rate key={i} warn>{tf("customs.chipAdditional", { rate: m.duty })}</Rate>)}
                      </span>
                    )}
                  </span>
                  {result && (expanded ? <ChevronUp className="h-4 w-4 shrink-0 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />)}
                </button>
                {wrongCode && (
                  <div className="px-4 py-3 space-y-3 border-t border-border">
                    <p className="text-sm text-amber-700 dark:text-amber-400 flex items-start gap-2">
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" /> {error || t("customs.notDeclarable")}
                    </p>
                    {canSetCode(products) && (finding === code
                      ? <CommodityFinder initial={code.slice(0, 4)} onPick={(c) => void setCode(products, c)} />
                      : <Button size="sm" onClick={() => setFinding(code)}><Search className="mr-1.5 h-3.5 w-3.5" /> {t("customs.chooseCode")}</Button>)}
                  </div>
                )}
                {result && expanded && <div id={`${id}-${code}`} className="border-t border-border">{details(result, name)}</div>}
              </div>
            );
          })}

          {uncoded.map((p) => (
            <div key={p.id} className="rounded-md border border-border px-4 py-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-medium text-foreground">{p.name}</p>
                  <p className="text-xs text-amber-700 dark:text-amber-400">{t("customs.noCode")}</p>
                </div>
                {canSetCode([p]) && finding !== p.id && (
                  <Button size="sm" variant="outline" onClick={() => setFinding(p.id)}><Search className="mr-1.5 h-3.5 w-3.5" /> {t("customs.chooseCode")}</Button>
                )}
              </div>
              {finding === p.id && <CommodityFinder initial={p.name} onPick={(c) => void setCode([p], c)} />}
            </div>
          ))}

          {coded.length > 0 && (
            <Button
              className="w-full"
              variant={toApply.length ? "default" : "secondary"}
              disabled={!toApply.length}
              onClick={() => { apply(toApply); toast.success(tp("customs.appliedForCount", toApply.length)); }}
            >
              {toApply.length || ready.length < groups.size
                ? <><Plus className="mr-1.5 h-4 w-4" /> {t("customs.applyAll")}</>
                : <><Check className="mr-1.5 h-4 w-4" /> {t("customs.allApplied")}</>}
            </Button>
          )}
        </div>
      )}

      {applied.length > 0 && (
        <div className="space-y-3 border-t border-border pt-5">
          <button
            type="button"
            className="flex items-center gap-2 py-1 text-sm font-semibold text-foreground hover:text-foreground/80 transition-colors w-full text-left"
            onClick={() => setAppliedOpen((o) => !o)}
            aria-expanded={appliedOpen}
            aria-controls={`${id}-applied`}
          >
            <Check className="h-4 w-4 text-primary" /> {tf("tariff.appliedCount", { count: applied.length })}
            {appliedOpen ? <ChevronUp className="h-4 w-4 text-muted-foreground ml-auto" /> : <ChevronDown className="h-4 w-4 text-muted-foreground ml-auto" />}
          </button>
          {appliedOpen && (
            <div id={`${id}-applied`} className="space-y-2">
              {applied.map((rule, i) => (
                <div key={i} className="rounded-md border border-primary/20 bg-primary/5 px-4 py-3 flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground">{rule.productName}</p>
                    <p className="text-xs text-muted-foreground">{rule.description} · HS: {rule.hsCode}</p>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1.5 text-xs text-foreground">
                      <span><span className="text-muted-foreground">{t("tariff.duty")}:</span> {rule.thirdCountryDuty}</span>
                      {rule.preferentialDuty && <span><span className="text-muted-foreground">{t("tariff.pref")}:</span> {rule.preferentialDuty}</span>}
                      <span><span className="text-muted-foreground">{t("overview.vat")}:</span> {rule.vat}</span>
                    </div>
                  </div>
                  <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0" aria-label={t("customs.removeRule")} title={t("customs.removeRule")} onClick={() => setApplied(applied.filter((_, n) => n !== i))}>
                    <X className="h-4 w-4 text-muted-foreground" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {intoUk && coded.length > 0 && (
        <LandedCost
          products={allForms["product-details"] ?? {}}
          catalogue={catalogue}
          rates={rates}
          currency={currency}
          incoterm={incoterm}
          fx={fx}
          values={formData}
          onChange={onFieldChange}
        />
      )}

      <div className="space-y-3 border-t border-border pt-5">
        <button
          type="button"
          className="flex items-center gap-2 py-1 text-sm font-semibold text-foreground hover:text-foreground/80 transition-colors w-full text-left"
          onClick={() => setFinderOpen((o) => !o)}
          aria-expanded={finderOpen}
          aria-controls={`${id}-finder`}
        >
          <Search className="h-4 w-4 text-primary" /> {t("customs.lookupLabel")}
          {finderOpen ? <ChevronUp className="h-4 w-4 text-muted-foreground ml-auto" /> : <ChevronDown className="h-4 w-4 text-muted-foreground ml-auto" />}
        </button>
        {finderOpen && (
          <div id={`${id}-finder`} className="space-y-3">
            <CommodityFinder onPick={(c) => setManual(c.code)} />
            {manual && loading[keyOf(manual)] && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
            {manual && errors[keyOf(manual)] && <p className="text-sm text-destructive">{errors[keyOf(manual)]}</p>}
            {manualResult && <div className="rounded-md border border-border">{details(manualResult, `Manual: ${manual}`)}</div>}
          </div>
        )}
      </div>

      <p className="text-xs text-muted-foreground">
        {fillNodes(t("customs.dataFrom"), {
          link: <a href="https://www.trade-tariff.service.gov.uk" target="_blank" rel="noopener noreferrer" className="underline">UK Trade Tariff Service</a>,
        })}
      </p>
    </div>
  );
};

const Rate = ({ children, warn }: { children: React.ReactNode; warn?: boolean }) => (
  <span className={`inline-flex items-center text-xs font-medium rounded px-1.5 py-0.5 ${warn ? "bg-amber-500/10 text-amber-700 dark:text-amber-400" : "bg-primary/10 text-orange-700 dark:text-primary"}`}>
    {children}
  </span>
);

const TariffDetails = ({ result }: { result: TariffResult }) => {
  const { t, tf } = useDrafterI18n();
  const { measures } = result;
  return (
    <>
      <div>
        <p className="text-xs text-muted-foreground">{t("customs.commodity")}</p>
        <p className="text-foreground font-medium">{result.description}</p>
        {!result.declarable && <p className="text-xs text-amber-700 dark:text-amber-400 font-medium mt-0.5">{t("customs.notDeclarable")}</p>}
      </div>
      {measures.length > 0 && (
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-border text-muted-foreground">
              <th className="text-left py-1.5 pr-3 font-medium">{t("customs.measure")}</th>
              <th className="text-right py-1.5 font-medium">{t("tariff.duty")}</th>
            </tr>
          </thead>
          <tbody>
            {measures.map((m, i) => (
              <tr key={i} className="border-b border-border last:border-0 text-foreground">
                <td className="py-1.5 pr-3">{m.type}{m.geoAreaDesc && m.geoAreaDesc !== "ERGA OMNES" && <span className="text-muted-foreground"> · {m.geoAreaDesc}</span>}</td>
                <td className="py-1.5 text-right">{m.duty}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {result.otherVat.length > 0 && <p className="text-xs text-muted-foreground">{tf("customs.otherVat", { rates: result.otherVat.join(", ") })}</p>}
      {result.controls.length > 0 && (
        <div>
          <p className="text-xs text-muted-foreground mb-1">{t("customs.controls")}</p>
          <ul className="list-disc pl-5 text-xs text-foreground space-y-0.5">
            {result.controls.map((c) => <li key={c}>{c}</li>)}
          </ul>
        </div>
      )}
      <a href={`https://www.trade-tariff.service.gov.uk/commodities/${result.hsCode}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-orange-700 dark:text-primary hover:underline">
        {t("customs.viewOnGovUk")} <ExternalLink className="h-3 w-3" />
      </a>
    </>
  );
};

export default CustomsLookup;
