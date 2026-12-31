import { afterEach, describe, expect, it, vi } from "vitest";
import { choicesUnder, countryIdOf, hmrcRate, isUkBased, parseCommodity, percentOf, searchCommodities, type TariffResponse } from "./tariff";

type Row = { type: string; duty?: string; area?: string; vat?: boolean; relief?: boolean };
const answer = (rows: Row[], summary: Record<string, string | null> = {}): TariffResponse => ({
  data: { attributes: { description: "T-shirts", declarable: true } },
  included: [
    { id: "s", type: "import_trade_summary", attributes: summary },
    ...["103:Third country duty", "142:Tariff preference", "305:Value added tax", "552:Definitive anti-dumping duty", "410:Veterinary control", "109:Supplementary unit"].map((m) => ({ id: m.split(":")[0], type: "measure_type", attributes: { description: m.split(":")[1] } })),
    ...rows.flatMap((r, i) => [
      { id: `d${i}`, type: "duty_expression", attributes: { verbose_duty: r.duty ?? "" } },
      {
        id: `m${i}`, type: "measure", attributes: { import: true, vat: !!r.vat },
        relationships: {
          measure_type: { data: { id: r.type } }, duty_expression: { data: { id: `d${i}` } }, geographical_area: { data: { id: r.area ?? "1011" } },
          additional_code: { data: r.relief ? { id: "VATZ" } : null },
        },
      },
    ]),
  ],
});

describe("parseCommodity", () => {
  it("takes the VAT rate that needs no relief code, whichever comes first", () => {
    const rows: Row[] = [{ type: "305", duty: "0.00%", vat: true, relief: true }, { type: "305", duty: "20.00%", vat: true }];
    for (const order of [rows, [...rows].reverse()]) {
      const r = parseCommodity(answer(order), "6109100010");
      expect(r.vat).toBe("20%");
      expect(r.otherVat).toEqual(["0%"]);
    }
  });

  it("reads the standard and preferential duty without markup", () => {
    const r = parseCommodity(answer([], { basic_third_country_duty: "<span>12.00</span> %", preferential_tariff_duty: "<span>0.00</span> %" }), "6109100010");
    expect(r.thirdCountryDuty).toBe("12%");
    expect(r.preferentialDuty).toBe("0%");
  });

  it("counts only anti-dumping and the like as extra duty, and lists controls", () => {
    const r = parseCommodity(answer([
      { type: "103", duty: "12.00%" }, { type: "142", duty: "9.60%", area: "PK" }, { type: "109", duty: "items (p/st)" },
      { type: "552", duty: "48.50%", area: "CN" }, { type: "410" },
    ]), "6109100010", "CN");
    expect(r.additionalDuties.map((m) => m.duty)).toEqual(["48.5%"]);
    expect(r.controls).toEqual(["Veterinary control"]);
  });

  it("leaves out one country's own duties when the origin isn't known", () => {
    const r = parseCommodity(answer([{ type: "103", duty: "0.00%" }, { type: "552", duty: "35.00%", area: "RU" }]), "8207199000");
    expect(r.additionalDuties).toEqual([]);
    expect(r.measures.map((m) => m.duty)).toEqual(["0%"]);
  });
});

describe("percentOf", () => {
  it("reads percentages and refuses duties charged by weight", () => {
    expect(percentOf("12.00 %")).toBe(12);
    expect(percentOf("0.00%")).toBe(0);
    expect(percentOf("£85.00 / 100 kg")).toBeNull();
    expect(percentOf("8.00% + £20.00 / 100 kg")).toBeNull();
    expect(percentOf("N/A")).toBeNull();
    expect(percentOf(null)).toBeNull();
  });
});

describe("choicesUnder", () => {
  const c = (id: string, sid: number, parent: number | null, leaf: boolean, d: string) => ({ type: "commodity", attributes: { goods_nomenclature_item_id: id, goods_nomenclature_sid: sid, parent_sid: parent, leaf, declarable: leaf, description_plain: d } });
  const scarves = {
    data: { attributes: { description_plain: "Scarves", declarable: false } },
    included: [c("6214100000", 1, null, false, "Of silk"), c("6214100010", 2, 1, true, "Hand-made"), c("6214900000", 3, null, false, "Of other"), c("6214900011", 4, 3, true, "Of cotton")],
  };
  it("lists the declarable codes with the headings above them", () => {
    expect(choicesUnder(scarves, "6214")).toEqual([
      { code: "6214100010", description: "Hand-made", path: ["Scarves", "Of silk"] },
      { code: "6214900011", description: "Of cotton", path: ["Scarves", "Of other"] },
    ]);
  });
  it("narrows to a longer code, padded or not", () => {
    for (const digits of ["621490", "6214900000"]) expect(choicesUnder(scarves, digits).map((x) => x.code)).toEqual(["6214900011"]);
  });
  it("offers the heading itself when it can be declared", () => {
    expect(choicesUnder({ data: { attributes: { goods_nomenclature_item_id: "0409000000", description: "Natural honey", declarable: true } } }, "0409").map((x) => x.code)).toEqual(["0409000000"]);
  });
});

describe("countries", () => {
  const list = [{ id: "TR", name: "Turkey" }, { id: "DE", name: "Germany" }];
  it("finds a country by its name, code, other spelling or the app's language", () => {
    for (const typed of ["Turkey", " turkey ", "TR", "Türkiye"]) expect(countryIdOf(typed, list)).toBe("TR");
    expect(countryIdOf("Deutschland", list, "de")).toBe("DE");
    expect(countryIdOf("Atlantis", list)).toBe("");
    expect(countryIdOf("", list)).toBe("");
  });
  it("knows the UK by its usual names", () => {
    expect(isUkBased("England")).toBe(true);
    expect(isUkBased("France")).toBe(false);
  });
});

describe("asking the service", () => {
  afterEach(() => vi.unstubAllGlobals());
  const reply = (body: unknown, status = 200) => vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status })));

  it("searches by words and keeps only codes that can be declared", async () => {
    const hit = (id: string, declarable: boolean) => ({ _source: { goods_nomenclature_item_id: id, declarable, description: "T-shirts", ancestor_descriptions: ["CHAPTER", "Heading", "Of cotton", "T-shirts"] } });
    reply({ data: { attributes: { type: "fuzzy_match", goods_nomenclature_match: { commodities: [hit("6109100000", false), hit("6109100010", true)] } } } });
    expect(await searchCommodities("cotton t-shirt")).toEqual([{ code: "6109100010", description: "T-shirts", path: ["Heading", "Of cotton"] }]);
  });

  it("reads HMRC's rate, and says so when there is none", async () => {
    reply({ included: [{ type: "exchange_rate", attributes: { currency_code: "USD", rate: "1.3158" } }] });
    expect(await hmrcRate("USD", "2026-12")).toBe(1.3158);
    expect(await hmrcRate("XYZ", "2026-12")).toBeNull();
    reply({}, 404);
    expect(await hmrcRate("USD", "2030-01")).toBeNull();
  });
});
