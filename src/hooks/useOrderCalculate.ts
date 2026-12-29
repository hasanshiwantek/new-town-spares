import { totalsFromExact, type OrderTotals } from "@/hooks/useFormatPrice";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import axiosInstance from "@/lib/axiosInstance";
import { money } from "@/lib/money";
import type { DraftCustomItem } from "@/redux/slices/cartsSlice";
import { removeCoupon } from "@/redux/slices/couponSlice";
import { RootState } from "@/redux/store";
import { errorMessage } from "@/utils/message";
import type { StockPosition } from "@/utils/stock";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { HttpStatusEnum } from "@/const/httpStatus";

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
  if (
    res.status < HttpStatusEnum.BAD_REQUEST ||
    res.status >= HttpStatusEnum.INTERNAL_SERVER_ERROR
  )
    return false;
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

// One shipping address of a multi-address checkout: its items, its own rate
// and where it ships (each address is priced on its own)
export type CalculateMultiDestination = {
  products: { id?: string | number; quantity?: number }[];
  shippingRate: any | null;
  destination: CalculateDestination;
};

// Multi-address store destinations → order-calculate destinations: each
// address's items (from its allocated `${productId}-${n}` slots), the rate
// picked for it (from that address's own quote) and where it ships. Used by
// the cart and checkout so both send the same destinations[].
export const toCalculateDestinations = (
  destinations: Array<{
    id: string;
    address: {
      country?: string;
      state?: string;
      city?: string;
      zip?: string;
    } | null;
    allocatedItems?: string[];
    selectedShippingMethod?: string;
  }>,
  destShippingRates: Record<string, any[]>,
): {
  products: { id: string; quantity: number }[];
  shippingRate: any | null;
  destination: CalculateDestination;
}[] =>
  destinations.map((dest) => {
    const qty: Record<string, number> = {};
    dest.allocatedItems?.forEach((slot) => {
      const id = slot.split("-")[0];
      qty[id] = (qty[id] || 0) + 1;
    });
    const rate =
      (destShippingRates[dest.id] || []).find(
        (r: any) => r.service_type === dest.selectedShippingMethod,
      ) ?? null;
    return {
      products: Object.entries(qty).map(([id, quantity]) => ({
        id,
        quantity,
      })),
      shippingRate: dest.selectedShippingMethod ? rate : null,
      destination: {
        country_code: dest.address?.country || undefined,
        state: dest.address?.state || undefined,
        city: dest.address?.city?.trim() || undefined,
        postal_code: dest.address?.zip?.trim() || undefined,
      },
    };
  });

export type CalculateInput = {
  // The currency the shopper selected (sent as selectedCurrency.id). For a
  // display-only one the backend prices and charges the store default.
  currency: string;
  cart: { id?: string | number; quantity?: number }[];
  shippingRate: any | null;
  destination: CalculateDestination;
  coupon: { id?: number; couponCode?: string } | null;
  manualDiscountUsd: number;
  // Multi-address checkout: one entry per address. The request is then
  // isMultiAddress: true + destinations[], and `amount` is the one charge for
  // every address.
  destinations?: CalculateMultiDestination[];
  draftCustomItems?: DraftCustomItem[];
  // Pay with the customer's store credit (checkout's payment step only). Left
  // out of the request when undefined: guests, the cart, earlier steps.
  useStoreCredit?: boolean;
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
  // What store credit can pay of this order (0 for guests, and in a currency
  // it doesn't work in), and what it does pay (already taken off `amount` /
  // `amountDecimal`), in `currency`
  storeCreditAvailable?: number | string;
  storeCreditAmount?: number | string;
  // Display-only: storeCreditAmount in displayCurrency
  displayStoreCreditAmount?: number | string | null;
  // The customer's whole balance, in storeCreditCurrencyCode (the store
  // default), whatever currency the order is in
  storeCreditBalance?: number | string | null;
  storeCreditCurrencyCode?: string | null;
  items?: {
    productId: number | null;
    quantity: number;
    lineTotal: number;
    // A draft's custom product (productId is null)
    isCustom?: boolean;
    orderItemId?: number;
  }[];
  stockWarnings?: StockWarning[];
  addressWarnings?: string[];
  stockPositions?: QuoteStockPosition[];
  // When backordered items ship; null when nothing is backordered
  shippingExpectationMessage?: string | null;
};

// How a priced line is filled from stock
export type QuoteStockPosition = StockPosition & {
  productId: number;
  quantity: number;
};

// More ordered than in stock. isBlocking: the order can't go through as is
// (backorders not allowed); otherwise the shopper is only told.
export type StockWarning = {
  productId: number;
  sku?: string;
  name?: string;
  requestedQuantity?: number;
  availableQuantity?: number;
  // null = unlimited
  availableQuantityForBackorder?: number | null;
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
  // In chargeCurrency; 0 for guests / when no credit is used
  storeCreditAvailable: number;
  storeCreditAmount: number;
  // The customer's whole balance and its currency
  storeCreditBalance: number;
  storeCreditCurrency: string | null;
  matchedRate: any | null;
  // Stock and address checks of this quote (empty when all is fine)
  stockWarnings: StockWarning[];
  addressWarnings: string[];
  stockPositions: QuoteStockPosition[];
  shippingExpectationMessage: string | null;
  raw: CalculateResponse;
};

// The order-calculate request. place-order sends the same fields, so the
// order records exactly what was priced.
export const buildCalculateRequest = (
  input: CalculateInput,
  currencyPayload: { id?: number; exchangeRate?: string } | null,
) =>
  input.destinations?.length
    ? buildMultiCalculateRequest(input, currencyPayload)
    : buildSingleCalculateRequest(input, currencyPayload);

const storeCreditField = (input: CalculateInput) =>
  input.useStoreCredit === undefined
    ? {}
    : { useStoreCredit: input.useStoreCredit };

// Multi-address: isMultiAddress + destinations[] (guide §3.1). Each address
// carries its products, its rate and its destination, in the same fields
// the single-address request uses (and the place-order destination's
// address / shippingMethod fields).
const buildMultiCalculateRequest = (
  input: CalculateInput,
  currencyPayload: { id?: number; exchangeRate?: string } | null,
) => ({
  isMultiAddress: true,
  ...storeCreditField(input),
  selectedCurrency: {
    id: currencyPayload?.id,
    exchangeRate: currencyPayload?.exchangeRate,
  },
  coupon: input.coupon?.couponCode
    ? { id: input.coupon.id, couponCode: input.coupon.couponCode }
    : null,
  manualDiscount: input.manualDiscountUsd,
  products: input.cart.map((item) => ({
    product_id: Number(item.id),
    quantity: item.quantity || 1,
  })),
  destinations: (input.destinations ?? []).map((d) => ({
    products: d.products.map((item) => ({
      product_id: Number(item.id),
      quantity: item.quantity || 1,
    })),
    method_id: d.shippingRate?.method_id,
    service_type: d.shippingRate?.service_type,
    shippingMethod: d.shippingRate?.service_type,
    destination: d.destination,
    country: d.destination.country_code,
    state: d.destination.state,
    city: d.destination.city,
    zip: d.destination.postal_code,
  })),
});

export const buildSingleCalculateRequest = (
  input: CalculateInput,
  currencyPayload: { id?: number; exchangeRate?: string } | null,
) => ({
  isMultiAddress: false,
  ...storeCreditField(input),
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
    storeCredit: number;
  },
): OrderTotals | null => {
  const displayAmount = Number(data.displayAmountDecimal);
  if (
    !data.isDisplayOnlyCurrency ||
    !data.displayCurrency?.code ||
    data.displayAmountDecimal == null ||
    !Number.isFinite(displayAmount)
  )
    return null;
  const chargedRate = Number(data.currency.exchangeRate) || 0;
  const shownRate = Number(data.displayCurrency.exchangeRate) || 0;
  if (!chargedRate || !shownRate) return null;
  const factor = shownRate / chargedRate;
  // With store credit, from the charged total: only `amountDecimal` is known
  // to have the credit taken off
  const total =
    charged.storeCredit > 0 && data.amountDecimal != null
      ? (Number(data.amountDecimal) || 0) * factor
      : displayAmount;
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
      storeCredit:
        charged.storeCredit > 0 && data.displayStoreCreditAmount != null
          ? Number(data.displayStoreCreditAmount) || 0
          : charged.storeCredit * factor,
    },
    money(total, code).minor,
    total,
  );
};

// A rate's shipping and handling as shown: with showHandlingFeeSeparately,
// shipping is its shippingCharge and the handling fee its own line;
// otherwise the whole charge is shipping
const rateParts = (r: any) => {
  const total = Number(r?.total_charge ?? r?.totalCharge) || 0;
  if (!r?.showHandlingFeeSeparately) return { shipping: total, handling: 0 };
  const handling = Number(r?.handlingFee) || 0;
  const shipping =
    r?.shippingCharge != null
      ? Number(r.shippingCharge) || 0
      : total - handling;
  return { shipping, handling };
};

// Shipping and handling of the quote. Single address: the backend's
// matchedRate. Multi-address: one rate per address, added up: the
// backend's per-address matched rates when it sends them, else the rates
// picked at checkout (only when quoted in the charge currency, so the
// amounts are comparable). null: no split, use shippingCost as is.
const shippingSplit = (
  data: CalculateResponse,
  input: CalculateInput,
  currency: string,
): { shipping: number; handling: number | null } | null => {
  // Single address: one matchedRate object
  if (data.matchedRate && !Array.isArray(data.matchedRate)) {
    const parts = rateParts(data.matchedRate);
    return data.matchedRate.showHandlingFeeSeparately
      ? { shipping: parts.shipping, handling: parts.handling }
      : null;
  }

  // Multi-address: matchedRate is an array, one rate per address
  const fromBackend: any[] | null = Array.isArray(data.matchedRate)
    ? data.matchedRate
    : Array.isArray((data as any).matchedRates)
      ? (data as any).matchedRates
      : Array.isArray((data as any).destinations)
        ? (data as any).destinations.map((d: any) => d?.matchedRate ?? null)
        : null;
  if (!fromBackend && !input.destinations?.length) return null;
  const picked = (input.destinations ?? []).map((d) => d.shippingRate);
  const rates: any[] =
    fromBackend && fromBackend.length && fromBackend.every(Boolean)
      ? fromBackend
      : picked.every(
            (r) =>
              r && String(r.currency ?? currency).toUpperCase() === currency,
          )
        ? picked
        : [];
  if (!rates.length || !rates.some((r) => r?.showHandlingFeeSeparately))
    return null;

  return rates.reduce(
    (sum, r) => {
      const parts = rateParts(r);
      return {
        shipping: sum.shipping + parts.shipping,
        handling: (sum.handling ?? 0) + parts.handling,
      };
    },
    { shipping: 0, handling: 0 as number | null },
  );
};

const toQuote = (
  data: CalculateResponse,
  input: CalculateInput,
): OrderQuote => {
  const cart = input.cart;
  const currency = data.currency.code.toUpperCase();
  const rate = Number(data.currency.exchangeRate) || 0;

  // Lines, discounts and shipping as the backend sends them (exact, shown
  // with the dashboard's decimal places). The charged total is its `amount`;
  // the total shown is its unrounded `amountDecimal`.
  const exactTotal = Number(data.amountDecimal);
  // Multi-address: a product sent to several addresses comes back as one
  // line per address, so all of its lines are added up (taking only the
  // first counted 1 of 2 units)
  const cartLines = cart.map((item) =>
    (data.items ?? [])
      .filter((i) => !i.isCustom && String(i.productId) === String(item.id))
      .reduce((sum, i) => sum + (Number(i.lineTotal) || 0), 0),
  );
  // A draft's custom products come after the cart's lines, in the order
  // cart/list lists them, so the subtotal includes them. Matched by order
  // line, else by position; without a backend line, their own total
  // (in the store default) at the quote's rate.
  const customLines = (data.items ?? []).filter((i) => i.isCustom);
  const draftLines = input?.draftCustomItems?.map((item, index) => {
    const line =
      customLines.find(
        (i) =>
          i.orderItemId != null &&
          String(i.orderItemId) === String(item.orderItemId),
      ) ?? customLines[index];
    return line
      ? Number(line.lineTotal) || 0
      : (Number(item.lineTotal) || 0) * rate;
  });
  // (multi-address: a product sent to several addresses has a line per
  // address, so its lines are added up)
  const lines = [...cartLines, ...(draftLines ?? [])];
  const split = shippingSplit(data, input, currency);
  const amounts = {
    lines,
    couponDiscount: Number(data.convertedCouponDiscount) || 0,
    manualDiscount:
      Number(
        data.convertedManualDiscount ?? (data.manualDiscount ?? 0) * rate,
      ) || 0,
    shipping: split ? split.shipping : Number(data.shippingCost) || 0,
    handling: split ? split.handling : null,
    tax: Number(data.convertedTax) || 0,
    storeCredit: Number(data.storeCreditAmount) || 0,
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
    storeCreditAvailable: Number(data.storeCreditAvailable) || 0,
    storeCreditAmount: amounts.storeCredit,
    storeCreditBalance: Number(data.storeCreditBalance) || 0,
    storeCreditCurrency: data.storeCreditCurrencyCode?.toUpperCase() || null,
    matchedRate: data.matchedRate ?? null,
    stockWarnings: Array.isArray(data.stockWarnings)
      ? data.stockWarnings.filter((w) => w && w.message)
      : [],
    addressWarnings: Array.isArray(data.addressWarnings)
      ? data.addressWarnings.filter(
          (w): w is string => typeof w === "string" && !!w.trim(),
        )
      : [],
    stockPositions: Array.isArray(data.stockPositions)
      ? data.stockPositions
      : [],
    shippingExpectationMessage: data.shippingExpectationMessage || null,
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
  // Prices the same order again, e.g. after place-order refused its total
  const [attempt, setAttempt] = useState(0);
  const recalculate = useCallback(() => setAttempt((n) => n + 1), []);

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
      return toQuote(res.data.data, next);
    },
    [currencyPayload],
  );

  // A draft's custom products aren't in the request, but a change to them
  // still re-prices the order
  const draftCustomItems = input.draftCustomItems ?? [];
  const key = JSON.stringify([
    buildCalculateRequest(input, currencyPayload),
    draftCustomItems.map((i) => [i.orderItemId, i.quantity, i.lineTotal]),
  ]);
  const latest = useRef(input);
  const droppedCoupon = useRef<string | null>(null);
  latest.current = input;

  useEffect(() => {
    // Nothing to price: no cart rows and no custom products on a draft
    if ((!input.cart.length && !draftCustomItems.length) || !currencyPayload) {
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
  }, [key, enabled, calculate, attempt]);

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

  return { quote, loading, error, notReadyMessage, calculate, recalculate };
}
