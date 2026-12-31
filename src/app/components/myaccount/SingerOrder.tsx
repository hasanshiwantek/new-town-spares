"use client";

import type { ProductOption } from "@/utils/product";
import LineDetails from "@/app/components/Cart/LineDetails";
import { Checkbox } from "@/components/ui/checkbox";
import { DateTimeFormat } from "@/const/appConstants";
import { HttpStatusEnum } from "@/const/httpStatus";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import { fetchOrderShipping } from "@/lib/api/order";
import { fetchOrderRefunds, OrderRefunds } from "@/lib/api/returns";
import axiosInstance from "@/lib/axiosInstance";
import { formatAmount } from "@/lib/money";
import { cn, formatDateTime, formatStoreDate } from "@/lib/utils";
import { addCart, fetchCartList } from "@/redux/slices/cartsSlice";
import { fetchAccountOrders } from "@/redux/slices/myaccountSlice";
import { orderDetailById } from "@/redux/slices/OrderMessage";
import { RootState } from "@/redux/store";
import type { CartError } from "@/utils/cartError";
import { pathHref } from "@/utils/href";
import { errorMessage } from "@/utils/message";
import Image from "next/image";
import Link from "next/link";
import { notFound, useParams, useRouter } from "next/navigation";
import React, { useEffect, useRef, useState } from "react";
import OrderConsignments from "../CheckoutComponent/OrderConsignments";
import OrderStockLines from "../CheckoutComponent/OrderStockLines";
import ProductPrice from "../productprice/ProductPrice";
import {
  addressLine,
  Invoice,
  isMultiAddressOrder,
  orderConsignments,
  orderCurrency,
  orderDisplayCurrencyNote,
  orderFromDetail,
  orderLine,
  orderRemainingStoreCredit,
  orderStoreCredit,
  orderSubtotal,
  orderTotal,
  paymentInstructionsOf,
  paymentLabel,
  refundedQuantity,
  shipmentMethodLabel,
} from "./helpers/OrderDetails";
import ReturnItemsModal from "./ReturnItemsModal";
interface OrderData {
  id: number;
  orderNumber: string;
  status: string;
  totalAmount: string;
  shippingCost: string;
  handlingFee: string;
  shippingCharge: string;
  showHandlingFeeSeparately?: boolean;
  currencyCode?: string;
  currencySymbol?: string;
  // Currency the shopper saw at checkout (differs for display-only currencies)
  displayCurrencyCode?: string;
  displayCurrencySymbol?: string;
  displayExchangeRate?: string;
  manualDiscount?: number;
  discountAmount?: number;
  // Store credit used on the order (the total is already less this)
  storeCredit?: number | string | null;
  couponCode?: string;
  // What store credit paid, and the payment method with it, e.g.
  // "Cash on delivery / Store Credit ($20.00)" (null: no store credit)
  storeCreditAmount?: number;
  paymentMethodDisplay?: string | null;
  // When backordered items ship, as it was when the order was placed
  backorderShippingExpectationMessage?: string | null;
  createdAt?: string | null;
  createdAtIso?: string | null;
  // web/orders/order-detail's method; `method` is its name (orderFromDetail)
  paymentMethod?: { method?: string | null; [key: string]: any } | null;
  billingInformation: {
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
    paymentMethod?: string | null;
  };
  products: Array<{
    id: number;
    name: string;
    sku: string;
    price: string;
    msrp: string;
    // What the customer chose
    productOptions?: ProductOption[] | null;
    image: Array<{
      path: string;
      isPrimary: number;
      altText: string;
    }>;
  }>;
  shippingDestinations: Array<{
    address: {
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
    };
    products: Array<{
      productId: number;
      quantity: number;
      price: string;
    }>;
  }>;
}

/** One shipment of web/orders/order-detail's `shipments` */
interface OrderShipment {
  id: number;
  dateShipped?: string | null;
  dateShippedFormatted?: string | null;
  trackingNumber?: string | null;
  trackingCarrier?: string | null;
  trackingUrl?: string | null;
  shippingMethodName?: string | null;
}

/** A "Label: value" line of the top band; the value wraps under the label */
const DetailRow = ({
  label,
  children,
}: {
  label: string;
  children?: React.ReactNode;
}) => (
  <div className="clear-both">
    <dt className="float-left mr-[5px]">{label}:</dt>
    <dd className="m-0">{children}</dd>
  </div>
);

const SingleOrder = () => {
  const params = useParams();
  const orderNumber = params?.slug as string;
  const dispatch = useAppDispatch();
  const router = useRouter();
  const [order, setOrder] = useState<OrderData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [orderNotFound, setOrderNotFound] = useState(false);
  const invoiceRef = useRef<HTMLDivElement>(null);
  // Offline methods: how to pay (bank details, check or delivery notes)
  const [paymentInstructions, setPaymentInstructions] = useState<string | null>(
    null,
  );
  // Shipments of this order with tracking (web/orders/order-detail)
  const [shipments, setShipments] = useState<OrderShipment[]>([]);

  // This order in web/customers/my-orders: isReturnable, returnRequest and
  // createdAtFormatted (store time) are only there, not in order-detail
  const { order: accountOrders, error: accountOrdersError } = useAppSelector(
    (state: RootState) => state.myaccount,
  );
  const accountOrder = accountOrders?.orders?.find(
    (item: any) => String(item?.orderNumber) === String(orderNumber),
  );
  const returnRequest = accountOrder?.returnRequest;
  useEffect(() => {
    dispatch(fetchAccountOrders());
  }, [dispatch]);

  // GET web/refunds/order/{n}: how many of each item were refunded
  const [refunds, setRefunds] = useState<OrderRefunds | null>(null);
  const [returnModalOpen, setReturnModalOpen] = useState(false);
  const [returnSubmitted, setReturnSubmitted] = useState(false);
  // Products ticked for "Reorder"
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [reordering, setReordering] = useState(false);

  useEffect(() => {
    if (!orderNumber) return;
    fetchOrderRefunds(orderNumber)
      .then(setRefunds)
      .catch(() => setRefunds(null));
  }, [orderNumber]);

  // The invoices endpoint takes the order's database id, not its order number
  const handlePrint = async (orderId: number | undefined) => {
    if (!orderId) {
      errorMessage("Unable to print invoice.");
      return;
    }
    try {
      const response = await axiosInstance.get(
        `web/orders/customer/invoices/${orderId}`,
        {
          responseType: "blob",
        },
      );

      const blob = new Blob([response.data], {
        type: "application/pdf",
      });

      const url = window.URL.createObjectURL(blob);

      const printWindow = window.open(url, "_blank");

      if (!printWindow) {
        errorMessage("Please allow popups to print the invoice.");
        return;
      }

      printWindow.onload = () => {
        printWindow.print();
      };
    } catch (error) {
      console.error("Invoice print error:", error);
      errorMessage("Unable to print invoice.");
    }
  };

  // Adds the ticked items, in the quantities ordered, and opens the cart. A
  // multi-address order lists its items per address, without checkboxes: all
  // of them are added.
  const handleReorder = async () => {
    const multiAddress = isMultiAddressOrder(order);
    const lines = (order?.products ?? []).filter((item) =>
      multiAddress ? item.id != null : selectedIds.includes(item.id),
    );
    const items = lines.filter(
      (item, index) =>
        lines.findIndex((other) => other.id === item.id) === index,
    );
    if (!items.length) {
      errorMessage("Please select one or more items to reorder.");
      return;
    }

    setReordering(true);
    let added = 0;
    // One at a time: each request changes the same cart
    for (const item of items) {
      // The order keeps the choices as text only: they have to be made again
      if (item.productOptions?.length) {
        errorMessage(
          `${item.name}: open the product and choose its options to order it again.`,
        );
        continue;
      }
      // One line per address; otherwise orderLine has the product's total
      const quantity = multiAddress
        ? lines
            .filter((line) => line.id === item.id)
            .reduce((sum, line) => sum + orderLine(order, line).quantity, 0)
        : orderLine(order, item).quantity;
      try {
        await dispatch(
          addCart({ data: { productId: item.id, quantity } }),
        ).unwrap();
        added += 1;
      } catch (err) {
        const reason = (err as Partial<CartError>)?.message;
        errorMessage(`${item.name}: ${reason || "Failed to add to cart"}`);
      }
    }
    if (added > 0) {
      // Stays disabled until the cart opens, so a second click can't add twice
      dispatch(fetchCartList());
      router.push("/cart");
    } else {
      setReordering(false);
    }
  };

  useEffect(() => {
    const loadOrderDetails = async () => {
      if (!orderNumber) {
        setError("Order number not found");
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        const [res, shipping] = await Promise.all([
          dispatch(orderDetailById({ orderId: orderNumber })).unwrap(),
          fetchOrderShipping(orderNumber).catch(() => null),
        ]);

        const detail = res?.data;
        if (detail?.orderNumber) {
          setOrder(orderFromDetail(detail, shipping));
          setPaymentInstructions(paymentInstructionsOf(detail.paymentMethod));
          setShipments(Array.isArray(detail.shipments) ? detail.shipments : []);
        } else {
          setError("Order not found");
        }
      } catch (err: any) {
        // No such order (or not this customer's): the 404 page
        if (err?.status === HttpStatusEnum.NOT_FOUND) {
          setOrderNotFound(true);
          return;
        }
        setError("Failed to load order details");
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    loadOrderDetails();
  }, [orderNumber]);

  // notFound() renders the store's 404 page; it has to be called while
  // rendering, not in the effect that loaded the order
  if (orderNotFound) notFound();

  if (loading) {
    return (
      <div className="py-6 max-w-full mx-auto flex items-center justify-center min-h-[400px]">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-4 border-b-blue-600 border-gray-300 mb-4"></div>
          <p className="text-gray-600">Loading order details...</p>
        </div>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="py-6 max-w-full mx-auto">
        <div className="border rounded-md p-6 text-center text-red-600">
          {error || "Order not found"}
        </div>
      </div>
    );
  }

  // // Calculate subtotal from products
  // const subtotal =
  //   order.shippingDestinations[0]?.products.reduce(
  //     (sum, item) => sum + parseFloat(item.price) * item.quantity,
  //     0
  //   ) || 0;

  const shippingCost = order?.showHandlingFeeSeparately
    ? parseFloat(order.shippingCharge)
    : parseFloat(order.shippingCost);
  const handlingFee =
    order?.showHandlingFeeSeparately && Number(order?.handlingFee) > 0
      ? parseFloat(order.handlingFee)
      : 0;
  const manualDiscount = Number(order?.manualDiscount) || 0;
  const coupon = {
    couponCode: order?.couponCode,
    discountAmount: Number(order?.discountAmount),
  };
  const storeCredit = orderStoreCredit(order);
  const remainingStoreCredit = orderRemainingStoreCredit(order);
  const total = orderTotal(order);
  // Amounts are shown in the order's own currency, not converted
  const currencyProps = orderCurrency(order);
  const displayCurrencyNote = orderDisplayCurrencyNote(order);
  const subtotal = orderSubtotal(
    order,
    (order.products ?? []).reduce((sum, item) => {
      const { quantity, price } = orderLine(order, item);
      return sum + price * quantity;
    }, 0),
  );

  const paymentMethodName =
    order.paymentMethod?.method || order.billingInformation?.paymentMethod;

  // Blank until my-orders answers, not the browser's date first
  const orderDate =
    accountOrder || accountOrders || accountOrdersError
      ? formatStoreDate(
          accountOrder?.createdAtFormatted,
          order.createdAtIso ?? order.createdAt,
        )
      : "";
  const shippingAddress = order.shippingDestinations?.[0]?.address;
  const billingAddress = order.billingInformation;
  // Multi-address order: one block per shipping address, with its tracking
  const consignments = isMultiAddressOrder(order)
    ? orderConsignments(order)
    : [];
  const money = (amount: number) =>
    formatAmount(amount, currencyProps.currency, currencyProps.symbol);

  const blockTypography = "text-[15px] leading-[22.5px] text-text-secondary";
  const blockClass = cn(
    blockTypography,
    "w-full p-[21px] border-b border-line min-[801px]:w-1/2 min-[1261px]:w-auto min-[1261px]:min-w-0 min-[1261px]:flex-1 min-[1261px]:border-b-0 min-[1261px]:p-0",
  );
  const actionsBlockClass = cn(
    blockTypography,
    "w-full p-[21px] min-[801px]:pb-0 min-[1261px]:w-[120px] min-[1261px]:shrink-0 min-[1261px]:p-0",
  );
  const blockHeading =
    "text-[13px] leading-[15.6px] capitalize text-text-secondary mb-[5px] pb-[5px]";
  const summaryRow =
    "overflow-hidden text-[14px] leading-[21px] text-text-secondary py-[5px] border-t border-line first-of-type:border-t-0";

  return (
    <div className="max-w-[800px] mx-auto text-text-secondary">
      {/* Sidebar band — Order Details / Ship To / Bill To / Shipping Details / Actions.
          A bordered white card in a horizontal flex row on desktop, stacked
          full-width below 801 (matches live .order-details-sidebar). */}
      <div className="hidden print:block">
        <Invoice
          ref={invoiceRef}
          order={{
            ...order,
            createdAtFormatted: accountOrder?.createdAtFormatted,
          }}
        />
      </div>
      <div className="bg-card-bg border border-line mb-[21px] w-full min-[801px]:flex min-[801px]:flex-wrap min-[801px]:pb-[21px] min-[1261px]:flex-nowrap min-[1261px]:p-[21px]">
        {/* Order Details */}
        <section className={blockClass}>
          <h6 className={blockHeading}>Order Details</h6>
          <dl className="pr-[11px] overflow-hidden">
            <DetailRow label="Order status">{order.status}</DetailRow>
            <DetailRow label="Order date">{orderDate}</DetailRow>
            <DetailRow label="Order total">
              <ProductPrice price={total} inline={true} {...currencyProps} />
            </DetailRow>
            {(order.paymentMethodDisplay || paymentMethodName) && (
              <DetailRow label="Payment method">
                {order.paymentMethodDisplay ||
                  paymentLabel(paymentMethodName ?? "")}
              </DetailRow>
            )}
            {displayCurrencyNote && (
              <p className="clear-both text-[12px] text-text-subtle m-0">
                {displayCurrencyNote}
              </p>
            )}
          </dl>
          {returnRequest && (
            <dl className="mt-[15px] pr-[11px] overflow-hidden">
              <DetailRow label="Return">
                <Link
                  href={pathHref("/my-account/returns/", returnRequest.id)}
                  className="underline hover:text-confirmation"
                >
                  #{returnRequest.id}
                </Link>
              </DetailRow>
              <DetailRow label="Return status">
                {returnRequest.status || "Pending"}
              </DetailRow>
              <DetailRow label="Return reason">
                {returnRequest.reason || "-"}
              </DetailRow>
              <DetailRow label="Return requested">
                {formatStoreDate(
                  returnRequest.createdAtFormatted,
                  returnRequest.createdAtIso ?? returnRequest.createdAt,
                )}
              </DetailRow>
            </dl>
          )}
          {paymentInstructions && (
            <div className="clear-both mt-[15px] pr-[11px]">
              <p className="m-0 mb-[5px] text-confirmation">
                Here&apos;s how to pay for your order:
              </p>
              <p className="m-0 whitespace-pre-line">{paymentInstructions}</p>
            </div>
          )}
        </section>

        {/* Ship To */}
        <section className={blockClass}>
          <h6 className={blockHeading}>Ship To</h6>
          {consignments.length > 0 ? (
            <ul className="list-none p-0 m-0">
              <li className="font-semibold">{consignments.length} addresses</li>
              {consignments.map((c) => (
                <li key={c.id} className="mt-[5px]">
                  {c.sequence}. {addressLine(c.address)}
                </li>
              ))}
            </ul>
          ) : !shippingAddress ? (
            <p className="m-0">-</p>
          ) : (
            <ul className="list-none p-0 m-0">
              <li>
                {shippingAddress?.firstName} {shippingAddress?.lastName}
              </li>
              {shippingAddress?.companyName && (
                <li>{shippingAddress.companyName}</li>
              )}
              <li>{shippingAddress?.addressLine1}</li>
              {shippingAddress?.addressLine2 && (
                <li>{shippingAddress.addressLine2}</li>
              )}
              <li>
                {shippingAddress?.city}, {shippingAddress?.state}{" "}
                {shippingAddress?.zip}
              </li>
              <li>{shippingAddress?.country}</li>
            </ul>
          )}
        </section>

        {/* Bill To */}
        <section className={blockClass}>
          <h6 className={blockHeading}>Bill To</h6>
          <ul className="list-none p-0 m-0">
            <li>
              {billingAddress.firstName} {billingAddress.lastName}
            </li>
            {billingAddress.companyName && (
              <li>{billingAddress.companyName}</li>
            )}
            <li>{billingAddress.addressLine1}</li>
            {billingAddress.addressLine2 && (
              <li>{billingAddress.addressLine2}</li>
            )}
            <li>
              {billingAddress.city}, {billingAddress.state} {billingAddress.zip}
            </li>
            <li>{billingAddress.country}</li>
          </ul>
        </section>

        {/* Shipping Details: one group per shipment. Without shipments the empty
            block keeps Actions on the right (hidden below 801). */}
        {shipments.length > 0 ? (
          <section className={blockClass}>
            <h6 className={blockHeading}>Shipping Details</h6>
            {shipments.map((shipment, index) => (
              <dl
                key={shipment.id ?? index}
                className="pr-[11px] overflow-hidden"
              >
                <DetailRow label="Date Shipped">
                  {formatDateTime(
                    shipment.dateShipped,
                    DateTimeFormat.ORDINAL_DATE,
                    shipment.dateShippedFormatted || "-",
                  )}
                </DetailRow>
                <DetailRow label="Shipping Method">
                  {shipmentMethodLabel(shipment)}
                </DetailRow>
                <DetailRow label="Tracking ID">
                  {shipment.trackingNumber && shipment.trackingUrl ? (
                    <a
                      href={shipment.trackingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block max-w-full wrap-break-word underline hover:text-confirmation"
                    >
                      {shipment.trackingNumber}
                    </a>
                  ) : (
                    <span className="inline-block max-w-full wrap-break-word">
                      {shipment.trackingNumber}
                    </span>
                  )}
                </DetailRow>
              </dl>
            ))}
          </section>
        ) : (
          <section
            className={cn(blockClass, "hidden min-[801px]:block")}
            aria-hidden="true"
          />
        )}

        {/* Actions */}
        <section className={actionsBlockClass}>
          <h6 className={blockHeading}>Actions</h6>
          <button
            type="button"
            onClick={handleReorder}
            disabled={reordering}
            className="font-button h-[40px] w-full rounded-[4px] bg-confirmation text-[14px] text-text-on-brand transition-colors hover:bg-confirmation-hover-light disabled:cursor-not-allowed! disabled:opacity-50"
          >
            {reordering ? "Adding..." : "Reorder"}
          </button>
        </section>
      </div>

      {/* Items list (left, ~80%) + Order Summary (right, 250px); stacks <801 */}
      <div className="min-[801px]:flex min-[801px]:items-start">
        {/* Items */}
        <div className="mb-[21px] min-[801px]:mb-0 min-[801px]:flex-1 min-[801px]:min-w-0 min-[801px]:pr-[21px]">
          {consignments.length > 0 ? (
            <OrderConsignments
              consignments={consignments}
              money={money}
              showTracking
            />
          ) : (
            <div className="border border-line bg-card-bg grid grid-cols-[40px_100px_minmax(0,1fr)]">
              {/* Items-shipped-to header spans all 3 columns */}
              <div className="col-span-3 p-[21px] border-b border-line">
                <h5 className="text-[15px] leading-[18px] text-text-secondary">
                  Items shipped to{" "}
                  {[
                    shippingAddress?.addressLine1,
                    shippingAddress?.addressLine2,
                    shippingAddress?.city,
                    shippingAddress?.state,
                    shippingAddress?.zip,
                    shippingAddress?.country,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </h5>
              </div>

              {(order.products ?? []).map((item, index, list) => {
                const { quantity, price } = orderLine(order, item);
                const primaryImage = (
                  Array.isArray(item.image) ? item.image : []
                ).find((img) => img.isPrimary === 1);
                const refunded = refundedQuantity(refunds?.refunds, item);
                const rowBorder =
                  index !== list.length - 1 && "border-b border-line";
                return (
                  <React.Fragment key={(item as any).orderItemId ?? item.id}>
                    <div
                      className={cn(
                        "flex items-center justify-center py-[21px]",
                        rowBorder,
                      )}
                    >
                      <Checkbox
                        checked={selectedIds.includes(item.id)}
                        onCheckedChange={(checked) =>
                          setSelectedIds((ids) =>
                            checked === true
                              ? [...ids, item.id]
                              : ids.filter((id) => id !== item.id),
                          )
                        }
                        aria-label={`Select ${item.name} to reorder`}
                        className="size-[16px] rounded-[3px] border-line bg-card-bg shadow-none data-[state=checked]:border-confirmation data-[state=checked]:bg-confirmation [&_svg]:size-[12px]"
                      />
                    </div>
                    <div
                      className={cn("flex items-center py-[21px]", rowBorder)}
                    >
                      <div className="relative w-[90px] h-[50px]">
                        <Image
                          fill
                          className="object-contain"
                          src={
                            primaryImage?.path || "/default-product-image.svg"
                          }
                          alt={primaryImage?.altText || item.name}
                        />
                      </div>
                    </div>
                    <div
                      className={cn(
                        "flex min-w-0 flex-col justify-center py-[21px] pr-[21px]",
                        rowBorder,
                      )}
                    >
                      <h5 className="text-[15px] leading-[18px] text-text-secondary wrap-break-word">
                        {quantity} × {item.name}
                      </h5>
                      {refunded > 0 && (
                        <p className="m-0 mt-[7px] text-[14px] leading-[21px] text-text-disabled">
                          ({refunded} refunded)
                        </p>
                      )}
                      <LineDetails item={item} />
                      <OrderStockLines product={item} className="mt-[7px]" />
                      <ProductPrice
                        price={price}
                        inline={true}
                        {...currencyProps}
                        className="font-semibold! text-confirmation"
                      />
                    </div>
                  </React.Fragment>
                );
              })}
            </div>
          )}
        </div>

        {/* Order Summary */}
        <div className="border border-line bg-card-bg p-[21px] min-[801px]:w-[250px] min-[801px]:shrink-0">
          <h6 className="text-[13px] leading-[15.6px] uppercase text-text-secondary mb-[11px]">
            Order Summary
          </h6>

          <div className={summaryRow}>
            <span>Subtotal:</span>
            <span className="float-right">
              <ProductPrice price={subtotal} inline={true} {...currencyProps} />
            </span>
          </div>
          {manualDiscount > 0 && (
            <div className={summaryRow}>
              <span>Discount:</span>
              <span className="float-right">
                -
                <ProductPrice
                  price={manualDiscount}
                  inline={true}
                  {...currencyProps}
                />
              </span>
            </div>
          )}
          {coupon?.couponCode && (
            <div
              className={cn(
                summaryRow,
                "flex items-start justify-between gap-[10px]",
              )}
            >
              <span className="min-w-0">
                <span className="block">Coupon:</span>
                <span
                  className="block text-[11px] leading-[16px] text-text-subtle break-all"
                  title={coupon.couponCode}
                >
                  ({coupon.couponCode})
                </span>
              </span>
              <span className="shrink-0 whitespace-nowrap">
                -
                <ProductPrice
                  price={coupon.discountAmount || 0}
                  inline={true}
                  {...currencyProps}
                />
              </span>
            </div>
          )}
          {shippingCost > 0 && (
            <div className={summaryRow}>
              <span>Shipping:</span>
              <span className="float-right">
                <ProductPrice
                  price={shippingCost}
                  inline={true}
                  {...currencyProps}
                />
              </span>
            </div>
          )}
          {handlingFee > 0 && (
            <div className={summaryRow}>
              <span>Handling:</span>
              <span className="float-right">
                <ProductPrice
                  price={handlingFee}
                  inline={true}
                  {...currencyProps}
                />
              </span>
            </div>
          )}
          {storeCredit > 0 && (
            <div className={summaryRow}>
              <span>Store credit:</span>
              <span className="float-right">
                -
                <ProductPrice
                  price={storeCredit}
                  inline={true}
                  {...currencyProps}
                />
              </span>
            </div>
          )}
          <div className={cn(summaryRow, "font-semibold border-t border-line")}>
            <span>Grand total:</span>
            <span className="float-right">
              <ProductPrice price={total} inline={true} {...currencyProps} />
            </span>
          </div>
          {remainingStoreCredit && (
            <p className="py-[5px] text-[13px] leading-[19.5px] text-text-subtle">
              Remaining store credit: {remainingStoreCredit}
            </p>
          )}
          {order.backorderShippingExpectationMessage && (
            <p className="py-[5px] text-[13px] leading-[19.5px] text-text-subtle">
              {order.backorderShippingExpectationMessage}
            </p>
          )}

          <button
            className="mt-[5px] w-full bg-card-bg text-text-secondary border border-line rounded-[4px] h-[39px] text-[14px] hover:border-text-disabled"
            onClick={() => handlePrint(order?.id)}
          >
            Print Invoice
          </button>
          {accountOrder?.isReturnable && (
            <button
              className="mt-[7px] w-full bg-card-bg text-text-secondary border border-line rounded-[4px] h-[39px] text-[14px] hover:border-confirmation hover:text-confirmation"
              onClick={() => setReturnModalOpen(true)}
            >
              Return Items?
            </button>
          )}
          {returnSubmitted && (
            <p className="mt-[7px] text-[13px] leading-[19.5px] text-text-secondary">
              Your return request was sent.{" "}
              <Link href="/my-account/returns" className="underline">
                View your returns
              </Link>
            </p>
          )}
        </div>
      </div>

      <ReturnItemsModal
        isOpen={returnModalOpen}
        onClose={() => setReturnModalOpen(false)}
        orderNumber={order.orderNumber || orderNumber}
        onSuccess={() => {
          setReturnSubmitted(true);
          dispatch(fetchAccountOrders()); // its status (and the button goes)
        }}
      />
    </div>
  );
};

export default SingleOrder;
