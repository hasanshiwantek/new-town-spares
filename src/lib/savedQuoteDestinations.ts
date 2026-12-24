// Multi-address checkout destinations rebuilt from what the backend sends
// back, against the current cart:
// - a saved quote / draft link (web/cart/load-saved-quote): its
//   `consignments[]` (shippingAddress, items[], serviceType)
// - a saved checkout form (web/checkout-form/get): its
//   `shippingFormData.shippingDestinations[]` (address, products[],
//   methodId, serviceType)
// The shopper starts from these addresses and items and may still change
// them. Only the addresses sent at checkout are kept on the order.

export interface QuoteDestination {
  id: string;
  address: {
    firstName: string;
    lastName: string;
    company: string;
    phone: string;
    address1: string;
    address2: string;
    city: string;
    state: string;
    country: string;
    zip: string;
  };
  // One slot per unit: `${productId}-${n}`, as the allocate dialog makes them
  allocatedItems: string[];
  // The saved rate (service type); cleared at checkout if the address's
  // quote doesn't offer it
  selectedShippingMethod: string;
  showItems: boolean;
  // The backend's consignment id, kept so a save updates the same address
  consignmentId?: number | null;
  // Custom items (isCustom / customItemId): not in the cart, so they can't
  // be allocated; kept as they came and saved back with the address
  customProducts?: any[];
}

type CartUnits = Array<{ id: string | number; quantity: number }>;

const text = (v: unknown) => (v == null ? "" : String(v));

// Either address shape: consignment (addressLine1, companyName) or checkout
// form (address1, company)
const toAddress = (a: any): QuoteDestination["address"] => ({
  firstName: text(a?.firstName),
  lastName: text(a?.lastName),
  company: text(a?.company ?? a?.companyName),
  phone: text(a?.phone ?? a?.phoneNumber),
  address1: text(a?.address1 ?? a?.addressLine1),
  address2: text(a?.address2 ?? a?.addressLine2),
  city: text(a?.city),
  state: text(a?.state),
  country: text(a?.country),
  zip: text(a?.zip),
});

// Each entry: its address, its items ({ productId, quantity }) and its rate.
// Units are allocated only up to what the cart holds; an address left with
// no items is dropped.
const toDestinations = (
  entries: Array<{
    sequence?: number;
    consignmentId?: number | null;
    address: any;
    items: any[];
    serviceType?: string | null;
  }>,
  cartItems: CartUnits,
): QuoteDestination[] => {
  const isCustomItem = (item: any) =>
    item?.isCustom === true || item?.customItemId != null;
  const left: Record<string, number> = {};
  const used: Record<string, number> = {};
  cartItems.forEach((item) => {
    const key = String(item.id);
    left[key] = (left[key] || 0) + (Number(item.quantity) || 0);
  });

  return entries
    .map((entry, index): QuoteDestination => {
      const allocatedItems: string[] = [];
      const customProducts = entry.items.filter(isCustomItem);
      entry.items.forEach((item: any) => {
        if (isCustomItem(item)) return;
        const key = String(item?.productId ?? item?.product_id ?? "");
        const qty = Math.min(Number(item?.quantity) || 0, left[key] || 0);
        for (let i = 0; i < qty; i++) {
          allocatedItems.push(`${key}-${used[key] || 0}`);
          used[key] = (used[key] || 0) + 1;
        }
        if (qty > 0) left[key] -= qty;
      });
      return {
        id: `dest-${Number(entry.sequence) || index + 1}`,
        address: toAddress(entry.address),
        allocatedItems,
        selectedShippingMethod: text(entry.serviceType),
        showItems: true,
        consignmentId:
          entry.consignmentId != null ? Number(entry.consignmentId) : null,
        customProducts,
      };
    })
    .filter(
      (d) => d.allocatedItems.length > 0 || (d.customProducts?.length ?? 0) > 0,
    );
};

// Saved quote: null when the draft isn't a multi-address one (or fewer than
// two of its addresses match the cart), so checkout stays single-address.
export const destinationsFromQuote = (
  quote: any,
  cartItems: CartUnits,
): QuoteDestination[] | null => {
  const consignments: any[] = Array.isArray(quote?.consignments)
    ? [...quote.consignments]
    : [];
  if (!quote?.isMultiAddress || consignments.length < 2) return null;
  consignments.sort(
    (a, b) => (Number(a?.sequence) || 0) - (Number(b?.sequence) || 0),
  );
  const destinations = toDestinations(
    consignments.map((c) => ({
      sequence: c?.sequence,
      consignmentId: c?.id ?? null,
      address: c?.shippingAddress ?? c?.address,
      items: Array.isArray(c?.items) ? c.items : [],
      serviceType: c?.serviceType,
    })),
    cartItems,
  );
  return destinations.length >= 2 ? destinations : null;
};

// Saved checkout form: null when it isn't a multi-address one. A form saved
// part-way (one address so far) comes back as it was.
export const destinationsFromSavedForm = (
  shippingFormData: any,
  cart: any[] | null | undefined,
): QuoteDestination[] | null => {
  const saved: any[] = Array.isArray(shippingFormData?.shippingDestinations)
    ? shippingFormData.shippingDestinations
    : [];
  if (!shippingFormData?.isMultiAddress || !saved.length) return null;
  const cartItems: CartUnits = (cart || []).map((item) => ({
    id: item.id,
    quantity: Number(item.quantity) || 0,
  }));
  const ordered = [...saved].sort(
    (a, b) => (Number(a?.sequence) || 0) - (Number(b?.sequence) || 0),
  );
  const destinations = toDestinations(
    ordered.map((d) => ({
      sequence: d?.sequence,
      consignmentId: d?.consignmentId ?? null,
      address: d?.address,
      items: Array.isArray(d?.products) ? d.products : [],
      serviceType: d?.serviceType ?? d?.service_type ?? null,
    })),
    cartItems,
  );
  return destinations.length ? destinations : null;
};
