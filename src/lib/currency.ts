// How many decimals a currency has. The yen, the won and the others below have
// no smaller unit, so an amount in them is a whole number and is never shown,
// or divided, as hundredths. Everything else keeps the two decimals the app has
// always used. Universal Invoices stores and sends amounts by the same rule
// (`currencyDecimals` in @unisim/doc; currency.test.ts holds the two together).

/** ISO 4217's currencies with no minor unit. */
const WHOLE = new Set(["BIF", "CLP", "DJF", "GNF", "ISK", "JPY", "KMF", "KRW", "PYG", "RWF", "UGX", "UYI", "VND", "VUV", "XAF", "XOF", "XPF"]);

export function currencyDecimals(code?: string): 0 | 2 {
  return WHOLE.has((code ?? "").trim().toUpperCase()) ? 0 : 2;
}

/** A sum in a currency with no decimals, to the whole unit. Any other is left as it is. */
export function wholeIn(amount: number, code?: string): number {
  return currencyDecimals(code) === 0 ? Math.round(amount) : amount;
}

/** An amount as the forms, the agreement and the XML keep it: "1500.00", or "1500" in yen. */
export function plainAmount(amount: number, code?: string): string {
  return wholeIn(amount, code).toFixed(currencyDecimals(code));
}

/** A price for one: as plainAmount, but a part of a yen someone typed (12.5 each) still shows. */
export function plainPrice(price: number, code?: string): string {
  return currencyDecimals(code) === 0 ? String(Math.round(price * 100) / 100) : price.toFixed(2);
}
