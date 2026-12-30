// Money helpers. Every amount carries its currency and is held in whole minor
// units (cents/pence; whole yen for zero-decimal currencies; fils for
// three-decimal currencies), so amounts in
// different currencies can't be mixed by accident and sums don't drift.

export type Money = { minor: number; currency: string };

// Stripe charges these in whole units, not cents.
// https://docs.stripe.com/currencies#zero-decimal
const ZERO_DECIMAL_CURRENCIES = [
  "BIF",
  "CLP",
  "DJF",
  "GNF",
  "JPY",
  "KMF",
  "KRW",
  "MGA",
  "PYG",
  "RWF",
  "UGX",
  "VND",
  "VUV",
  "XAF",
  "XOF",
  "XPF",
];

// Stripe charges these in thousandths (fils), but the last digit must be 0.
// https://docs.stripe.com/currencies#three-decimal
const THREE_DECIMAL_CURRENCIES = ["BHD", "JOD", "KWD", "OMR", "TND"];

// Stripe's minor units — used for amounts/charges, not for display
const decimalsFor = (currency: string) => {
  const code = currency.toUpperCase();
  if (ZERO_DECIMAL_CURRENCIES.includes(code)) return 0;
  if (THREE_DECIMAL_CURRENCIES.includes(code)) return 3;
  return 2;
};

const unit = (currency: string) => 10 ** decimalsFor(currency);

// Smallest step an amount is rounded to, in minor units: 10 for three-decimal
// currencies (so the amount ends in 0, as Stripe requires), else 1
const step = (currency: string) => (decimalsFor(currency) === 3 ? 10 : 1);

// A major-unit amount (e.g. 12.34) → Money, rounded once to the minor unit.
export const money = (
  amount: number | string | null | undefined,
  currency: string,
): Money => {
  const s = step(currency);
  return {
    minor: Math.round((Number(amount || 0) * unit(currency)) / s) * s,
    currency: currency.toUpperCase(),
  };
};

export const toMajor = (m: Money) => m.minor / unit(m.currency);

// Store default (base) currency → currency rate lookup: the dashboard's
// exchangeRate, "1 default = X of this currency". null when the rate isn't known.
export type RateLookup = (currency: string) => number | null;

// The store's default currency. Product prices, discounts and frontend-built
// shipping rates are all in it. Set once /web/currencies loads; "USD" until then.
let baseCurrencyCode = "USD";
export const setBaseCurrency = (code: string | null | undefined) => {
  if (code) baseCurrencyCode = code.toUpperCase();
};
export const getBaseCurrency = () => baseCurrencyCode;

// Converts with one float step and one rounding; null if a rate is missing.
export const convert = (
  m: Money,
  to: string,
  rateOf: RateLookup,
): Money | null => {
  const target = to.toUpperCase();
  if (m.currency === target) return m;
  const fromRate = rateOf(m.currency);
  const toRate = rateOf(target);
  if (!fromRate || !toRate) return null;
  return money((toMajor(m) / fromRate) * toRate, target);
};

// An amount as shown, not charged: a price converted at full precision
// (e.g. 77.04 USD × 0.74736 = 57.5766144 GBP). Shown with the dashboard's
// decimal places; only amounts that are charged (Money) are rounded to the
// minor unit — the order total is the exact amounts added up, then rounded.
export type Exact = { amount: number; currency: string };

// Converts at full precision, without rounding; null if a rate is missing.
export const convertExact = (
  amount: number | string | null | undefined,
  from: string,
  to: string,
  rateOf: RateLookup,
): Exact | null => {
  const source = from.toUpperCase();
  const target = to.toUpperCase();
  const value = Number(amount || 0);
  if (source === target) return { amount: value, currency: target };
  const fromRate = rateOf(source);
  const toRate = rateOf(target);
  if (!fromRate || !toRate) return null;
  return { amount: (value / fromRate) * toRate, currency: target };
};

const sameCurrency = (a: Money, b: Money) => {
  if (a.currency !== b.currency) {
    throw new Error(`Cannot combine ${a.currency} and ${b.currency} amounts`);
  }
};

export const add = (a: Money, b: Money): Money => {
  sameCurrency(a, b);
  return { minor: a.minor + b.minor, currency: a.currency };
};

export const subtract = (a: Money, b: Money): Money => {
  sameCurrency(a, b);
  return { minor: a.minor - b.minor, currency: a.currency };
};

export const times = (m: Money, qty: number): Money => ({
  minor: m.minor * qty,
  currency: m.currency,
});

export const sum = (currency: string, items: Money[]): Money =>
  items.reduce(add, money(0, currency));

export const atLeastZero = (m: Money): Money => ({
  minor: Math.max(m.minor, 0),
  currency: m.currency,
});

// How the store displays a currency (set on the dashboard, from /web/currencies)
export type CurrencyFormat = {
  symbol: string;
  symbolLocation: string; // "left" | "right"
  decimalToken: string;
  thousandsToken: string;
  decimalPlaces: number;
};

let currencyFormats: Record<string, CurrencyFormat> = {};

// Positions between every group of 3 integer digits, counted from the right
// (e.g. "1234567" → "1,234,567")
const THOUSANDS_GROUP_REGEX = /\B(?=(\d{3})+(?!\d))/g;

// Called once the store's currencies load; until then the fallback below is used
export const setCurrencyFormats = (
  list: (CurrencyFormat & { code: string })[],
) => {
  currencyFormats = Object.fromEntries(list.map((c) => [c.code, c]));
};

// Rounds half up to `places` decimals without float drift
// (56.5078896 → 56.50789 at 5 places; 1.005 → 1.01 at 2)
const roundTo = (value: number, places: number) => {
  const shifted = `${value}e${places}`;
  return /e.*e/.test(shifted)
    ? Math.round(value * 10 ** places) / 10 ** places
    : Number(`${Math.round(Number(shifted))}e-${places}`);
};

// A converted unit price at the decimal places the store shows the currency
// with. order-calculate rounds it this way before multiplying by the quantity.
export const roundUnitPrice = (amount: number, currency: string) => {
  const code = currency.toUpperCase();
  return roundTo(
    amount,
    currencyFormats[code]?.decimalPlaces ?? decimalsFor(code),
  );
};

// A major-unit amount as the store displays the currency: its dashboard
// decimal places, symbol and separators. `symbol` is used when the currency
// has no dashboard format (e.g. an order placed in a currency that has since
// been removed).
export const formatAmount = (
  amount: number,
  currency: string,
  symbol?: string,
) => {
  const code = currency.toUpperCase();
  const f = currencyFormats[code];
  // Symbols come from /web/currencies; show the code until they've loaded
  if (!f) {
    const places = decimalsFor(code);
    const text = roundTo(amount, places).toFixed(places);
    return symbol ? `${symbol}${text}` : `${code} ${text}`;
  }

  const rounded = roundTo(amount, f.decimalPlaces);
  const [int, frac] = Math.abs(rounded).toFixed(f.decimalPlaces).split(".");
  const grouped = int.replace(THOUSANDS_GROUP_REGEX, f.thousandsToken);
  const number = frac ? `${grouped}${f.decimalToken}${frac}` : grouped;
  const sign = rounded < 0 ? "-" : "";

  return f.symbolLocation === "right"
    ? `${sign}${number}${f.symbol}`
    : `${sign}${f.symbol}${number}`;
};

export const formatMoney = (m: Money, symbol?: string) =>
  formatAmount(toMajor(m), m.currency, symbol);

export const formatExact = (e: Exact, symbol?: string) =>
  formatAmount(e.amount, e.currency, symbol);

// Either kind of amount, as shown
export const formatShown = (x: Money | Exact) =>
  "minor" in x ? formatMoney(x) : formatExact(x);

// Currency of a shipping rate. API rates carry `currency`; rates built on the
// frontend (fixed/free/flat/own) are tagged with the store default currency
// (getBaseCurrency()). Older saved rates have no
// tag — those were quoted in the shopper's selected currency.
export const rateCurrency = (rate: any, fallback: string) =>
  String(rate?.currency || fallback).toUpperCase();

export const rateMoney = (rate: any, fallback: string): Money => {
  const showHandlingFeeSeparately = rate?.showHandlingFeeSeparately;
  const totalCharge = showHandlingFeeSeparately
    ? rate?.shippingCharge
    : rate?.total_charge;
  return money(totalCharge, rateCurrency(rate, fallback));
};
