import { totalsFromExact, type OrderTotals } from "@/hooks/useFormatPrice";
import { useAppSelector } from "@/hooks/useReduxHooks";
import axiosInstance from "@/lib/axiosInstance";
import { RootState } from "@/redux/store";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const DEBOUNCE_MS = 300;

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
  coupon?: { id?: number; couponCode?: string; discountAmount?: number } | null;
  manualDiscount?: number;
  convertedManualDiscount?: number;
  convertedCouponDiscount?: number;
  shippingCost?: number;
  convertedTax?: number;
  matchedRate?: any;
  items?: { productId: number; quantity: number; lineTotal: number }[];
};

export type OrderQuote = {
  totals: OrderTotals; // in chargeCurrency
  chargeCurrency: string;
  displayCurrency: string;
  isDisplayOnly: boolean;
  matchedRate: any | null;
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

  return {
    totals: totalsFromExact(
      currency,
      {
        lines,
        couponDiscount: Number(data.convertedCouponDiscount) || 0,
        manualDiscount:
          Number(
            data.convertedManualDiscount ?? (data.manualDiscount ?? 0) * rate,
          ) || 0,
        shipping: Number(data.shippingCost) || 0,
        tax: Number(data.convertedTax) || 0,
      },
      Number(data.amount) || 0,
      data.amountDecimal != null && Number.isFinite(exactTotal)
        ? exactTotal
        : undefined,
    ),
    chargeCurrency: currency,
    displayCurrency: (data.displayCurrency?.code ?? currency).toUpperCase(),
    isDisplayOnly: data.isDisplayOnlyCurrency === true,
    matchedRate: data.matchedRate ?? null,
    raw: data,
  };
};

export function useOrderCalculate(input: CalculateInput, enabled = true) {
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
        setQuote(next);
        setLoading(false);
      } catch (err: any) {
        if (controller.signal.aborted) return;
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
