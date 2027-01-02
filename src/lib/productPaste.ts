/** Products pasted from a spreadsheet, or read from a CSV file. */
import { currencyDecimals } from "./currency";

export interface PastedProduct {
  name: string;
  code: string;
  hsCode: string;
  description: string;
  units: string;
  unitPrice: number;
  vatPercent: number;
}

type Column = keyof PastedProduct;

/** With no headings, columns are taken in this order. */
export const PASTE_ORDER: Column[] = ["name", "units", "unitPrice", "hsCode", "code", "description", "vatPercent"];

// Headings in the app's languages, compared without case, accents or punctuation.
const HEADINGS: Record<Column, string[]> = {
  name: ["name", "product", "productname", "item", "itemname", "nom", "produit", "article", "produkt", "artikel", "bezeichnung", "nombre", "producto", "articulo", "nome", "prodotto", "articolo", "produto", "artigo", "urun", "urunadi", "ad"],
  code: ["code", "sku", "codesku", "productcode", "itemcode", "partnumber", "partno", "itemno", "reference", "ref", "artikelnummer", "referencia", "codice", "codigo", "urunkodu", "kod"],
  hsCode: ["hs", "hscode", "hts", "htscode", "commoditycode", "tariffcode", "customscode", "codesh", "codehs", "hscodes", "zolltarifnummer", "warennummer", "codigosa", "codigohs", "codicehs", "codicedoganale", "codigosh", "gtip", "gtipkodu"],
  description: ["description", "details", "beschreibung", "descripcion", "descrizione", "descricao", "aciklama"],
  units: ["units", "unit", "qty", "quantity", "pcs", "pieces", "quantite", "unites", "menge", "anzahl", "stuck", "cantidad", "unidades", "quantita", "quantidade", "miktar", "adet"],
  unitPrice: ["unitprice", "price", "unitcost", "cost", "rate", "prix", "prixunitaire", "preis", "einzelpreis", "stuckpreis", "precio", "preciounitario", "prezzo", "prezzounitario", "preco", "precounitario", "fiyat", "birimfiyat"],
  vatPercent: ["vat", "vatpercent", "vatrate", "tax", "taxrate", "tva", "mwst", "ust", "iva", "kdv"],
};

const plainHeading = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/ı/g, "i").replace(/[^a-z]/g, "");
const columnOf = (cell: string): Column | undefined =>
  (Object.keys(HEADINGS) as Column[]).find((c) => HEADINGS[c].includes(plainHeading(cell)));

/**
 * "1,234.50", "1.234,50", "£4", "12 %". NaN when there is no number in it.
 * `whole` is for a price in yen: with no decimals to write, "1.500" is fifteen hundred.
 */
export function readNumber(text: string, whole = false): number {
  let s = text.replace(/[^\d.,-]/g, "");
  const comma = s.lastIndexOf(",");
  const dot = s.lastIndexOf(".");
  if (comma >= 0 && dot >= 0) {
    s = comma > dot ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (comma >= 0) {
    // Alone, a comma before exactly three digits groups thousands.
    s = /^-?\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, "") : s.replace(",", ".");
  } else if ((s.match(/\./g) ?? []).length > 1 || (whole && /^-?[1-9]\d{0,2}\.\d{3}$/.test(s))) {
    s = s.replace(/\./g, "");
  }
  return s ? Number(s) : NaN;
}

/** Rows of cells, minding quoted cells with separators or new lines in them. */
function cells(text: string): string[][] {
  const first = text.split(/\r?\n/, 1)[0];
  const sep = first.includes("\t") ? "\t" : (first.match(/;/g) ?? []).length > (first.match(/,/g) ?? []).length ? ";" : ",";
  const rows: string[][] = [[]];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && !cell.trim()) { quoted = true; cell = ""; }
    else if (c === sep) { rows[rows.length - 1].push(cell.trim()); cell = ""; }
    else if (c === "\n") { rows[rows.length - 1].push(cell.trim()); cell = ""; rows.push([]); }
    else if (c !== "\r") cell += c;
  }
  rows[rows.length - 1].push(cell.trim());
  return rows.filter((r) => r.some(Boolean));
}

export interface PasteResult {
  products: PastedProduct[];
  /** Rows left out for having no name, or a price or quantity that isn't a number. By row number. */
  skipped: number[];
}

export function parseProducts(text: string, currency?: string): PasteResult {
  const rows = cells(text.replace(/^\uFEFF/, ""));
  const heading = (rows[0] ?? []).map(columnOf);
  const hasHeading = heading.includes("name") && heading.filter(Boolean).length >= Math.min(2, rows[0].length);
  const columns: (Column | undefined)[] = hasHeading ? heading : PASTE_ORDER;
  const products: PastedProduct[] = [];
  const skipped: number[] = [];
  rows.forEach((row, i) => {
    if (hasHeading && i === 0) return;
    const at = (c: Column) => row[columns.indexOf(c)] ?? "";
    const amount = (c: Column, empty: number, whole = false) => (at(c) ? readNumber(at(c), whole) : empty);
    const units = amount("units", 1);
    const unitPrice = amount("unitPrice", 0, currencyDecimals(currency) === 0);
    const vatPercent = amount("vatPercent", 0);
    if (!at("name") || ![units, unitPrice, vatPercent].every((n) => Number.isFinite(n) && n >= 0)) {
      skipped.push(i + 1);
      return;
    }
    products.push({ name: at("name"), code: at("code"), hsCode: at("hsCode"), description: at("description"), units: String(units), unitPrice, vatPercent });
  });
  return { products, skipped };
}
