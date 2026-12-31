"use client";

import LineDetails from "@/app/components/Cart/LineDetails";
import Image from "next/image";
import {
  ConsignmentItem,
  OrderConsignment,
  addressLine,
} from "../myaccount/helpers/OrderDetails";

interface Props {
  consignments: OrderConsignment[];
  // Formats an amount in the currency shown on the page
  money: (amount: number) => string;
  // Shows amounts in the shopper's display currency (confirmation page of a
  // display-only order): uses displayShippingCost / displaySubtotal
  useDisplayAmounts?: boolean;
  // A line's unit price as shown (defaults to the stored price)
  linePrice?: (item: ConsignmentItem) => number;
  // My account: show each address's shipped state and tracking
  showTracking?: boolean;
}

const imageOf = (item: ConsignmentItem) => {
  const images = Array.isArray(item.product?.image) ? item.product.image : [];
  const primary =
    images.find((img: any) => Number(img?.isPrimary) === 1) ?? images[0];
  return {
    src: primary?.path || primary?.url || "/default-product-image.svg",
    alt: primary?.altText || item.name,
  };
};

// One block per shipping address of a multi-address order: the address, its
// items, and its own shipping method and cost
const OrderConsignments = ({
  consignments,
  money,
  useDisplayAmounts = false,
  linePrice,
  showTracking = false,
}: Props) => {
  if (!consignments.length) return null;

  return (
    <div className="flex flex-col gap-4">
      {consignments.map((c) => {
        const shipping: any = c?.showHandlingFeeSeparately
          ? c.shippingCharge
          : c.shippingCost;
        const priceOf = (item: ConsignmentItem) =>
          linePrice ? linePrice(item) : item.price;
        const subtotal =
          useDisplayAmounts && c.displaySubtotal != null
            ? c.displaySubtotal
            : linePrice
              ? c.items.reduce(
                  (sum, item) => sum + priceOf(item) * item.quantity,
                  0,
                )
              : c.subtotal;

        return (
          <section
            key={c.id}
            className="rounded-[10px] border border-line bg-white p-[21px] text-text-secondary"
          >
            <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
              <h5 className="text-[15px] leading-[18px] font-semibold">
                Shipping address {c.sequence} of {c.count}
              </h5>
              {showTracking && (
                <span
                  className={`text-[12px] leading-[18px] px-2 rounded-full ${
                    c.isShipped
                      ? "bg-success-tint-alt text-success-alt"
                      : "bg-surface-subtle text-text-subtle"
                  }`}
                >
                  {c.isShipped ? "Shipped" : "Not shipped yet"}
                </span>
              )}
            </div>

            <p className="text-[14px] leading-[21px] text-text-primary mb-3">
              {addressLine(c.address)}
            </p>

            <ul className="list-none p-0 m-0 border-t border-line">
              {c.items.map((item) => {
                const image = imageOf(item);
                const price = priceOf(item);
                return (
                  <li
                    key={item.key}
                    className="flex items-center gap-3 py-3 border-b border-line"
                  >
                    <div className="relative w-[60px] h-[40px] shrink-0">
                      <Image
                        fill
                        sizes="60px"
                        className="object-contain"
                        src={image.src}
                        alt={image.alt}
                      />
                    </div>
                    <div className="flex-1 min-w-0 text-[14px] leading-[20px]">
                      {item.quantity} × {item.sku ? `${item.sku} - ` : ""}
                      {item.name}
                      <LineDetails item={item} />
                    </div>
                    <div className="shrink-0 text-[14px] text-confirmation">
                      {money(price * item.quantity)}
                    </div>
                  </li>
                );
              })}
            </ul>

            <dl className="mt-3 text-[14px] leading-[21px]">
              <div className="flex justify-between">
                <dt>Items subtotal</dt>
                <dd>{money(subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt>
                  Shipping
                  {c.shippingMethod ? ` (${c.shippingMethod})` : ""}
                </dt>
                <dd>{money(shipping)}</dd>
              </div>
            </dl>

            {showTracking &&
              c.shipments.some((s) => s.trackingNumber || s.dateShipped) && (
                <div className="mt-3 text-[13px] leading-[20px] text-text-primary">
                  {c.shipments.map((s, i) => (
                    <p key={s.id ?? i} className="m-0">
                      {s.dateShipped ? `Shipped ${s.dateShipped}` : "Shipped"}
                      {s.trackingCarrier ? ` via ${s.trackingCarrier}` : ""}
                      {s.trackingNumber
                        ? ` · Tracking: ${s.trackingNumber}`
                        : ""}
                    </p>
                  ))}
                </div>
              )}
          </section>
        );
      })}
    </div>
  );
};

export default OrderConsignments;
