"use client";

import { DateTimeFormat } from "@/const/appConstants";
import { useAppDispatch } from "@/hooks/useReduxHooks";
import axiosInstance from "@/lib/axiosInstance";
import { cn, formatDateTime } from "@/lib/utils";
import { fetchOrderDetails } from "@/redux/slices/cartsSlice";
import { errorMessage } from "@/utils/message";
import Image from "next/image";
import { useParams } from "next/navigation";
import React, { useEffect, useRef, useState } from "react";
import ProductPrice from "../productprice/ProductPrice";
import {
  Invoice,
  orderCurrency,
  orderDisplayCurrencyNote,
  orderLine,
  orderSubtotal,
  orderTotal,
  paymentInstructionsOf,
  paymentLabel,
} from "./helpers/OrderDetails";
import {
  fetchOrderRefunds,
  fetchReturnForm,
  formatOrderAmount,
  OrderRefunds,
  ReturnForm,
} from "@/lib/api/returns";
import RefundList from "./RefundList";
import ReturnItemsModal from "./ReturnItemsModal";
import Link from "next/link";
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
  couponCode?: string;
  createdAt?: string | null;
  createdAtIso?: string | null;
  // Name only ("Bank deposit", "Google Pay"); the offline instructions come
  // from web/orders/order-detail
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

const SingleOrder = () => {
  const params = useParams();
  const orderNumber = params?.slug as string;
  const dispatch = useAppDispatch();
  const [order, setOrder] = useState<OrderData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const invoiceRef = useRef<HTMLDivElement>(null);
  // Offline methods: how to pay (bank details, check or delivery notes)
  const [paymentInstructions, setPaymentInstructions] = useState<string | null>(
    null,
  );
  // Shipments of this order with tracking (web/orders/order-detail)
  const [shipments, setShipments] = useState<OrderShipment[]>([]);

  // GET web/returns/order/{n}: the "Return Items" button shows only when
  // isReturnable. GET web/refunds/order/{n}: refunded amount and each refund.
  const [returnForm, setReturnForm] = useState<ReturnForm | null>(null);
  const [refunds, setRefunds] = useState<OrderRefunds | null>(null);
  const [returnModalOpen, setReturnModalOpen] = useState(false);
  const [returnSubmitted, setReturnSubmitted] = useState(false);

  const loadReturnForm = React.useCallback(() => {
    if (!orderNumber) return;
    fetchReturnForm(orderNumber)
      .then(setReturnForm)
      .catch(() => setReturnForm(null)); // no button: the order still shows
  }, [orderNumber]);

  useEffect(() => {
    if (!orderNumber) return;
    fetchOrderRefunds(orderNumber)
      .then(setRefunds)
      .catch(() => setRefunds(null));
  }, [orderNumber]);

  // Returns are offered on Completed orders only: no form request otherwise
  const orderStatus = order?.status;
  useEffect(() => {
    if (orderStatus === "Completed") loadReturnForm();
    else setReturnForm(null);
  }, [orderStatus, loadReturnForm]);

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

  useEffect(() => {
    const loadOrderDetails = async () => {
      if (!orderNumber) {
        setError("Order number not found");
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        const res = await dispatch(
          fetchOrderDetails({ orderId: orderNumber }),
        ).unwrap();

        if (res?.order?.length > 0) {
          const loaded = res.order[0];
          setOrder(loaded); // ✔ correctly set order
          // order-details has only the method's name: the instructions
          // are on order-detail (used if order-details ever sends them)
          // order-detail also has the shipments with their tracking.
          const own = paymentInstructionsOf(loaded?.paymentMethod);
          if (own) setPaymentInstructions(own);
          axiosInstance
            .get("web/orders/order-detail", {
              params: { orderId: orderNumber },
            })
            .then((detail) => {
              const data = detail?.data?.data;
              if (!own)
                setPaymentInstructions(
                  paymentInstructionsOf(data?.paymentMethod),
                );
              setShipments(
                Array.isArray(data?.shipments) ? data.shipments : [],
              );
            })
            .catch(() => {
              // No instructions or tracking to show: the rest of the order is there
            });
        } else {
          setError("Order not found");
        }
      } catch (err) {
        setError("Failed to load order details");
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    loadOrderDetails();
  }, [orderNumber]);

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

  const shippingAddress = order.shippingDestinations?.[0]?.address;
  const billingAddress = order.billingInformation;

  const blockTypography = "text-[15px] leading-[22.5px] text-[#333333]";
  const blockClass = `${blockTypography} w-full p-[21px] border-b border-[#ebebeb] min-[801px]:w-1/2 min-[1261px]:w-auto min-[1261px]:flex-1 min-[1261px]:border-b-0 min-[1261px]:p-0`;

  const actionsBlockClass = `${blockTypography} w-full p-[21px] pb-0 min-[801px]:w-full min-[801px]:flex-[1_0_auto] min-[1261px]:max-w-[120px] min-[1261px]:p-0`;
  const blockHeading =
    "text-[13px] leading-[15.6px] capitalize text-[#333333] mb-[5px] pb-[5px]";
  const summaryRow =
    "overflow-hidden text-[14px] leading-[21px] text-[#333333] mb-[5px] pt-[5px]";

  return (
    <div className="max-w-[800px] mx-auto text-[#333333]">
      {/* Sidebar band — Order Details / Ship To / Bill To / (spacer) / Actions.
          A bordered white card in a horizontal flex row on desktop, stacked
          full-width below 801 (matches live .order-details-sidebar). */}
      <div className="hidden print:block">
        <Invoice ref={invoiceRef} order={order} />
      </div>
      <div className="bg-white border border-[#ebebeb] mb-[21px] w-full min-[801px]:flex min-[801px]:flex-wrap min-[801px]:pb-[21px] min-[1261px]:flex-nowrap min-[1261px]:p-[21px]">
        {/* Order Details */}
        <section className={blockClass}>
          <h6 className={blockHeading}>Order Details</h6>
          <dl className="pr-[11px] overflow-hidden">
            <div className="clear-both">
              <dt className="float-left mr-[5px]">Order status:</dt>
              <dd className="m-0">{order.status}</dd>
            </div>
            <div className="clear-both">
              <dt className="float-left mr-[5px]">Order date:</dt>
              <dd className="m-0">
                {formatDateTime(
                  order?.createdAtIso ?? order?.createdAt,
                  DateTimeFormat.MEDIUM_DATE,
                  "",
                )}
              </dd>
            </div>
            <div className="clear-both">
              <dt className="float-left mr-[5px]">Order total:</dt>
              <dd className="m-0">
                <ProductPrice price={total} inline={true} {...currencyProps} />
              </dd>
            </div>
            {paymentMethodName && (
              <div className="clear-both">
                <dt className="float-left mr-[5px]">Payment method:</dt>
                <dd className="m-0">{paymentLabel(paymentMethodName)}</dd>
              </div>
            )}
            {displayCurrencyNote && (
              <p className="clear-both text-[12px] text-[#757575] m-0">
                {displayCurrencyNote}
              </p>
            )}
          </dl>
          {paymentInstructions && (
            <div className="clear-both mt-[15px] pr-[11px]">
              <p className="m-0 mb-[5px] text-[#757575]">
                Here&apos;s how to pay for your order:
              </p>
              <p className="m-0 whitespace-pre-line">{paymentInstructions}</p>
            </div>
          )}
        </section>

        {/* Ship To */}
        <section className={blockClass}>
          <h6 className={blockHeading}>Ship To</h6>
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

        {/* Spacer — live has an empty block that pushes Actions to the right
            (>=1261) / fills the wrap grid (801-1260). Hidden below 801. */}
        <section
          className={`${blockClass} hidden min-[801px]:block`}
          aria-hidden="true"
        />
      </div>

      {/* Items list (left, ~80%) + Order Summary (right, 250px); stacks <801 */}
      <div className="min-[801px]:flex min-[801px]:items-start">
        {/* Items */}
        <div className="mb-[21px] min-[801px]:mb-0 min-[801px]:flex-1 min-[801px]:min-w-0 min-[801px]:pr-[21px]">
          <div className="border border-[#ebebeb] bg-white grid grid-cols-[40px_100px_minmax(0,1fr)]">
            {/* Items-shipped-to header spans all 3 columns */}
            <div className="col-span-3 p-[21px] border-b border-[#ebebeb]">
              <h5 className="text-[15px] leading-[18px] text-[#333333]">
                Items shipped to {shippingAddress?.addressLine1},{" "}
                {shippingAddress?.city}, {shippingAddress?.state},{" "}
                {shippingAddress?.zip}, {shippingAddress?.country}
              </h5>
            </div>

            {(order.products ?? []).map((item, index, list) => {
              const { quantity, price } = orderLine(order, item);
              const primaryImage = (
                Array.isArray(item.image) ? item.image : []
              ).find((img) => img.isPrimary === 1);
              const notLast = index !== list.length - 1;
              const rowBorder = notLast ? "border-b border-[#ebebeb]" : "";
              return (
                <React.Fragment key={item.id}>
                  <div
                    className={`flex items-center justify-center py-[21px] ${rowBorder}`}
                  ></div>
                  <div className={`flex items-center py-[21px] ${rowBorder}`}>
                    <div className="relative w-[90px] h-[50px]">
                      <Image
                        fill
                        className="object-contain"
                        src={primaryImage?.path || "/default-product-image.svg"}
                        alt={primaryImage?.altText || item.name}
                      />
                    </div>
                  </div>
                  <div
                    className={`flex flex-col justify-center py-[21px] pr-[21px] ${rowBorder}`}
                  >
                    <h5 className="text-[15px] leading-[18px] text-[#333333]">
                      {quantity} × {item.sku} - {item.name}
                    </h5>
                    <div className="text-[15px] leading-[22.5px] text-[#FF482E]">
                      <ProductPrice
                        price={price * quantity}
                        inline={true}
                        {...currencyProps}
                      />
                    </div>
                  </div>
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {/* Order Summary */}
        <div className="border border-[#ebebeb] bg-white p-[21px] min-[801px]:w-[250px] min-[801px]:shrink-0">
          <h6 className="text-[13px] leading-[15.6px] uppercase text-[#333333] mb-[11px]">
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
                  className="block text-[11px] leading-[16px] text-[#757575] break-all"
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
          {handlingFee ? (
            <div className={summaryRow}>
              <span>Handling Fee:</span>
              <span className="float-right">
                <ProductPrice
                  price={handlingFee}
                  inline={true}
                  {...currencyProps}
                />
              </span>
            </div>
          ) : (
            <></>
          )}
          <div
            className={cn(
              summaryRow,
              "font-semibold border-t border-[#ebebeb]",
            )}
          >
            <span>Grand total:</span>
            <span className="float-right">
              <ProductPrice price={total} inline={true} {...currencyProps} />
            </span>
          </div>
          {refunds && Number(refunds.refundedAmount) > 0 && (
            <div className={summaryRow}>
              <span>Refunded:</span>
              <span className="float-right">
                -
                {formatOrderAmount(
                  refunds.refundedAmount,
                  refunds.currencyCode,
                  refunds.currencySymbol,
                )}
              </span>
            </div>
          )}

          <button
            className="mt-[5px] w-full bg-white text-[#333333] border border-[#ebebeb] rounded-[4px] h-[39px] text-[14px]"
            onClick={() => handlePrint(order?.id)}
          >
            Print Invoice
          </button>
          {/* Completed orders with something left to return */}
          {order.status === "Completed" && returnForm?.isReturnable && (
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

      {/* Shipments with tracking (like BigCommerce's account order page) */}
      {shipments.length > 0 && (
        <section className="mt-[21px] border border-line bg-card-bg">
          <h5 className="p-[21px] border-b border-line text-[15px] leading-[18px] text-text-secondary">
            Shipments
          </h5>
          <ul className="list-none p-0 m-0">
            {shipments.map((shipment, index) => (
              <li
                key={shipment.id ?? index}
                className={cn(
                  "p-[21px] text-[14px] leading-[21px] text-text-secondary",
                  index !== shipments.length - 1 && "border-b border-line",
                )}
              >
                <div>
                  Shipped:{" "}
                  {shipment.dateShippedFormatted || shipment.dateShipped || "-"}
                  {shipment.shippingMethodName
                    ? ` · ${shipment.shippingMethodName}`
                    : ""}
                </div>
                {shipment.trackingNumber && (
                  <div>
                    Tracking
                    {shipment.trackingCarrier
                      ? ` (${shipment.trackingCarrier})`
                      : ""}
                    :{" "}
                    {shipment.trackingUrl ? (
                      <a
                        href={shipment.trackingUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline hover:text-confirmation"
                      >
                        {shipment.trackingNumber}
                      </a>
                    ) : (
                      shipment.trackingNumber
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Refunds */}
      {refunds && refunds.refunds?.length > 0 && (
        <section className="mt-[21px] border border-line bg-card-bg">
          <div className="p-[21px] border-b border-line flex flex-wrap items-baseline justify-between gap-[11px]">
            <h5 className="text-[15px] leading-[18px] text-text-secondary">
              Refunds
            </h5>
            <span className="text-[14px] leading-[21px] text-text-secondary">
              Total refunded:{" "}
              <span className="font-semibold">
                {formatOrderAmount(
                  refunds.refundedAmount,
                  refunds.currencyCode,
                  refunds.currencySymbol,
                )}
              </span>
            </span>
          </div>
          <RefundList
            refunds={refunds.refunds}
            currencyCode={refunds.currencyCode}
            currencySymbol={refunds.currencySymbol}
          />
        </section>
      )}

      <ReturnItemsModal
        isOpen={returnModalOpen}
        onClose={() => setReturnModalOpen(false)}
        orderNumber={order.orderNumber || orderNumber}
        onSuccess={() => {
          setReturnSubmitted(true);
          loadReturnForm(); // quantities left (or the button goes)
        }}
      />
    </div>
  );
};

export default SingleOrder;
