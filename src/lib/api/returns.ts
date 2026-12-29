// lib/api/returns.ts
// Storefront returns and refunds (signed-in shopper's own orders only).
// Contract: "Refunds and returns: frontend integration", sections 6 and 10.11–10.14.
import axiosInstance from "@/lib/axiosInstance";
import { formatAmount } from "@/lib/money";
import { HttpStatusEnum } from "@/const/httpStatus";

/** One line of GET web/returns/order/{orderNumber} */
export interface ReturnableItem {
  orderItemId: number;
  productId: number | null;
  name: string;
  sku: string | null;
  image: string | null;
  unitPrice: number;
  quantityOrdered: number;
  quantityReturned: number;
  quantityReturnable: number;
}

/** GET web/returns/order/{orderNumber}: what the return form shows */
export interface ReturnForm {
  orderId: string;
  orderNumber: string;
  orderStatus: string;
  currencyCode: string;
  currencySymbol?: string | null;
  isReturnable: boolean;
  // "Returns are not enabled for this store." / "Items can be returned once the
  // order has shipped." / "Every item of this order has already been returned."
  notReturnableReason: string | null;
  returnInstructions: string | null;
  returnReasons: string[];
  returnActions: string[];
  items: ReturnableItem[];
}

export interface SubmitReturnBody {
  items: { orderItemId: number; quantity: number }[];
  reason?: string;
  returnAction?: string;
  comments?: string; // max 255
}

export interface RefundItem {
  itemType: string; // "PRODUCT" | "ORDER" | "SHIPPING" | "HANDLING" | …
  itemId: number | null;
  productId: number | null;
  name: string;
  quantity: number | null;
  requestedAmount: number;
  returnedToStock?: boolean;
}

export interface RefundPayment {
  id: number;
  providerId: string;
  providerDescription: string;
  amount: number;
  offline: boolean;
  action?: string;
  isDeclined: boolean;
  declinedMessage: string | null;
  transactionId?: string | null;
}

export interface Refund {
  id: number;
  orderId: string;
  returnRequestId: number | null;
  reason: string | null;
  totalAmount: number;
  totalTax?: number;
  currencyCode: string;
  createdAt: string;
  createdAtIso?: string | null;
  items: RefundItem[];
  payments: RefundPayment[];
}

/** GET web/refunds/order/{orderNumber} */
export interface OrderRefunds {
  orderId: string;
  orderNumber: string;
  status: string;
  currencyCode: string;
  currencySymbol?: string | null;
  orderTotal: number;
  refundedAmount: number;
  availableFunds: number;
  refunds: Refund[];
}

export interface ReturnRequestItem {
  orderItemId: number;
  productId: number | null;
  name: string;
  sku: string | null;
  image: string | null;
  imageUrl: string | null;
  // Product page path; not in the documented response, used when sent
  productUrl?: string | null;
  unitPrice: number;
  quantity: number;
  refundedQuantity: number;
}

/** A return as GET web/returns, GET web/returns/{id} and the submit return it */
export interface ReturnRequest {
  id: number;
  orderId: string;
  orderNumber: string;
  orderStatus: string;
  status: string; // Pending, Received, Authorized, Item(s) Repaired, …
  reason: string | null;
  returnAction: string | null;
  comments: string | null;
  isWholeOrder: boolean;
  currencyCode: string;
  currencySymbol?: string | null;
  items: ReturnRequestItem[];
  refunds: Refund[];
  createdAt: string;
  createdAtIso?: string | null;
  updatedAtIso?: string | null;
}

export interface ReturnsPage {
  returns: ReturnRequest[];
  meta: { currentPage: number; lastPage: number; total: number };
}

const enc = (orderNumber: string | number) =>
  encodeURIComponent(String(orderNumber));

export const fetchReturnForm = async (
  orderNumber: string | number,
): Promise<ReturnForm> => {
  const res = await axiosInstance.get(`web/returns/order/${enc(orderNumber)}`);
  return res.data.data;
};

export const submitReturn = async (
  orderNumber: string | number,
  body: SubmitReturnBody,
): Promise<ReturnRequest> => {
  const res = await axiosInstance.post(
    `web/returns/order/${enc(orderNumber)}`,
    body,
  );
  return res.data.data;
};

export const fetchMyReturns = async (
  page = 1,
  perPage = 20,
): Promise<ReturnsPage> => {
  const res = await axiosInstance.get("web/returns", {
    params: { page, perPage },
  });
  const returns: ReturnRequest[] = Array.isArray(res.data?.data)
    ? res.data.data
    : [];
  const meta = res.data?.meta ?? {};
  return {
    returns,
    meta: {
      currentPage: Number(meta.currentPage) || page,
      lastPage: Number(meta.lastPage) || 1,
      total: Number(meta.total) || returns.length,
    },
  };
};

export const fetchReturn = async (
  id: string | number,
): Promise<ReturnRequest> => {
  const res = await axiosInstance.get(`web/returns/${enc(id)}`);
  return res.data.data;
};

export const fetchOrderRefunds = async (
  orderNumber: string | number,
): Promise<OrderRefunds> => {
  const res = await axiosInstance.get(`web/refunds/order/${enc(orderNumber)}`);
  return res.data.data;
};

// ---------------------------------------------------------------- helpers

/** The API's message, falling back to `fallback` (network errors, 500s) */
export const apiErrorMessage = (err: any, fallback: string): string => {
  const data = err?.response?.data;
  const status = err?.response?.status;
  if (
    status &&
    status < HttpStatusEnum.INTERNAL_SERVER_ERROR &&
    typeof data?.message === "string"
  ) {
    return data.message;
  }
  return fallback;
};

/** 422 field errors as { "items.0.quantity": "Only 1 …", reason: "…" } */
export const apiFieldErrors = (err: any): Record<string, string> => {
  const errors = err?.response?.data?.errors;
  if (!errors || typeof errors !== "object") return {};
  return Object.fromEntries(
    Object.entries(errors).map(([key, value]) => [
      key,
      Array.isArray(value) ? String(value[0] ?? "") : String(value ?? ""),
    ]),
  );
};

/** Amounts are in the order's currency (currencyCode), never converted */
export const formatOrderAmount = (
  amount: number | string | null | undefined,
  currencyCode: string | null | undefined,
  currencySymbol?: string | null,
) =>
  formatAmount(
    Number(amount) || 0,
    currencyCode || "USD",
    currencySymbol || undefined,
  );

/**
 * Item images: other endpoints send absolute URLs; the doc's examples show a
 * storage path ("4/product_images/…") whose host isn't documented, so anything
 * that isn't a URL shows the placeholder instead of a broken image.
 */
export const returnImageSrc = (image: string | null | undefined) =>
  image && /^(https?:)?\/\//i.test(image)
    ? image
    : "/default-product-image.svg";

/** "Dec 18, 2026" from createdAtIso, else createdAt */
export const formatReturnDate = (
  iso: string | null | undefined,
  fallback?: string | null,
) => {
  const raw = iso || fallback?.replace(" ", "T");
  const date = raw ? new Date(raw) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : "-";
};

/** "Credit Card (via Stripe)", "Store credit" … for a refund's payments */
export const refundMethodsLabel = (refund: Refund) =>
  (refund.payments ?? [])
    .map((p) => p.providerDescription || p.providerId)
    .filter(Boolean)
    .join(", ") || "-";

/** "1 × BXG10 Desktop Processor", "Order level refund", "Shipping" … */
export const refundItemLabel = (item: RefundItem) =>
  item.quantity && item.itemType === "PRODUCT"
    ? `${item.quantity} × ${item.name}`
    : item.name;
