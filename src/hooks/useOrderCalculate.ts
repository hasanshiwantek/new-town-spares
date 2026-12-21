import { totalsFromExact, type OrderTotals } from "@/hooks/useFormatPrice";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import axiosInstance from "@/lib/axiosInstance";
import { money } from "@/lib/money";
import { removeCoupon } from "@/redux/slices/couponSlice";
import { RootState } from "@/redux/store";
import { errorMessage } from "@/utils/message";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const DEBOUNCE_MS = 300;

// Coupons work only in the currency they were created in. A coupon used in
// another currency (e.g. applied in GBP, then the shopper switched to USD)
// comes back as 422 "This coupon can only be used for orders in USD."
// Any coupon error from order-calculate (wrong currency, no longer valid for
// this address / shipping method, expired…) means the coupon is dropped: a
// client error (4xx) whose message or field errors are about the coupon, or
// a 200 with status false whose message is.
const isCouponRejection = (err: any) => {
  const res = err?.response;
  if (!res) return /coupon/i.test(String(err?.message ?? ""));
  if (res.status < 400 || res.status >= 500) return false;
  const data = res.data ?? {};
  return (
    /coupon/i.test(String(data.message ?? "")) ||
    Object.keys(data.errors ?? {}).some((k) => /coupon/i.test(k))
  );
};

// The message to show for a coupon error
const couponErrorMessage = (err: any) => {
  const data = err?.response?.data ?? {};
  const fieldError = Object.entries(data.errors ?? {}).find(([k]) =>
    /coupon/i.test(k),
  )?.[1];
  return (
    data.message ||
    (Array.isArray(fieldError) ? fieldError[0] : fieldError) ||
    err?.message ||
    "This coupon can't be used for this order and was removed."
  );
};

export type CalculateDestination = {
  country_code?: string;
  state?: string;
  city?: string;
  postal_code?: string;
};

export type CalculateInput = {
  // The currency the shopper selected (sent as selectedCurrency.id). For a
  // display-only one the backend prices and charges the store default.
  currency: string;
  cart: { id?: string | number; quantity?: number }[];
  shippingRate: any | null;
  destination: CalculateDestination;
  coupon: { id?: number; couponCode?: string } | null;
  manualDiscountUsd: number;
};

type QuoteCurrency = {
  id: number;
  code: string;
  name?: string;
  symbol?: string;
  exchangeRate: number | string;
};

type CalculateResponse = {
  amount: number; // charged total, minor units of `currency`
  amountDecimal?: number | string; // the same total, not rounded
  // The currency that will be charged (the store default for a display-only
  // selection); every amount in the response is in it
  currency: QuoteCurrency;
  // The currency the shopper selected (newer backends only)
  displayCurrency?: QuoteCurrency;
  // true = shopper sees displayCurrency but pays in currency
  isDisplayOnlyCurrency?: boolean;
  // Display-only: the total and shipping in displayCurrency, as the order
  // records them (displayTotalAmount / displayShippingCost on the order)
  displayAmountDecimal?: number | string;
  displayShippingCost?: number | string;
  coupon?: { id?: number; couponCode?: string; discountAmount?: number } | null;
  manualDiscount?: number;
  convertedManualDiscount?: number;
  convertedCouponDiscount?: number;
  shippingCost?: number;
  convertedTax?: number;
  matchedRate?: any;
  items?: { productId: number; quantity: number; lineTotal: number }[];
  stockWarnings?: StockWarning[];
  addressWarnings?: string[];
};

// More ordered than in stock. isBlocking: the order can't go through as is
// (backorders not allowed); otherwise the shopper is only told.
export type StockWarning = {
  productId: number;
  sku?: string;
  name?: string;
  requestedQuantity?: number;
  availableQuantity?: number;
  backorderQuantity?: number;
  isBlocking: boolean;
  message: string;
};

export type OrderQuote = {
  totals: OrderTotals; // in chargeCurrency
  // Display-only currency: the same order in displayCurrency, for showing
  // (null when it is charged in the currency shown, or the backend doesn't
  // send display amounts)
  displayTotals: OrderTotals | null;
  chargeCurrency: string;
  displayCurrency: string;
  isDisplayOnly: boolean;
  matchedRate: any | null;
  // Stock and address checks of this quote (empty when all is fine)
  stockWarnings: StockWarning[];
  addressWarnings: string[];
  raw: CalculateResponse;
};

// The order-calculate request. place-order sends the same fields, so the
// order records exactly what was priced.
export const buildCalculateRequest = (
  input: CalculateInput,
  currencyPayload: { id?: number; exchangeRate?: string } | null,
) => ({
  isMultiAddress: false,
  selectedCurrency: {
    id: currencyPayload?.id,
    exchangeRate: currencyPayload?.exchangeRate,
  },
  method_id: input.shippingRate?.method_id,
  service_type: input.shippingRate?.service_type,
  destination: input.destination,
  coupon: input.coupon?.couponCode
    ? { id: input.coupon.id, couponCode: input.coupon.couponCode }
    : null,
  manualDiscount: input.manualDiscountUsd,
  products: input.cart.map((item) => ({
    product_id: Number(item.id),
    quantity: item.quantity || 1,
  })),
});

// Display-only currency: the order in the currency shown. The total and
// shipping are the backend's (displayAmountDecimal / displayShippingCost);
// lines, discounts and tax have no display fields, so they're the charged
// amounts at the quote's rates (displayCurrency ÷ currency exchangeRate).
const toDisplayTotals = (
  data: CalculateResponse,
  charged: {
    lines: number[];
    couponDiscount: number;
    manualDiscount: number;
    shipping: number;
    handling: number | null;
    tax: number;
  },
): OrderTotals | null => {
  const total = Number(data.displayAmountDecimal);
  if (
    !data.isDisplayOnlyCurrency ||
    !data.displayCurrency?.code ||
    data.displayAmountDecimal == null ||
    !Number.isFinite(total)
  )
    return null;
  const chargedRate = Number(data.currency.exchangeRate) || 0;
  const shownRate = Number(data.displayCurrency.exchangeRate) || 0;
  if (!chargedRate || !shownRate) return null;
  const factor = shownRate / chargedRate;
  const code = data.displayCurrency.code.toUpperCase();
  const shipping =
    data.displayShippingCost != null
      ? Number(data.displayShippingCost) || 0
      : charged.shipping * factor;

  return totalsFromExact(
    code,
    {
      lines: charged.lines.map((l) => l * factor),
      couponDiscount: charged.couponDiscount * factor,
      manualDiscount: charged.manualDiscount * factor,
      shipping,
      handling: charged.handling == null ? null : charged.handling * factor,
      tax: charged.tax * factor,
    },
    money(total, code).minor,
    total,
  );
};

const toQuote = (
  data: CalculateResponse,
  cart: CalculateInput["cart"],
): OrderQuote => {
  const currency = data.currency.code.toUpperCase();
  const rate = Number(data.currency.exchangeRate) || 0;

  // Lines, discounts and shipping as the backend sends them (exact, shown
  // with the dashboard's decimal places). The charged total is its `amount`;
  // the total shown is its unrounded `amountDecimal`.
  const exactTotal = Number(data.amountDecimal);
  const lines = cart.map((item) => {
    const line = data.items?.find(
      (i) => String(i.productId) === String(item.id),
    );
    return Number(line?.lineTotal) || 0;
  });
  const amounts = {
    lines,
    couponDiscount: Number(data.convertedCouponDiscount) || 0,
    manualDiscount:
      Number(
        data.convertedManualDiscount ?? (data.manualDiscount ?? 0) * rate,
      ) || 0,
    shipping: data?.matchedRate?.showHandlingFeeSeparately
      ? Number(data?.matchedRate?.shippingCharge)
      : Number(data.shippingCost) || 0,
    handling: data.matchedRate?.showHandlingFeeSeparately
      ? Number(data.matchedRate.handlingFee) || 0
      : null,
    tax: Number(data.convertedTax) || 0,
  };

  return {
    totals: totalsFromExact(
      currency,
      amounts,
      Number(data.amount) || 0,
      data.amountDecimal != null && Number.isFinite(exactTotal)
        ? exactTotal
        : undefined,
    ),
    displayTotals: toDisplayTotals(data, amounts),
    chargeCurrency: currency,
    displayCurrency: (data.displayCurrency?.code ?? currency).toUpperCase(),
    isDisplayOnly: data.isDisplayOnlyCurrency === true,
    matchedRate: data.matchedRate ?? null,
    stockWarnings: Array.isArray(data.stockWarnings)
      ? data.stockWarnings.filter((w) => w && w.message)
      : [],
    addressWarnings: Array.isArray(data.addressWarnings)
      ? data.addressWarnings.filter(
          (w): w is string => typeof w === "string" && !!w.trim(),
        )
      : [],
    raw: data,
  };
};

export function useOrderCalculate(input: CalculateInput, enabled = true) {
  const dispatch = useAppDispatch();
  const currencies = useAppSelector(
    (state: RootState) => state.currency.currencies,
  );
  const currencyPayload = useMemo(() => {
    const c = currencies.find((x) => x.code === input.currency);
    return c
      ? { id: c.payload.id, exchangeRate: c.payload.exchangeRate }
      : null;
  }, [currencies, input.currency]);

  const [quote, setQuote] = useState<OrderQuote | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const calculate = useCallback(
    async (next: CalculateInput, signal?: AbortSignal) => {
      const res = await axiosInstance.post(
        "web/orders/order-calculate",
        buildCalculateRequest(next, currencyPayload),
        { signal },
      );
      if (!res.data?.status || !res.data?.data) {
        throw new Error(res.data?.message || "Couldn't calculate the total.");
      }
      return toQuote(res.data.data, next.cart);
    },
    [currencyPayload],
  );

  const key = JSON.stringify(buildCalculateRequest(input, currencyPayload));
  const latest = useRef(input);
  const droppedCoupon = useRef<string | null>(null);
  latest.current = input;

  useEffect(() => {
    if (!input.cart.length || !currencyPayload) {
      setQuote(null);
      setLoading(false);
      return;
    }
    // Paused (e.g. waiting for the saved shipping rate): keep the last quote
    // on screen until the inputs are ready
    if (!enabled) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const next = await calculate(latest.current, controller.signal);
        if (controller.signal.aborted) return;
        droppedCoupon.current = null;
        setQuote(next);
        setLoading(false);
      } catch (err: any) {
        if (controller.signal.aborted) return;
        // The applied coupon doesn't work in this currency: drop it and say
        // why; the order is re-priced without it (keep the last quote and
        // the spinner until then)
        const coupon = latest.current.coupon?.couponCode;
        // (once per coupon: if removing it failed, show the error as usual)
        if (
          coupon &&
          droppedCoupon.current !== coupon &&
          isCouponRejection(err)
        ) {
          droppedCoupon.current = coupon;
          errorMessage(couponErrorMessage(err));
          dispatch(removeCoupon());
          return;
        }
        setQuote(null);
        setError(
          err?.response?.data?.message ||
            err?.message ||
            "Couldn't calculate the total.",
        );
        setLoading(false);
      }
    }, DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [key, enabled, calculate]);

  // Why payment is blocked, for the shopper; null when the quote is ready
  const notReadyMessage = !enabled
    ? null
    : loading
      ? "Updating your order total…"
      : error
        ? `${error} Please try again.`
        : !quote
          ? "Calculating your order total…"
          : null;

  return { quote, loading, error, notReadyMessage, calculate };
}
