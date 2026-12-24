import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import axiosInstance from "@/lib/axiosInstance";
import {
  setDestRatesLoading,
  setDestShippingRate,
  updateDestinationShippingMethod,
} from "@/redux/slices/multiAddressSlice";
import { RootState } from "@/redux/store";
import { useEffect, useRef } from "react";

// The items going to one address, as get-shipping-rates takes them: its
// allocated `${productId}-${n}` slots grouped into { productId, quantity }
export const destinationProducts = (allocatedItems: string[] = []) => {
  const qty: Record<string, number> = {};
  allocatedItems.forEach((slot) => {
    const id = slot.split("-")[0];
    qty[id] = (qty[id] || 0) + 1;
  });
  return Object.entries(qty).map(([id, quantity]) => ({
    productId: Number(id),
    quantity,
  }));
};

// Multi-address: quotes each address's shipping rates when the
// multi-address form isn't on screen to do it (the cart page, or checkout
// with a restored form whose Shipping step is already done). Each rate's
// method_id is only in that address's quote, and order-calculate needs it.
// Each address is quoted for its own items. Quotes again when an
// address, its items or the currency changes. A method the new
// quote doesn't offer is cleared, as the multi-address form does, so the
// shopper picks again.
export function useDestinationRates(enabled: boolean) {
  const dispatch = useAppDispatch();
  const { destinations, destShippingRates } = useAppSelector(
    (state: RootState) => state.multiAddress,
  );
  const currency = useAppSelector(
    (state: RootState) =>
      state.currency.selectedCurrency || state.currency.baseCurrency,
  );
  // destId → the address, items + currency its rates are (being) quoted for
  const quotedFor = useRef<Record<string, string>>({});

  const keyOf = (d: (typeof destinations)[number]) =>
    [
      d.address?.country,
      d.address?.state,
      d.address?.city,
      d.address?.zip,
      currency,
      destinationProducts(d.allocatedItems)
        .map((p) => `${p.productId}x${p.quantity}`)
        .sort()
        .join("+"),
    ].join("|");
  const destsKey = destinations
    .map((d) => `${d.id}:${d.address?.country ? keyOf(d) : ""}`)
    .join(",");

  useEffect(() => {
    if (!enabled) return;
    destinations.forEach((dest) => {
      const a = dest.address;
      if (!a?.country) return;
      const key = keyOf(dest);
      if (quotedFor.current[dest.id] === key) return;
      // Already quoted (by the multi-address form, which re-quotes on a
      // currency switch while it's open): keep those rates
      if (
        quotedFor.current[dest.id] === undefined &&
        destShippingRates[dest.id]
      ) {
        quotedFor.current[dest.id] = key;
        return;
      }
      quotedFor.current[dest.id] = key;
      dispatch(setDestRatesLoading({ destId: dest.id, loading: true }));
      axiosInstance
        .post("web/checkout/get-shipping-rates", {
          destination: {
            country_code: a.country,
            state: a.state || "",
            postal_code: a.zip || "",
            ...(a.city && { city: a.city }),
          },
          currency,
          ...(dest.allocatedItems.length && {
            products: destinationProducts(dest.allocatedItems),
          }),
        })
        .then((res) => {
          const list = res.data?.data?.rates?.rates ?? [];
          return Array.isArray(list) ? list : [];
        })
        .catch(() => [] as any[])
        .then((rates: any[]) => {
          // Superseded by a newer quote for this address
          if (quotedFor.current[dest.id] !== key) return;
          dispatch(setDestShippingRate({ destId: dest.id, rates }));
          const picked = dest.selectedShippingMethod;
          if (picked && !rates.some((r: any) => r?.service_type === picked)) {
            dispatch(
              updateDestinationShippingMethod({ destId: dest.id, method: "" }),
            );
          }
        })
        .finally(() => {
          if (quotedFor.current[dest.id] === key)
            dispatch(setDestRatesLoading({ destId: dest.id, loading: false }));
        });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, destsKey]);
}
