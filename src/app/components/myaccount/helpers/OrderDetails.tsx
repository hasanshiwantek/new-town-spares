"use client";

import navlogo from "@/assets/navlogoreal.webp";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import type { OrderShipping } from "@/lib/api/order";
import type { Refund } from "@/lib/api/returns";
import { formatAmount } from "@/lib/money";
import { formatStoreDate } from "@/lib/utils";
import { fetchLogos } from "@/redux/slices/homeSlice";
import type { ProductOption } from "@/utils/product";
import Image from "next/image";
import React, { useEffect } from "react";

// ── Types (same as before) ───────────────────────────────────────────────────

interface ProductImage {
  path: string;
  url: string;
  isPrimary: number;
  store_id: number;
  altText: string;
  description: string | null;
}

interface Product {
  id: number;
  name: string;
  sku: string;
  price: string;
  msrp: string;
  image: ProductImage[];
  currentStock: number;
  callPricing: boolean;
  isFeatured: boolean;
  isVisible: boolean;
  pageTitle: string;
  productUrl: string;
  metaDescription: string;
}

interface Address {
  firstName: string;
  lastName: string;
  phone: string;
  companyName: string;
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  state: string;
  zip: string;
  country: string;
  email: string;
}

interface ShippingDestinationProduct {
  productId: number;
  quantity: number;
  price: string;
}

interface ShippingDestination {
  address: Address;
  products: ShippingDestinationProduct[];
}

interface BillingInformation extends Address {
  paymentMethod: string;
  shippingMethod: string;
}

interface Customer {
  id: number;
  storeId: number;
  firstName: string;
  lastName: string;
  companyName: string;
  email: string;
  customerGroup: string | null;
  phone: string;
  storeCredit: string;
  receiveReviewEmails: boolean;
  forcePasswordReset: boolean;
  taxExemptCode: string | null;
  country: string;
  addressLine1: string;
  addressLine2: string | null;
  state: string | null;
  createdAt: string;
  updatedAt: string;
}

interface OrderData {
  id: number;
  status: string;
  shippingCost: string;
  comments: string;
  staffNotes: string | null;
  isDraft: boolean;
  totalAmount: string;
  trackingNumber: string | null;
  carrierCode: string | null;
  carrierName: string | null;
  shippedAt: string | null;
  customerId: number;
  customerGroup: string | null;
  receiveOffers: number;
  customer: Customer;
  billingInformation: BillingInformation;
  paymentMethod: {
    method: string;
    cardType: string | null;
    cardholderName: string | null;
    creditCardNo: string | null;
    ccv2Value: string | null;
    expirationMonth: string | null;
    expirationYear: string | null;
    emailInvoice: string | null;
  };
  products: Product[];
  shippingDestinations: ShippingDestination[];
  shippingMethod: {
    provider: string | null;
    cost: string;
    method: string | null;
  };
}

// ── Helpers ──────────────────────────────────────────────────────────────────

// An order's amounts are locked in the currency it was placed in (older
// orders without one were placed in USD): shown as-is, never converted
export const orderCurrency = (order: any) => ({
  currency: order?.currencyCode || "USD",
  symbol: order?.currencySymbol || undefined,
});

// What store credit paid of an order, in the order's currency (0: none).
// Older responses send it as `storeCredit`.
export const orderStoreCredit = (order: any) =>
  Math.max(Number(order?.storeCreditAmount ?? order?.storeCredit) || 0, 0);

// The balance the customer has left, ready to show ("£35.42"), for an order
// that used store credit; null otherwise. It is in the store's default
// currency, which may not be the order's.
export const orderRemainingStoreCredit = (order: any): string | null => {
  const balance = Number(order?.storeCreditBalance);
  if (
    !(orderStoreCredit(order) > 0) ||
    order?.storeCreditBalance == null ||
    !Number.isFinite(balance)
  )
    return null;
  const symbol = order?.storeCreditCurrencySymbol || "";
  return order?.storeCreditCurrencyCode
    ? formatAmount(balance, order.storeCreditCurrencyCode, symbol)
    : `${symbol}${balance.toFixed(2)}`;
};

// A display-only order (shopper saw one currency, was charged in another):
// its amounts in the currency the shopper saw, as order-detail sends them
// (displayTotalAmount, displayShippingCost, products[].displayPrice, at the
// rates of order time). For the order confirmation page, for information
// only. null for orders charged in the currency shown, and older orders
// without these fields.
export const orderDisplayAmounts = (order: any) => {
  const currency = String(order?.displayCurrencyCode || "").toUpperCase();
  const charged = String(order?.currencyCode || "").toUpperCase();
  const displayTotal = Number(order?.displayTotalAmount);
  if (
    !order?.isDisplayOnlyCurrency ||
    !currency ||
    currency === charged ||
    order?.displayTotalAmount == null ||
    !Number.isFinite(displayTotal)
  )
    return null;

  // Charged → shown, for the amounts without a display field (discounts,
  // and a line without displayPrice)
  const chargedRate = Number(order?.exchangeRate) || 0;
  const shownRate = Number(order?.displayExchangeRate) || 0;
  const factor = chargedRate && shownRate ? shownRate / chargedRate : 0;
  const shown = (amount: unknown) => (Number(amount) || 0) * factor;

  const shipping =
    order?.displayShippingCost != null
      ? Number(order.displayShippingCost) || 0
      : shown(order?.shippingCost);
  const discountAmount = shown(order?.discountAmount);
  const manualDiscount = shown(order?.manualDiscount);
  const storeCredit =
    orderStoreCredit(order) > 0 && order?.displayStoreCreditAmount != null
      ? Number(order.displayStoreCreditAmount) || 0
      : shown(orderStoreCredit(order));
  // With store credit, from `totalAmount`, which has the credit taken off
  const total = storeCredit > 0 ? shown(orderTotal(order)) : displayTotal;
  return {
    currency,
    symbol: order?.displayCurrencySymbol || undefined,
    total,
    shipping,
    discountAmount,
    manualDiscount,
    storeCredit,
    // Worked back from the total, the same way orderSubtotal() does
    subtotal:
      total + storeCredit - shipping + discountAmount + manualDiscount,
    // A product's unit price as shown
    linePrice: (product: any) =>
      product?.displayPrice != null
        ? Number(product.displayPrice) || 0
        : shown(product?.price),
  };
};

// The currency the shopper saw at checkout, when it differs from the one the
// order was charged in (a display-only currency); null otherwise. Older
// orders return the charged values, so they get null too.
export const orderDisplayCurrencyNote = (order: any): string | null => {
  const shown = String(order?.displayCurrencyCode || "").toUpperCase();
  const charged = String(order?.currencyCode || "").toUpperCase();
  if (!shown || !charged || shown === charged) return null;
  return `Prices were shown in ${shown} at checkout; this order was charged in ${charged}.`;
};

// An order's total as shown: the unrounded `amountDecimal` when the backend
// sends it (`totalAmount` is the charged total, rounded to the penny). An
// order paid with store credit shows `totalAmount`: what was left to pay.
export const orderTotal = (order: any) => {
  if (orderStoreCredit(order) > 0 && order?.totalAmount != null)
    return Number(order.totalAmount) || 0;
  const exact = Number(order?.amountDecimal);
  return order?.amountDecimal != null && Number.isFinite(exact)
    ? exact
    : Number(order?.totalAmount) || 0;
};

// An order's subtotal as shown. The stored line prices are rounded to the
// penny, so with `amountDecimal` it's worked back from the exact total:
// total − shipping − tax + discounts. Older orders add up the lines.
export const orderSubtotal = (order: any, linesTotal: number, tax = 0) => {
  const exact = Number(order?.amountDecimal);
  if (order?.amountDecimal == null || !Number.isFinite(exact))
    return linesTotal;
  return (
    orderTotal(order) +
    orderStoreCredit(order) -
    (Number(order?.shippingCost) || 0) -
    tax +
    (Number(order?.discountAmount) || 0) +
    (Number(order?.manualDiscount) || 0)
  );
};

// web/orders/order-detail's order in the shape the order page and invoice use.
// It has only the billing address (`billingAddress`: a full `name`, no company
// on card orders); where it ships comes from fetchOrderShipping. Without that,
// the shipping address stays empty: the billing one may be wrong.
export const orderFromDetail = (
  data: any,
  shipping?: OrderShipping | null,
): any => {
  const billing = data?.billingAddress ?? {};
  const address = {
    ...billing,
    firstName: billing.firstName || billing.name || "",
    lastName: billing.firstName ? billing.lastName || "" : "",
    companyName:
      billing.companyName === undefined
        ? data?.customer?.companyName
        : billing.companyName,
  };
  const products = data?.products ?? [];
  return {
    ...data,
    products,
    billingInformation: {
      ...address,
      paymentMethod: data?.paymentMethod?.name ?? "",
    },
    paymentMethod: {
      ...data?.paymentMethod,
      method: data?.paymentMethod?.name ?? null,
    },
    shippingMethod: data?.shippingMethod ??
      shipping?.shippingMethod ?? { method: null },
    shippingDestinations: data?.shippingDestinations ?? [
      {
        address: shipping?.address ?? null,
        products: products.map((p: any) => ({
          productId: p.id,
          quantity: p.quantity,
          price: p.price,
        })),
      },
    ],
  };
};

// A product's quantity and unit price as ordered. When the order has
// destinations, the ordered price and quantity are on them; otherwise they're
// on `products[]` itself.
export const orderLine = (order: any, product: any) => {
  // Multi-address order: each product line ships in one consignment and
  // carries its own quantity (the same product may be on several lines, one
  // per address), so it isn't summed across addresses
  if (product?.consignmentId != null && product?.quantity != null) {
    const consignment = (order?.consignments ?? []).find(
      (c: any) => String(c?.id) === String(product.consignmentId),
    );
    const item = (consignment?.items ?? []).find((i: any) =>
      product?.orderItemId != null
        ? String(i?.orderItemId) === String(product.orderItemId)
        : String(i?.productId) === String(product?.id),
    );
    return {
      quantity: Number(item?.quantity ?? product.quantity) || 1,
      price: Number(item?.price ?? product?.price) || 0,
    };
  }
  const lines = (order?.shippingDestinations ?? [])
    .flatMap((d: any) => d?.products ?? [])
    .filter((p: any) => p?.productId === product?.id);
  // Without destinations, the ordered quantity is on `products[].quantity`
  const quantity =
    lines.reduce(
      (sum: number, p: any) => sum + (Number(p?.quantity) || 0),
      0,
    ) ||
    Number(product?.quantity) ||
    1;
  const price = Number(lines[0]?.price ?? product?.price) || 0;
  return { quantity, price };
};

// How many of an order's product were refunded, over all its refunds (matched
// by order line when the product carries its line id, else by product)
export const refundedQuantity = (
  refunds: Refund[] | null | undefined,
  product: any,
) =>
  (refunds ?? [])
    .flatMap((refund) => refund.items ?? [])
    .filter(
      (item) =>
        item.itemType === "PRODUCT" &&
        (product?.orderItemId != null
          ? item.itemId === product.orderItemId
          : item.productId === (product?.productId ?? product?.id)),
    )
    .reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);

// "FedEx (Free Shipping)": a shipment's carrier and method, or the one it has
export const shipmentMethodLabel = (shipment: {
  trackingCarrier?: string | null;
  shippingMethodName?: string | null;
}) => {
  const carrier = shipment.trackingCarrier?.trim();
  const method = shipment.shippingMethodName?.trim();
  if (!carrier || !method) return carrier || method || "-";
  return method.toLowerCase().includes(carrier.toLowerCase())
    ? method
    : `${carrier} (${method})`;
};

// ── Multi-address orders ─────────────────────────────────────────────────────
// One order, one consignment per shipping address. Read from `consignments[]`
// (order-detail and order-details both send it); [] for a normal order.

export interface ConsignmentAddress {
  firstName?: string | null;
  lastName?: string | null;
  companyName?: string | null;
  email?: string | null;
  phone?: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  state?: string | null;
  zip?: string | null;
  country?: string | null;
}

export interface ConsignmentItem {
  key: string;
  productId: number | null;
  name: string;
  sku: string;
  quantity: number;
  price: number;
  total: number;
  // The matching `products[]` line, for its image and display price
  product: any | null;
  // What the customer chose and the pre-order message (LineDetails)
  productOptions?: ProductOption[] | null;
  isPreOrder?: boolean | null;
  releaseDate?: string | null;
  preOrderMessage?: string | null;
}

export interface OrderConsignment {
  id: number | string;
  sequence: number;
  count: number;
  isShipped: boolean;
  address: ConsignmentAddress;
  shippingMethod: string;
  shippingCost: number;
  displayShippingCost: number | null;
  subtotal: number;
  displaySubtotal: number | null;
  items: ConsignmentItem[];
  shipments: Array<{
    id?: number;
    dateShipped?: string | null;
    shippingMethod?: string | null;
    trackingCarrier?: string | null;
    trackingNumber?: string | null;
  }>;
  showHandlingFeeSeparately?: boolean;
  shippingCharge?: number;
  shippingRate?: {
    showHandlingFeeSeparately?: boolean;
    shippingCharge?: number;
    shippingCost?: number;
  };
}

const numOrNull = (v: unknown) =>
  v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v);

export const isMultiAddressOrder = (order: any) =>
  !!order?.isMultiAddress && orderConsignments(order).length > 0;

export const orderConsignments = (order: any): OrderConsignment[] => {
  const products: any[] = Array.isArray(order?.products) ? order.products : [];
  const list: any[] = Array.isArray(order?.consignments)
    ? order.consignments
    : [];
  const sorted = [...list].sort(
    (a, b) => (Number(a?.sequence) || 0) - (Number(b?.sequence) || 0),
  );
  return sorted.map((c, index) => {
    const items: ConsignmentItem[] = (
      Array.isArray(c?.items) ? c.items : []
    ).map((item: any, i: number) => {
      const product =
        products.find(
          (p) =>
            item?.orderItemId != null &&
            String(p?.orderItemId) === String(item.orderItemId),
        ) ??
        products.find((p) => String(p?.id) === String(item?.productId)) ??
        null;
      const quantity = Number(item?.quantity) || 0;
      const price = Number(item?.price ?? product?.price) || 0;
      return {
        key: String(item?.orderItemId ?? `${item?.productId}-${i}`),
        productId: numOrNull(item?.productId),
        name: item?.name ?? product?.name ?? "",
        sku: item?.sku ?? product?.sku ?? "",
        quantity,
        price,
        total: numOrNull(item?.total) ?? price * quantity,
        product,
        productOptions: item?.productOptions ?? product?.productOptions,
        isPreOrder: item?.isPreOrder ?? product?.isPreOrder,
        releaseDate: item?.releaseDate ?? product?.releaseDate,
        preOrderMessage: item?.preOrderMessage ?? product?.preOrderMessage,
      };
    });

    return {
      id: c?.id ?? index,
      sequence: Number(c?.sequence) || index + 1,
      count: sorted.length,
      isShipped: !!c?.isShipped,
      address: c?.shippingAddress ?? c?.address ?? {},
      shippingMethod: c?.shippingMethod ?? "",
      shippingCharge: Number(c?.shippingRate?.shippingCharge),
      shippingCost: Number(c?.shippingCost),
      displayShippingCost: numOrNull(c?.displayShippingCost),
      showHandlingFeeSeparately: c?.showHandlingFeeSeparately,
      subtotal:
        numOrNull(c?.subtotal) ??
        items.reduce((sum, item) => sum + item.total, 0),
      displaySubtotal: numOrNull(c?.displaySubtotal),
      items,
      shipments: Array.isArray(c?.shipments) ? c.shipments : [],
    };
  });
};

// "Ada Lovelace, 1 Ada Street, London, LDN, N1, GB"
export const addressLine = (a: ConsignmentAddress | null | undefined) =>
  [
    [a?.firstName, a?.lastName].filter(Boolean).join(" "),
    a?.companyName,
    a?.addressLine1,
    a?.addressLine2,
    a?.city,
    a?.state,
    a?.zip,
    a?.country,
  ]
    .map((part) => (part ?? "").toString().trim())
    .filter(Boolean)
    .join(", ");

export const paymentLabel = (method: string) => {
  const map: Record<string, string> = {
    credit_card: "Credit Card",
    paypal: "PayPal",
    stripe: "Stripe",
    custom_label: "Custom",
  };
  return map[method] ?? method.replace(/_/g, " ");
};

// An offline method's "how to pay" text from an order's `paymentMethod`
// (web/orders/order-detail): bank deposit → accountInformation, check →
// paymentInformation, cash on delivery → deliveryInformation
export const paymentInstructionsOf = (method: any): string | null => {
  if (!method || method.code === "stripe") return null;
  const text =
    method.accountInformation ||
    method.paymentInformation ||
    method.deliveryInformation ||
    method.paymentInstructions;
  return typeof text === "string" && text.trim() ? text.trim() : null;
};

interface InvoiceProps {
  order: any;
}

// Must be a class OR use forwardRef so react-to-print can get the DOM ref
export const Invoice = React.forwardRef<HTMLDivElement, InvoiceProps>(
  ({ order }, ref) => {
    const bill = order.billingInformation;
    const ship = order?.shippingDestinations?.[0]?.address;
    // Multi-address order: every address, in order
    const consignments = isMultiAddressOrder(order)
      ? orderConsignments(order)
      : [];

    const { currency, symbol } = orderCurrency(order);
    const fmt = (val: string | number) =>
      formatAmount(Number(val) || 0, currency, symbol);

    const subtotal = orderSubtotal(
      order,
      (order?.products ?? []).reduce((sum: any, p: any) => {
        const { quantity, price } = orderLine(order, p);
        return sum + price * quantity;
      }, 0),
    );

    const shipping = parseFloat(order.shippingCost);
    const tax = 0;
    const storeCredit = orderStoreCredit(order);
    const manualDiscount = Number(order?.manualDiscount) || 0;
    const couponDiscount = Number(order?.discountAmount) || 0;
    const grand = orderTotal(order);
    const { logoUrl, logoType } = useAppSelector((state: any) => state?.home);
    const dispatch = useAppDispatch();
    useEffect(() => {
      dispatch(fetchLogos());
    }, []);

    return (
      <div
        ref={ref}
        style={{
          fontSize: "13px",
          color: "#000",
          background: "#fff",
          paddingTop: "15px",
          paddingLeft: "5px",
          paddingRight: "5px",
          maxWidth: "900px",
          margin: "0 auto",
          lineHeight: 1.4,
          border: "3px solid #dcdcdc",
        }}
        className="roboto-font"
      >
        <div className="relative w-[250px] h-[70px]">
          {logoType == "upload" && (
            <Image
              src={logoUrl || navlogo}
              alt="Logo"
              fill
              fetchPriority="high"
              className="object-contain"
              priority
              sizes="(max-width: 768px) 200px, (max-width: 1200px) 200px, 253px"
            />
          )}
        </div>

        {/* ── Title bar ── */}
        <div
          style={{
            color: "#c8c8c8",
            padding: "8px 5px",
            fontWeight: 800,
            fontSize: "18px",
            marginBottom: "12px",
            marginTop: "10px",
          }}
        >
          New Town Spares Inc Invoice for Order #{order?.id}
        </div>

        {/* ── Company address ── */}
        <div
          className="text-[14px] italic font-bold leading-4 mb-5"
          style={{ visibility: "hidden" }}
        >
          <span className="inline-block mb-[2px]"> Address:</span>
          <br />
          2210 Goldsmith Lane
          <br />
          Ste 126-5001
          <br />
          Louisville, KY 40218
        </div>

        {/* ── Bill To / Ship To ── */}
        <table
          style={{
            width: "100%",
            marginBottom: "20px",
            borderCollapse: "collapse",
          }}
        >
          <tbody>
            <tr>
              <td
                style={{
                  width: "50%",
                  verticalAlign: "top",
                  paddingRight: "16px",
                }}
              >
                <div style={{ fontWeight: "bold", marginBottom: "6px" }}>
                  Bill To
                </div>
                <div className="text-[12px] font-normal  ">
                  <span className="font-bold">
                    {" "}
                    {bill.firstName} {bill.lastName}
                  </span>
                  <br />
                  {bill.companyName}
                  <br />
                  {bill.addressLine1}
                  {bill.addressLine2 ? `, ${bill.addressLine2}` : ""}
                  <br />
                  {bill.city}, {bill.state} {bill.zip}
                  <br />
                  {bill.country}
                  <br />
                  <br />
                  Phone: {bill.phone}
                  <br />
                  Email: {bill.email}
                </div>
              </td>
              <td style={{ width: "50%", verticalAlign: "top" }}>
                <div
                  style={{
                    fontWeight: "bold",
                    marginBottom: "6px",
                    fontSize: "13px",
                  }}
                >
                  {consignments.length
                    ? "Ship To (multiple addresses)"
                    : "Ship To"}
                </div>
                {consignments.length ? (
                  consignments.map((c) => (
                    <div key={c.id} style={{ marginBottom: "8px" }}>
                      <span className="font-bold">
                        Shipping address {c.sequence} of {c.count}
                      </span>
                      <br />
                      {addressLine(c.address)}
                    </div>
                  ))
                ) : !ship ? (
                  <div>-</div>
                ) : (
                  <div>
                    <span className="font-bold">
                      {" "}
                      {ship.firstName} {ship.lastName}
                    </span>
                    <br />
                    {ship.companyName}
                    <br />
                    {ship.addressLine1}
                    {ship.addressLine2 ? `, ${ship.addressLine2}` : ""}
                    <br />
                    {ship.city}, {ship.state} {ship.zip}
                    <br />
                    {ship.country}
                    <br />
                    <br />
                    Phone: {ship.phone}
                    <br />
                    Email: {ship.email}
                  </div>
                )}
              </td>
            </tr>
          </tbody>
        </table>

        {/* ── Order meta ── */}
        <table
          style={{
            width: "100%",
            marginBottom: "20px",
            borderCollapse: "collapse",
          }}
        >
          <tbody>
            <tr>
              <td style={{ width: "50%", verticalAlign: "top" }}>
                <table>
                  <tbody>
                    <tr>
                      <td
                        style={{
                          paddingRight: "16px",
                          fontWeight: "bold",
                          whiteSpace: "nowrap",
                        }}
                      >
                        Order:
                      </td>
                      <td>#{order.id}</td>
                    </tr>
                    <tr>
                      <td
                        style={{
                          paddingRight: "16px",
                          fontWeight: "bold",
                          whiteSpace: "nowrap",
                        }}
                      >
                        Payment Method:
                      </td>
                      <td>
                        {order.paymentMethodDisplay ||
                          `${paymentLabel(bill.paymentMethod)} (${fmt(grand)})`}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </td>
              <td style={{ width: "50%", verticalAlign: "top" }}>
                <table>
                  <tbody>
                    <tr>
                      <td
                        style={{
                          paddingRight: "16px",
                          fontWeight: "bold",
                          whiteSpace: "nowrap",
                        }}
                      >
                        Order Date:
                      </td>
                      <td>
                        {formatStoreDate(
                          order.createdAtFormatted,
                          order.createdAtIso ?? order.createdAt,
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td
                        style={{
                          paddingRight: "16px",
                          fontWeight: "bold",
                          whiteSpace: "nowrap",
                        }}
                      >
                        Shipping Method:
                      </td>
                      <td>
                        {consignments.length
                          ? consignments
                              .map(
                                (c) =>
                                  `#${c.sequence}: ${c.shippingMethod || "—"}`,
                              )
                              .join(", ")
                          : (order.shippingMethod?.method ??
                            order.billingInformation?.shippingData ??
                            "—")}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </td>
            </tr>
          </tbody>
        </table>

        <hr
          style={{
            border: "none",
            borderTop: "1px solid #000000",
            margin: "0 0 16px",
          }}
        />

        {/* ── Order Items ── */}
        <div
          style={{
            fontWeight: "bold",
            fontSize: "15px",
            marginBottom: "10px",
          }}
        >
          Order Items
        </div>

        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            tableLayout: "fixed",
          }}
        >
          <thead>
            <tr style={{ borderBottom: "1px solid #ccc" }}>
              <th
                style={{
                  textAlign: "left",
                  padding: "6px 8px",
                  fontWeight: "bold",
                }}
              >
                Qty
              </th>
              <th
                style={{
                  textAlign: "left",
                  padding: "6px 8px",
                  fontWeight: "bold",
                  width: "120px",
                  whiteSpace: "nowrap",
                }}
              >
                Code/SKU
              </th>
              <th
                style={{
                  width: "29%",
                  textAlign: "left",
                  padding: "6px 8px",
                  fontWeight: "bold",
                }}
              >
                Product Name
              </th>
              <th
                style={{
                  width: "35%",
                  textAlign: "right",
                  padding: "6px 8px",
                  fontWeight: "bold",
                }}
              >
                Price
              </th>
              <th
                style={{
                  width: "14%",
                  textAlign: "right",
                  padding: "6px 8px",
                  fontWeight: "bold",
                }}
              >
                Total
              </th>
            </tr>
          </thead>
          <tbody>
            {(order?.products ?? []).map((product: any) => {
              const { quantity: qty, price } = orderLine(order, product);
              const lineTotal = price * qty;
              return (
                <tr
                  key={product.orderItemId ?? product.id}
                  style={{ borderBottom: "1px solid #eee" }}
                >
                  <td style={{ padding: "6px 8px", verticalAlign: "top" }}>
                    {qty}
                  </td>
                  <td
                    style={{
                      padding: "6px 8px",
                      verticalAlign: "top",
                      wordBreak: "break-word",
                      overflowWrap: "break-word",
                    }}
                  >
                    {product.sku}
                  </td>
                  <td
                    style={{
                      padding: "6px 8px",
                      verticalAlign: "top",
                      width: "100%",
                    }}
                  >
                    <div
                      style={{
                        width: "100%",
                        display: "block",
                        whiteSpace: "normal",
                        wordBreak: "normal",
                        overflowWrap: "anywhere",
                      }}
                    ></div>
                    {product.name}
                  </td>
                  <td
                    style={{
                      padding: "6px 8px",
                      verticalAlign: "top",
                      textAlign: "right",
                    }}
                  >
                    {fmt(price)}
                  </td>
                  <td
                    style={{
                      padding: "6px 8px",
                      verticalAlign: "top",
                      textAlign: "right",
                    }}
                  >
                    {fmt(lineTotal)}
                  </td>
                </tr>
              );
            })}
          </tbody>

          <tfoot>
            {[
              { label: "Subtotal", value: subtotal },
              ...(manualDiscount > 0
                ? [{ label: "Discount", value: -manualDiscount }]
                : []),
              ...(couponDiscount > 0
                ? [
                    {
                      label: order?.couponCode
                        ? `Coupon (${order.couponCode})`
                        : "Coupon",
                      value: -couponDiscount,
                    },
                  ]
                : []),
              { label: "Shipping", value: shipping },
              { label: "Tax", value: tax },
              ...(storeCredit > 0
                ? [{ label: "Store credit", value: -storeCredit }]
                : []),
            ].map(({ label, value }) => (
              <tr key={label}>
                <td colSpan={3} />
                <td
                  style={{
                    padding: "6px 8px",
                    textAlign: "right",
                    fontWeight: "bold",
                  }}
                >
                  {label}
                </td>
                <td style={{ padding: "6px 8px", textAlign: "right" }}>
                  {value < 0 ? `-${fmt(-value)}` : fmt(value)}
                </td>
              </tr>
            ))}
            <tr>
              <td colSpan={3} />
              <td
                style={{
                  padding: "8px 8px",
                  textAlign: "right",
                  fontWeight: "bold",
                  fontSize: "14px",
                }}
              >
                Grand total
              </td>
              <td
                style={{
                  padding: "8px 8px",
                  textAlign: "right",
                  fontWeight: "bold",
                  fontSize: "14px",
                }}
              >
                {fmt(grand)}
              </td>
            </tr>
          </tfoot>
        </table>

        {/* ── Comments ── */}
        {order.comments && (
          <div style={{ marginTop: "20px" }}>
            <div
              style={{
                fontWeight: "bold",
                fontSize: "15px",
                marginBottom: "6px",
              }}
            >
              Comments
            </div>
            <div>{order.comments}</div>
          </div>
        )}
      </div>
    );
  },
);

Invoice.displayName = "Invoice";
