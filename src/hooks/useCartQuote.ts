import { getSavedShippingRate } from "@/app/components/CheckoutComponent/Shippingstep";
import { useDraftCustomItems } from "@/hooks/useDraftCustomItems";
import { useMoney } from "@/hooks/useFormatPrice";
import {
  toCalculateDestinations,
  useOrderCalculate,
} from "@/hooks/useOrderCalculate";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import axiosInstance from "@/lib/axiosInstance";
import { setCartQuote } from "@/redux/slices/cartQuoteSlice";
import { fetchMyCouponUsage } from "@/redux/slices/couponSlice";
import { setDestShippingRate } from "@/redux/slices/multiAddressSlice";
import {
  fetchShippingRate,
  fetchShippingRates,
} from "@/redux/slices/shippingSlice";
import { RootState } from "@/redux/store";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

// These pages load the saved rate and coupon themselves
const PAGES_THAT_LOAD_CART_PRICING = ["/cart", "/checkout"];

// Prices the cart with order-calculate — the same payload checkout sends —
// and keeps the result in the store, so every cart total in the app shows
// the same grand total. Shipping is only what's saved on the cart (or the
// products' fixed/free rate). Mount once, near the root.
export function CartQuoteSync() {
  const dispatch = useAppDispatch();
  const pathname = usePathname();
  const cart = useAppSelector((state: RootState) => state.carts.items);
  // A draft's custom products: priced by the backend with the cart, so a
  // draft with only custom products still has a total
  const draftCustomItems = useDraftCustomItems();
  const hasItems = cart.length > 0 || draftCustomItems.length > 0;
  const { appliedCoupon, manualDiscount } = useAppSelector(
    (state: RootState) => state.coupon,
  );
  const { shippingDetail, shippingRates } = useAppSelector(
    (state: any) => state.shippingZone,
  );
  const { display } = useMoney();
  // Checkout prices the order itself (single address with the shipping being
  // chosen, multi-address with isMultiAddress + destinations[]) and
  // publishes that quote to the store; pricing here too would be a second
  // order-calculate for the same order.
  const checkoutPrices = pathname === "/checkout";

  // A multi-address cart (e.g. opened from a multi-address draft link) is
  // priced per address, like checkout prices it
  const { isMultiAddress, destinations, destShippingRates } = useAppSelector(
    (state: RootState) => state.multiAddress,
  );
  const multiAddress =
    !checkoutPrices &&
    isMultiAddress &&
    destinations.some((d) => d.allocatedItems.length > 0);

  // Load the saved rate and coupon for a changed cart (the backend drops the
  // saved rate whenever the cart's items change)
  const cartKey = cart.map((i) => `${i.id}x${i.quantity}`).join(",");
  const loadsOwnPricing = PAGES_THAT_LOAD_CART_PRICING.includes(pathname);
  const requestedFor = useRef<string | null>(null);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  useEffect(() => {
    if (loadsOwnPricing) return;
    if (!cart.length || requestedFor.current === cartKey) return;
    requestedFor.current = cartKey;
    Promise.allSettled([
      dispatch(fetchShippingRate()),
      dispatch(fetchMyCouponUsage()),
    ]).then(() => setLoadedFor(cartKey));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartKey, loadsOwnPricing]);
  // Don't price the cart before its saved rate and coupon are in, or the
  // total shows without them first
  const awaitingPricing =
    !loadsOwnPricing && cart.length > 0 && loadedFor !== cartKey;

  // The rate saved on the cart (fixed and free shipping come from the
  // shipping API like any other rate)
  const cartRate = getSavedShippingRate(shippingDetail);

  // `shipping-by-rate` doesn't store method_id, and order-calculate won't
  // price shipping without it: take it from the rates quoted for the saved
  // address (quoting them once if they aren't loaded)
  const quotedRate =
    cartRate && cartRate.method_id == null
      ? shippingRates?.find(
          (r: any) => r.service_type === cartRate.service_type,
        )
      : null;
  const shippingRate = quotedRate
    ? { ...cartRate, method_id: quotedRate.method_id }
    : cartRate;
  const methodIdKey =
    !checkoutPrices &&
    !multiAddress &&
    cartRate &&
    cartRate.method_id == null &&
    !quotedRate &&
    shippingDetail?.country
      ? [
          cartRate.service_type,
          shippingDetail.country,
          shippingDetail.state,
          shippingDetail.zip,
        ].join("|")
      : null;
  const [methodIdLookedUp, setMethodIdLookedUp] = useState<string | null>(
    null,
  );
  useEffect(() => {
    if (!methodIdKey || methodIdLookedUp === methodIdKey) return;
    dispatch(
      fetchShippingRates({
        data: {
          destination: {
            country_code: shippingDetail.country,
            state: shippingDetail.state || "",
            postal_code: shippingDetail.zip || "",
            ...(shippingDetail.city && { city: shippingDetail.city }),
          },
        },
      }),
    ).finally(() => setMethodIdLookedUp(methodIdKey));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [methodIdKey]);
  // Hold the quote until the lookup is done, rather than price it without
  // shipping first (if the method isn't quoted any more, price it as is)
  const awaitingMethodId = !!methodIdKey && methodIdLookedUp !== methodIdKey;

  // Multi-address (e.g. a multi-address draft link): priced like checkout,
  // with isMultiAddress + destinations[]. Each address's rate needs its
  // method_id, which only that address's quote has: quote every address
  // once (kept in the store, so checkout starts with them too).
  const currencyCode = useAppSelector(
    (state: RootState) =>
      state.currency.selectedCurrency || state.currency.baseCurrency,
  );
  const destQuoteKey = (d: (typeof destinations)[number]) =>
    [
      d.id,
      d.address?.country,
      d.address?.state,
      d.address?.city,
      d.address?.zip,
      currencyCode,
    ].join("|");
  const destsToQuote = multiAddress
    ? destinations.filter((d) => d.address?.country && d.selectedShippingMethod)
    : [];
  const destKeys = destsToQuote.map(destQuoteKey);
  const [destQuoted, setDestQuoted] = useState<Record<string, boolean>>({});
  useEffect(() => {
    destsToQuote.forEach((dest, i) => {
      const k = destKeys[i];
      if (destQuoted[k] !== undefined) return;
      setDestQuoted((prev) => ({ ...prev, [k]: false }));
      const a = dest.address!;
      axiosInstance
        .post("web/checkout/get-shipping-rates", {
          destination: {
            country_code: a.country,
            state: a.state || "",
            postal_code: a.zip || "",
            ...(a.city && { city: a.city }),
          },
          currency: currencyCode,
        })
        .then((res) => {
          const list = res.data?.data?.rates?.rates ?? [];
          return Array.isArray(list) ? list : [];
        })
        .catch(() => [])
        .then((rates) => {
          dispatch(setDestShippingRate({ destId: dest.id, rates }));
          setDestQuoted((prev) => ({ ...prev, [k]: true }));
        });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [destKeys.join(",")]);
  // Hold the quote until every address's rates are in (if a method isn't
  // quoted any more, that address is priced without it)
  const awaitingDestRates = destKeys.some((k) => !destQuoted[k]);
  const multiDestinations = useMemo(
    () =>
      multiAddress
        ? toCalculateDestinations(
            destinations.filter(
              (d) =>
                d.allocatedItems.length > 0 ||
                (d.customProducts?.length ?? 0) > 0,
            ),
            destShippingRates,
          )
        : undefined,
    [multiAddress, destinations, destShippingRates],
  );

  const { quote, loading, error } = useOrderCalculate(
    {
      currency: display,
      cart,
      shippingRate: multiAddress ? null : shippingRate,
      // The address the saved rate was quoted for
      destination: multiAddress
        ? {}
        : {
            country_code: shippingDetail?.country || undefined,
            state: shippingDetail?.state || undefined,
            city: shippingDetail?.city?.trim() || undefined,
            postal_code: shippingDetail?.zip?.trim() || undefined,
          },
      coupon: appliedCoupon,
      manualDiscountUsd: Number(manualDiscount) || 0,
      destinations: multiDestinations,
      draftCustomItems,
    },
    (multiAddress ? !awaitingDestRates : !awaitingMethodId) &&
      !awaitingPricing &&
      !checkoutPrices,
  );

  // Also "updating" in the render between the inputs becoming ready and the
  // request starting, so cart views never show the subtotal as the total
  const updating =
    loading ||
    (multiAddress ? awaitingDestRates : awaitingMethodId) ||
    awaitingPricing ||
    (hasItems && !quote && !error);
  // Display-only currency: the backend prices in the store default and sends
  // the same order in the currency shown (displayTotals). Without those,
  // cart views keep their own conversion.
  const shownTotals = !quote
    ? null
    : quote.totals.currency === display
      ? quote.totals
      : quote.displayTotals?.currency === display
        ? quote.displayTotals
        : null;
  useEffect(() => {
    if (checkoutPrices) return; // checkout publishes its own quote
    dispatch(
      setCartQuote({
        totals: hasItems ? shownTotals : null,
        chargeTotal: hasItems && shownTotals ? (quote?.totals.total ?? null) : null,
        coupon: hasItems ? (quote?.raw.coupon ?? null) : null,
        loading: updating,
      }),
    );
  }, [dispatch, shownTotals, quote, updating, hasItems, checkoutPrices]);

  return null;
}

// The cart's totals from the backend, as every cart view shows them; null
// until the first quote arrives (show the frontend's totals meanwhile).
// `loading` is true while a new quote is coming.
export function useCartQuote() {
  const { totals, chargeTotal, coupon, loading } = useAppSelector(
    (state: RootState) => state.cartQuote,
  );
  const { display } = useMoney();
  // A quote in another currency is stale (the currency was just switched):
  // a new one is on its way
  const stale = !!totals && totals.currency !== display;
  return {
    totals: stale ? null : totals,
    chargeTotal: stale ? null : (chargeTotal ?? null),
    coupon: coupon ?? null,
    loading: loading || stale,
  };
}
