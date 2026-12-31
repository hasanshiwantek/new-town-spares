import { useAppSelector } from "@/hooks/useReduxHooks";
import {
  Exact,
  Money,
  RateLookup,
  convert,
  convertExact,
  formatExact,
  money,
  rateMoney,
  roundUnitPrice,
  toMajor,
} from "@/lib/money";
import { RootState } from "@/redux/store";
import { useCallback, useMemo } from "react";

// Selected currency, the store default (base) currency and the
// base → currency rate lookup. `ready` is false while the selected currency's
// rate is loading or failed to load: a missing rate must never be treated as
// 1, or amounts are shown/charged at base-currency values.
function useRates() {
  const {
    selectedCurrency,
    baseCurrency,
    currencies,
    status,
    selectedCurrencyPayload,
  } = useAppSelector((state: RootState) => state.currency);

  const rateOf: RateLookup = useCallback(
    (c: string) =>
      currencies.find((x) => x.code === c)?.rate ??
      (c === baseCurrency ? 1 : null),
    [currencies, baseCurrency],
  );

  // Display-only: shown to the shopper, but checkout charges the default
  const isDisplayOnly =
    currencies.find((c) => c.code === selectedCurrency)?.isDisplayOnly ??
    selectedCurrencyPayload?.isDisplayOnly === true;

  return {
    selectedCurrency,
    baseCurrency,
    isDisplayOnly,
    selectedCurrencyPayload: {
      id: selectedCurrencyPayload?.id,
      exchangeRate: selectedCurrencyPayload?.exchangeRate,
    },
    rateOf,
    status,
    ready: !!rateOf(selectedCurrency),
  };
}

// The store default currency: product prices, discounts and frontend-built
// shipping rates are in it
export function useBaseCurrency() {
  return useAppSelector((state: RootState) => state.currency.baseCurrency);
}

// Money in the shopper's display currency. Until the selected currency's rate
// has loaded, everything is shown in the store default rather than mislabelled.
export function useMoney() {
  const { selectedCurrency, baseCurrency, rateOf, ready } = useRates();
  const display = ready ? selectedCurrency : baseCurrency;

  // Any Money → display currency (null if a rate is missing)
  const toDisplay = useCallback(
    (m: Money) => convert(m, display, rateOf),
    [display, rateOf],
  );

  // A shipping rate as Money in its own currency. Untagged (older saved)
  // rates were quoted in the selected currency.
  const ofRate = useCallback(
    (rate: any) => rateMoney(rate, selectedCurrency),
    [selectedCurrency],
  );

  // Any Money → store default currency major units, for the backend fields
  // that are in the default currency
  const toBase = useCallback(
    (m: Money) => {
      const base = convert(m, baseCurrency, rateOf);
      return base ? toMajor(base) : 0;
    },
    [baseCurrency, rateOf],
  );

  // Any amount → display currency at full precision, for showing prices
  // (null if a rate is missing)
  const toDisplayExact = useCallback(
    (amount: number | string | null | undefined, from = baseCurrency) =>
      convertExact(amount, from, display, rateOf),
    [display, baseCurrency, rateOf],
  );

  return {
    display,
    baseCurrency,
    rateOf,
    toDisplay,
    toDisplayExact,
    ofRate,
    toBase,
  };
}

// All product/order prices in the app are stored in the store default
// currency. Returns a formatter that converts such an amount to the display
// currency, shown with the dashboard's decimal places (not rounded to the penny).
export function useFormatPrice() {
  const { toDisplayExact, baseCurrency } = useMoney();

  return useCallback(
    (baseAmount: number | string | null | undefined) =>
      formatExact(
        toDisplayExact(baseAmount) ?? {
          amount: Number(baseAmount || 0),
          currency: baseCurrency,
        },
      ),
    [toDisplayExact, baseCurrency],
  );
}

// Formats a cart line (default-currency unit price × qty) the same way as the
// order totals: the converted unit price, rounded, × qty.
export function useFormatLine() {
  const { toDisplayExact, baseCurrency } = useMoney();

  return useCallback(
    (
      unitBase: number | string | null | undefined,
      qty: number,
      // The line as the API priced it, in the base currency. In another
      // currency the backend rounds the converted unit price first, as below.
      lineTotal?: number | string | null,
    ) => {
      const unit = toDisplayExact(unitBase) ?? {
        amount: Number(unitBase || 0),
        currency: baseCurrency,
      };
      if (lineTotal != null && unit.currency === baseCurrency)
        return formatExact({ ...unit, amount: Number(lineTotal) || 0 });
      return formatExact({
        ...unit,
        amount: roundUnitPrice(unit.amount, unit.currency) * (qty || 1),
      });
    },
    [toDisplayExact, baseCurrency],
  );
}

// Formats a shipping rate in the display currency, whatever currency it was
// quoted in (API rates: selected currency; frontend-built rates: default).
export function useFormatRate() {
  const { toDisplayExact, ofRate } = useMoney();

  return useCallback(
    (rate: any) => {
      const m = ofRate(rate);
      return formatExact(
        toDisplayExact(toMajor(m), m.currency) ?? {
          amount: toMajor(m),
          currency: m.currency,
        },
      );
    },
    [toDisplayExact, ofRate],
  );
}

// A shipping rate as `web/cart/add/shipping-by-rate` saves it: the amount in
// the selected currency, whatever currency it was quoted in (fixed/free/flat
// rates are built in the store default currency)
export function useCartRate() {
  const { toDisplay, ofRate } = useMoney();

  return useCallback(
    (rate: any) => {
      const m = ofRate(rate);
      const selected = toDisplay(m) ?? m;
      return {
        method_id: rate?.method_id,
        service_type: rate?.service_type,
        method_type: rate?.method_type,
        total_charge: toMajor(selected).toFixed(2),
        currency: selected.currency,
        handlingFee: rate?.handlingFee,
        showHandlingFeeSeparately: rate?.showHandlingFeeSeparately,
      };
    },
    [toDisplay, ofRate],
  );
}

// Each amount as charged (Money: whole minor units, for payloads), plus
// `exact`: the same amounts at full precision, as the summary shows them.
// `total` is the exact amounts added up, then rounded once to the minor unit.
export type OrderTotals = {
  currency: string;
  lines: Money[]; // one per cart line, in cart order
  subtotal: Money;
  manualDiscount: Money;
  couponDiscount: Money;
  discount: Money;
  shipping: Money;
  tax: Money;
  total: Money;
  exact: {
    lines: Exact[];
    subtotal: Exact;
    manualDiscount: Exact;
    couponDiscount: Exact;
    discount: Exact;
    shipping: Exact;
    handling: Exact | null;
    tax: Exact;
    storeCredit: Exact | null; // what store credit pays; null when none is used
    total: Exact; // not rounded to the minor unit, for display
  };
};

// Builds OrderTotals from exact major-unit amounts in `currency`
export const totalsFromExact = (
  currency: string,
  a: {
    lines: number[];
    manualDiscount: number;
    couponDiscount: number;
    shipping: number;
    handling?: number | null; // display only, not part of the total
    tax: number;
    storeCredit?: number; // already off the backend's totals below
  },
  // The charged total when the backend already worked it out
  totalMinor?: number,
  // The backend's unrounded total (order-calculate `amountDecimal`), shown
  totalExact?: number,
): OrderTotals => {
  const exact = (amount: number): Exact => ({ amount, currency });
  const subtotal = a.lines.reduce((s, l) => s + l, 0);
  const discount = a.manualDiscount + a.couponDiscount;
  const storeCredit = a.storeCredit ?? 0;
  const total = Math.max(
    subtotal - discount + a.shipping + a.tax - storeCredit,
    0,
  );

  return {
    currency,
    lines: a.lines.map((l) => money(l, currency)),
    subtotal: money(subtotal, currency),
    manualDiscount: money(a.manualDiscount, currency),
    couponDiscount: money(a.couponDiscount, currency),
    discount: money(discount, currency),
    shipping: money(a.shipping, currency),
    tax: money(a.tax, currency),
    total:
      totalMinor === undefined
        ? money(total, currency)
        : { minor: Math.round(totalMinor), currency },
    exact: {
      lines: a.lines.map(exact),
      subtotal: exact(subtotal),
      manualDiscount: exact(a.manualDiscount),
      couponDiscount: exact(a.couponDiscount),
      discount: exact(discount),
      shipping: exact(a.shipping),
      handling: a.handling == null ? null : exact(a.handling),
      tax: exact(a.tax),
      storeCredit: storeCredit > 0 ? exact(storeCredit) : null,
      total:
        totalExact !== undefined
          ? exact(totalExact)
          : totalMinor === undefined
            ? exact(total)
            : exact(toMajor({ minor: Math.round(totalMinor), currency })),
    },
  };
};

// Cart prices, discounts and tax are in the store default currency
type OrderTotalsInput = {
  cart: { price?: unknown; quantity?: unknown }[];
  manualDiscountUsd?: number;
  couponDiscountUsd?: number;
  shippingRates: any[]; // the selected rate(s); several for multi-address
  taxUsd?: number;
};

// Builds the order summary in one currency, the way the backend does
// (order-calculate): unit prices rounded once converted, the other amounts at
// full precision, then the total rounded once to the minor unit.
const buildTotals = (
  input: OrderTotalsInput,
  currency: string,
  base: string,
  conv: (amount: unknown, from: string) => number | null,
  ofRate: (rate: any) => Money,
): OrderTotals | null => {
  const lines: number[] = [];
  for (const item of input.cart) {
    // Matches the line shown (useFormatLine)
    const unitPrice = conv(Number(item.price) || 0, base);
    if (unitPrice === null) return null;
    lines.push(
      roundUnitPrice(unitPrice, currency) * (Number(item.quantity) || 1),
    );
  }
  const manual = conv(input.manualDiscountUsd, base);
  const coupon = conv(input.couponDiscountUsd, base);
  const tax = conv(input.taxUsd, base);
  const shippingParts = input.shippingRates.map((r) => {
    const m = ofRate(r);
    return conv(toMajor(m), m.currency);
  });
  if (
    manual === null ||
    coupon === null ||
    tax === null ||
    shippingParts.some((p) => p === null)
  )
    return null;

  return totalsFromExact(currency, {
    lines,
    manualDiscount: manual,
    couponDiscount: coupon,
    shipping: (shippingParts as number[]).reduce((s, p) => s + p, 0),
    tax,
  });
};

// Order totals for display, plus the same totals in the currency Stripe
// charges in (identical when charging in the selected currency).
// `display` / `charge` are null while a needed exchange rate is missing.
export function useOrderTotals(input: OrderTotalsInput) {
  const { display, baseCurrency, rateOf, ofRate } = useMoney();
  const { currency: chargeCurrency } = useChargeCurrency();

  return useMemo(() => {
    const build = (currency: string) =>
      buildTotals(
        input,
        currency,
        baseCurrency,
        (amount, from) =>
          convertExact(amount as number, from, currency, rateOf)?.amount ??
          null,
        ofRate,
      );
    const displayTotals = build(display);
    const chargeTotals =
      chargeCurrency === display ? displayTotals : build(chargeCurrency);
    return { display: displayTotals, charge: chargeTotals };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    display,
    chargeCurrency,
    baseCurrency,
    rateOf,
    ofRate,
    input.cart,
    input.manualDiscountUsd,
    input.couponDiscountUsd,
    input.taxUsd,
    input.shippingRates,
  ]);
}

// Currency Stripe charges in (also the currency the order is placed in), and
// converters into it. The selected currency when it is transactional; the
// store default when it is display-only (as the backend charges it).
// Both converters return 0 if a rate is missing, so payment must be blocked
// while `notReadyMessage` is set: until the currencies have loaded (the
// default currency may still replace the selected one) and the charge
// currency's rate is known.
export function useChargeCurrency() {
  const {
    selectedCurrency,
    baseCurrency,
    isDisplayOnly,
    rateOf,
    status,
    selectedCurrencyPayload,
  } = useRates();
  const currency = isDisplayOnly ? baseCurrency : selectedCurrency;
  const ready = status === "succeeded" && !!rateOf(currency);
  // Why payment is blocked, for the shopper; null when ready
  const notReadyMessage = ready
    ? null
    : status === "failed"
      ? "We couldn't load exchange rates. Please refresh the page to pay."
      : status === "succeeded"
        ? `${currency} isn't available right now. Please choose another currency.`
        : "Loading exchange rates…";

  // Any Money → Stripe minor units of the charge currency
  const toChargeMinor = useCallback(
    (m: Money) => convert(m, currency, rateOf)?.minor ?? 0,
    [currency, rateOf],
  );

  // Any Money → major units of the charge currency, for the order payload
  const toChargeMajor = useCallback(
    (m: Money) => {
      const charged = convert(m, currency, rateOf);
      return charged ? toMajor(charged) : 0;
    },
    [currency, rateOf],
  );

  return {
    currency,
    // true when the shopper sees one currency but pays in the default
    isDisplayOnly: isDisplayOnly && currency !== selectedCurrency,
    selectedCurrency,
    notReadyMessage,
    toChargeMinor,
    toChargeMajor,
    selectedCurrencyPayload,
  };
}
