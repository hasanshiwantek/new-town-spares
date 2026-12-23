import { useBaseCurrency, useFormatLine } from "@/hooks/useFormatPrice";
import { useAppSelector } from "@/hooks/useReduxHooks";
import { formatExact } from "@/lib/money";
import type { DraftAddress, DraftCustomItem } from "@/redux/slices/cartsSlice";
import { RootState } from "@/redux/store";
import { useCallback } from "react";

const NO_ITEMS: DraftCustomItem[] = [];

// A draft order's custom products (cart/list `draftCustomItems`): shown after
// the cart's products, with no image or remove (only the quantity can change). Empty for a
// normal cart.
export function useDraftCustomItems() {
  return useAppSelector(
    (state: RootState) => state.carts.draftCustomItems ?? NO_ITEMS,
  );
}

// The shipping address of a load-saved-quote draft: its `shippingFormData`,
// else its billing address when shipping is the same. Null when the draft
// has cart products too, or no shipping address we can be sure of.
export const draftAddressOf = (quote: any): DraftAddress | null => {
  if (quote?.isCustomOnly !== true) return null;
  const shipping = quote?.shippingFormData;
  const source = shipping?.country
    ? shipping
    : quote?.billingSame === true
      ? quote?.billingAddress
      : null;
  if (!source?.country) return null;
  return {
    firstName: source.firstName || "",
    lastName: source.lastName || "",
    company: source.company || source.companyName || "",
    phone: source.phone || "",
    address1: source.address1 || source.addressLine1 || "",
    address2: source.address2 || source.addressLine2 || "",
    city: source.city || "",
    country: source.country || "",
    state: source.state || "",
    zip: source.zip || "",
  };
};

// How many custom products the draft has (their quantities added up)
export const draftCustomItemsCount = (items: DraftCustomItem[]) =>
  items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);

// The custom products' total in the store default currency, for the
// frontend's own subtotal (the backend's quote prices them itself). One
// priced in another currency can't be added here and is left out.
export const draftCustomItemsBaseTotal = (
  items: DraftCustomItem[],
  baseCurrency: string,
) =>
  items.reduce((sum, item) => {
    const code = item.currencyCode?.toUpperCase();
    if (code && code !== String(baseCurrency).toUpperCase()) return sum;
    const line = Number(
      item.lineTotal ?? (Number(item.price) || 0) * (item.quantity || 1),
    );
    return sum + (line || 0);
  }, 0);

// Formats a custom product's amount (unit price × quantity) in the display
// currency. A price in the store default is converted like product prices;
// one in another currency is shown as it is.
export function useFormatDraftAmount() {
  const formatLine = useFormatLine();
  const baseCurrency = useBaseCurrency();
  return useCallback(
    (unitPrice: number, quantity: number, currencyCode?: string) => {
      const code = currencyCode?.toUpperCase();
      if (!code || code === String(baseCurrency).toUpperCase()) {
        return formatLine(unitPrice, quantity);
      }
      return formatExact({
        amount: (Number(unitPrice) || 0) * (quantity || 1),
        currency: code,
      });
    },
    [formatLine, baseCurrency],
  );
}
