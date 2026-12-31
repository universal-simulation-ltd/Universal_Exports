/**
 * The UK Trade Tariff Service: commodity codes, duty, import VAT and HMRC's
 * monthly exchange rates. Public, no key, and the browser asks it directly.
 */

const TARIFF_API = "https://www.trade-tariff.service.gov.uk/api/v2";

export interface TariffMeasure {
  type: string;
  duty: string;
  geoAreaId: string;
  geoAreaDesc: string;
  /** The tariff's own measure type number ("103" is the standard duty). */
  typeId?: string;
}

export interface TariffResult {
  hsCode: string;
  description: string;
  thirdCountryDuty: string;
  /** The lower rate for the origin asked about, when there is one. */
  preferentialDuty: string | null;
  vat: string;
  /** Other VAT rates listed for the code: reliefs that need claiming. */
  otherVat: string[];
  /** Anti-dumping and similar duties, charged on top. */
  additionalDuties: TariffMeasure[];
  /** Checks, licences and certificates that may apply, by name. */
  controls: string[];
  measures: TariffMeasure[];
  declarable: boolean;
}

/** A tariff rule kept with the project. The shape is saved: only add to it. */
export interface AppliedRule {
  hsCode: string;
  productName: string;
  description: string;
  thirdCountryDuty: string;
  /** Set only when the lower rate was chosen. */
  preferentialDuty: string | null;
  vat: string;
  additionalDuties: TariffMeasure[];
  measures: TariffMeasure[];
}

/** A failed lookup. `key` + `vars` are the message to show (translated by the
 *  component); `message` stays English for logs. */
export class TariffLookupError extends Error {
  constructor(
    readonly key: "customs.notFound" | "customs.apiError",
    readonly vars: Record<string, string>,
    message: string,
  ) {
    super(message);
    this.name = "TariffLookupError";
  }
}

// Country is captured as free text, so the common spellings are matched.
// Unknown or empty is not the UK.
const UK_COUNTRY_VALUES = new Set([
  "united kingdom", "uk", "u.k.", "gb", "gbr", "great britain",
  "england", "scotland", "wales", "northern ireland",
]);

export function isUkBased(country?: string): boolean {
  return !!country && UK_COUNTRY_VALUES.has(country.trim().toLowerCase());
}

const MEASURE = {
  standardDuty: new Set(["103", "105"]),
  preference: new Set(["142", "145"]),
  // Anti-dumping, countervailing, safeguard and other additional duties.
  onTop: new Set(["551", "552", "553", "554", "672", "673", "674", "690", "695", "696"]),
};

/** The parts of a JSON:API `included` resource this reads. */
interface TariffResource {
  id: string;
  type: string;
  attributes?: {
    description?: string;
    import?: boolean;
    vat?: boolean;
    verbose_duty?: string;
    base?: string;
    basic_third_country_duty?: string | null;
    preferential_tariff_duty?: string | null;
  };
  relationships?: Record<string, { data?: { id?: string } | null } | undefined>;
}

export interface TariffResponse {
  data?: {
    attributes?: {
      goods_nomenclature_item_id?: string;
      description?: string;
      description_plain?: string;
      formatted_description?: string;
      declarable?: boolean;
    };
  };
  included?: TariffResource[];
}

/** "12.00 %" as "12%". A duty that isn't a percentage stays as it is. */
export function tidyRate(duty: string): string {
  const percent = percentOf(duty);
  return percent === null ? duty : `${percent}%`;
}

const plain = (s?: string | null) => (s ?? "").replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim();

/**
 * Reads a commodity answer. `code` is the ten digits asked for. With no
 * `origin`, one country's own rates are left out: they say nothing about these goods.
 */
export function parseCommodity(json: TariffResponse, code: string, origin = ""): TariffResult {
  const attrs = json.data?.attributes ?? {};
  const included = json.included ?? [];
  const summary = included.find((i) => i.type === "import_trade_summary")?.attributes ?? {};

  const named = (type: string) => new Map(included.filter((i) => i.type === type).map((i) => [i.id, i.attributes ?? {}]));
  const measureTypes = named("measure_type");
  const duties = named("duty_expression");
  const areas = named("geographical_area");
  const related = (m: TariffResource, key: string) => m.relationships?.[key]?.data?.id ?? "";
  const dutyOf = (m: TariffResource) => {
    const d = duties.get(related(m, "duty_expression")) ?? {};
    return tidyRate(plain(d.verbose_duty || d.base));
  };

  const imports = included.filter((i) => i.type === "measure" && i.attributes?.import);
  const seen = new Set<string>();
  const all: TariffMeasure[] = [];
  for (const m of imports) {
    if (m.attributes?.vat) continue;
    const typeId = related(m, "measure_type");
    const geoAreaId = related(m, "geographical_area");
    if (!origin && /^[A-Z]{2}$/.test(geoAreaId)) continue;
    const measure = {
      type: measureTypes.get(typeId)?.description || typeId,
      typeId,
      duty: dutyOf(m),
      geoAreaId,
      geoAreaDesc: areas.get(geoAreaId)?.description || "",
    };
    const key = `${measure.type}|${measure.duty}|${geoAreaId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    all.push(measure);
  }

  // A relief (zero rate for children's clothes, say) carries an additional
  // code to claim it with; the rate that applies otherwise carries none. The
  // service lists them in no particular order.
  const vats = included.filter((i) => i.type === "measure" && i.attributes?.vat);
  const standardVat = vats.find((m) => !related(m, "additional_code")) ?? vats[0];
  const vat = (standardVat && dutyOf(standardVat)) || "20%";

  return {
    hsCode: code,
    description: plain(attrs.description_plain || attrs.formatted_description || attrs.description),
    thirdCountryDuty: tidyRate(plain(summary.basic_third_country_duty)) || all.find((m) => MEASURE.standardDuty.has(m.typeId ?? ""))?.duty || "N/A",
    preferentialDuty: tidyRate(plain(summary.preferential_tariff_duty)) || null,
    vat,
    otherVat: [...new Set(vats.filter((m) => m !== standardVat).map(dutyOf))].filter((r) => r && r !== vat),
    additionalDuties: all.filter((m) => m.duty && MEASURE.onTop.has(m.typeId ?? "")),
    controls: [...new Set(all.filter((m) => !m.duty).map((m) => m.type))],
    measures: all.filter((m) => m.duty),
    declarable: attrs.declarable ?? true,
  };
}

export const digitsOf = (code: string) => code.replace(/\D/g, "");
/** The ten digits the tariff files a code under; "" when there is no code. */
export const tenDigits = (code: string) => (digitsOf(code) ? digitsOf(code).slice(0, 10).padEnd(10, "0") : "");

async function get(path: string): Promise<Response> {
  return fetch(`${TARIFF_API}${path}`);
}

/**
 * Duty and VAT for a code coming into the UK. With `origin` (an ISO country
 * code), only what applies to goods from there, and its lower rate if any.
 */
export async function lookupCommodity(hsCode: string, origin = ""): Promise<TariffResult> {
  const code = tenDigits(hsCode);
  const res = await get(`/commodities/${code}${origin ? `?filter[geographical_area_id]=${origin}` : ""}`);
  if (res.status === 404) throw new TariffLookupError("customs.notFound", { code: hsCode }, `HS Code ${hsCode} not found.`);
  if (!res.ok) throw new TariffLookupError("customs.apiError", { status: String(res.status) }, `API error: ${res.status}`);
  return parseCommodity(await res.json(), code, origin);
}

/** A code that can be declared, with the headings above it. */
export interface CommodityChoice {
  code: string;
  description: string;
  path: string[];
}

interface HeadingCommodity {
  goods_nomenclature_item_id: string;
  goods_nomenclature_sid: number;
  parent_sid: number | null;
  leaf: boolean;
  declarable?: boolean;
  description_plain?: string;
  description?: string;
}

/** The declarable codes under a heading that start with the digits given. */
export function choicesUnder(json: { data?: TariffResponse["data"]; included?: { type: string; attributes?: unknown }[] }, digits: string): CommodityChoice[] {
  const heading = json.data?.attributes;
  const title = plain(heading?.description_plain || heading?.description);
  const list = (json.included ?? []).filter((i) => i.type === "commodity").map((i) => i.attributes as HeadingCommodity);
  if (!list.length) {
    return heading?.declarable && heading.goods_nomenclature_item_id
      ? [{ code: heading.goods_nomenclature_item_id, description: title, path: [] }]
      : [];
  }
  const bySid = new Map(list.map((c) => [c.goods_nomenclature_sid, c]));
  const nameOf = (c: HeadingCommodity) => plain(c.description_plain || c.description);
  // 6214 90 00 00 means everything under 6214 90, so the padding is dropped
  // two digits at a time. Never below the heading.
  let prefix = digits.slice(0, 10);
  while (prefix.length > 4 && prefix.length % 2 === 0 && prefix.endsWith("00")) prefix = prefix.slice(0, -2);
  return list
    .filter((c) => (c.declarable ?? c.leaf) && c.goods_nomenclature_item_id.startsWith(prefix))
    .map((c) => {
      const path: string[] = [];
      for (let up = c.parent_sid === null ? undefined : bySid.get(c.parent_sid); up; up = up.parent_sid === null ? undefined : bySid.get(up.parent_sid)) path.unshift(nameOf(up));
      return { code: c.goods_nomenclature_item_id, description: nameOf(c), path: [title, ...path] };
    });
}

async function choicesForDigits(digits: string): Promise<CommodityChoice[]> {
  const res = await get(`/headings/${digits.slice(0, 4)}`);
  if (res.status === 404) return [];
  if (!res.ok) throw new TariffLookupError("customs.apiError", { status: String(res.status) }, `API error: ${res.status}`);
  return choicesUnder(await res.json(), digits);
}

interface SearchHit {
  _source: {
    goods_nomenclature_item_id: string;
    declarable?: boolean;
    description: string;
    ancestor_descriptions?: string[];
  };
}

/** Declarable codes for a description ("cotton t-shirt") or the first digits of a code. */
export async function searchCommodities(query: string): Promise<CommodityChoice[]> {
  const q = query.trim();
  const digits = digitsOf(q);
  if (/^[\d\s.]+$/.test(q)) return digits.length >= 4 ? choicesForDigits(digits) : [];

  const res = await get(`/search?q=${encodeURIComponent(q)}`);
  if (!res.ok) throw new TariffLookupError("customs.apiError", { status: String(res.status) }, `API error: ${res.status}`);
  const attrs = (await res.json()).data?.attributes ?? {};
  // A word the tariff knows exactly points at one heading or code.
  if (attrs.entry) {
    const found = digitsOf(String(attrs.entry.id ?? "").split("-")[0]);
    return found.length >= 4 ? choicesForDigits(found) : [];
  }
  const hits: SearchHit[] = attrs.goods_nomenclature_match?.commodities ?? [];
  const direct = hits
    .filter((h) => h._source.declarable)
    .map((h) => ({
      code: h._source.goods_nomenclature_item_id,
      description: plain(h._source.description),
      path: (h._source.ancestor_descriptions ?? []).slice(1, -1).map(plain),
    }));
  if (direct.length) return direct;
  // Only a heading matched: list what is under the best one.
  const heading = attrs.goods_nomenclature_match?.headings?.[0]?._source?.goods_nomenclature_item_id
    ?? attrs.reference_match?.headings?.[0]?._source?.reference?.goods_nomenclature_item_id;
  return heading ? choicesForDigits(digitsOf(heading)) : [];
}

/**
 * A duty as a percentage, or null when it isn't one: "£85.00 / 100 kg" is
 * charged by weight, and has to be worked out from the weight.
 */
export function percentOf(duty?: string | null): number | null {
  const m = /^\s*(\d+(?:\.\d+)?)\s*%\s*$/.exec(plain(duty));
  return m ? parseFloat(m[1]) : null;
}

export interface Country { id: string; name: string }

let countries: Promise<Country[]> | null = null;
/** Every country the tariff knows, in English. Asked once. */
export function loadCountries(): Promise<Country[]> {
  countries ??= get("/geographical_areas/countries")
    .then(async (res) => {
      if (!res.ok) throw new Error(`API error: ${res.status}`);
      const json = (await res.json()) as { data: { id: string; attributes: { description: string } }[] };
      return json.data
        // It lists stretches of sea bed too; goods aren't made there.
        .filter((c) => /^[A-Z]{2}$/.test(c.id) && !/continental shelf/i.test(c.attributes.description)).map((c) => ({ id: c.id, name: c.attributes.description }));
    })
    .catch((err) => { countries = null; throw err; });
  return countries;
}

/** A country's name in the app's language; the tariff's own where there is none. */
export function countryName(lang: string, c: Country): string {
  try {
    const name = new Intl.DisplayNames([lang], { type: "region" }).of(c.id);
    return name && name !== c.id ? name : c.name;
  } catch {
    return c.name;
  }
}

const COUNTRY_ALIASES: Record<string, string> = {
  "türkiye": "TR", "turkiye": "TR", "usa": "US", "u.s.a.": "US", "us": "US", "united states of america": "US", "america": "US",
  "prc": "CN", "people's republic of china": "CN", "mainland china": "CN", "uae": "AE", "holland": "NL", "the netherlands": "NL",
  "korea": "KR", "republic of korea": "KR", "republic of ireland": "IE", "eire": "IE", "czech republic": "CZ",
  "ivory coast": "CI", "macau": "MO", "viet nam": "VN",
};

/** The country typed ("Turkey", "Türkiye", "TR"), as its code, or "". */
export function countryIdOf(typed: string | undefined, list: Country[], lang = "en"): string {
  const q = (typed ?? "").trim().toLowerCase();
  if (!q) return "";
  const hit = list.find((c) => c.id.toLowerCase() === q || c.name.toLowerCase() === q || countryName(lang, c).toLowerCase() === q);
  return hit?.id ?? COUNTRY_ALIASES[q] ?? "";
}

/** HMRC's rate for a month ("2026-12"): how much of the currency £1 buys. Null when it lists none. */
export async function hmrcRate(currency: string, month: string): Promise<number | null> {
  const res = await get(`/exchange_rates/${month}?filter[type]=monthly`);
  if (!res.ok) return null;
  const json = (await res.json()) as { included?: { type: string; attributes?: { currency_code?: string; rate?: string } }[] };
  const row = json.included?.find((i) => i.type === "exchange_rate" && i.attributes?.currency_code === currency);
  const rate = parseFloat(row?.attributes?.rate ?? "");
  return rate > 0 ? rate : null;
}
