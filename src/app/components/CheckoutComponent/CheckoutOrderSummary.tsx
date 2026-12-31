"use client";
import LineDetails from "@/app/components/Cart/LineDetails";
import { imageAltOf } from "@/utils/product";
import { useCouponLabel } from "@/hooks/useCouponLabel";
import {
  useDraftCustomItems,
  useFormatDraftAmount,
} from "@/hooks/useDraftCustomItems";
import type { OrderTotals } from "@/hooks/useFormatPrice";
import { useInventorySettings } from "@/hooks/useInventorySettings";
import type { QuoteStockPosition } from "@/hooks/useOrderCalculate";
import { fieldErrorId, fieldErrorProps } from "@/lib/fieldError";
import { Exact, formatShown, Money } from "@/lib/money";
import { cn } from "@/lib/utils";
import Image from "next/image";
import Link from "next/link";
import React, { useState } from "react";
import StockPositionLines from "../Cart/StockPositionLines";
import BackorderDetailsSwitch from "./BackorderDetailsSwitch";
import ChargeCurrencyNote from "../productprice/ChargeCurrencyNote";
import ProductPrice from "../productprice/ProductPrice";

interface OrderSummaryProps {
  // Summary in the display currency; null until exchange rates are known
  totals: OrderTotals | null;
  // Shipping is being re-quoted: show a loader instead of a stale/"Free" line
  shippingUpdating?: boolean;
  // The rate(s) chosen for the order; empty until a method is picked
  selectedShippingRates?: any[];
  cart: any[];
  // The quote's stock positions, used over the cart's once it's in
  stockPositions?: QuoteStockPosition[];
  subtotal: number;
  shipping: number;
  tax: number;
  total: number;
  finalTotal: number;
  // The total Stripe charges, in the charge currency (for the billing note)
  chargeTotal?: Money | null;
  discountAmount: number;
  appliedCoupon: any;
  manualDiscount: number;
  discountTotal: number;
  promoCode: string;
  setPromoCode: (code: string) => void;
  // Why the code couldn't be applied, shown under the field
  promoError?: string;
  onApplyCoupon: () => void;
  onRemoveCoupon: () => void;
}

const CheckoutOrderSummary: React.FC<OrderSummaryProps> = ({
  totals,
  shippingUpdating = false,
  selectedShippingRates = [],
  cart,
  stockPositions = [],
  subtotal,
  shipping,
  tax,
  total,
  finalTotal,
  chargeTotal,
  discountAmount,
  appliedCoupon,
  manualDiscount,
  discountTotal,
  promoCode,
  setPromoCode,
  promoError,
  onApplyCoupon,
  onRemoveCoupon,
}) => {
  const [showCouponInput, setShowCouponInput] = useState(false);
  const [discountOpen, setDiscountOpen] = useState(false);
  // Off until the shopper asks for it, like BigCommerce
  const [backorderDetails, setBackorderDetails] = useState(false);
  const inventorySettings = useInventorySettings();
  const positionOf = (item: any) =>
    stockPositions.find((p) => String(p.productId) === String(item.id)) ??
    item.stockPosition;
  const hasBackorderDetails =
    !!(
      inventorySettings?.showQuantityOnBackorder ||
      inventorySettings?.showBackorderMessage
    ) && cart.some((item) => Number(positionOf(item)?.quantityBackordered) > 0);
  // A draft order's custom products, listed after the cart's products
  const draftCustomItems = useDraftCustomItems();
  const formatDraftAmount = useFormatDraftAmount();
  // Counted the way the cart's lines are (one per line)
  const itemCount = cart.length + draftCustomItems.length;
  // Shows a line from `totals` so every line and the total add up exactly;
  // falls back to converting the USD amount while rates are loading.
  const amount = (pick: (t: OrderTotals) => Money | Exact, usd: number) =>
    totals ? (
      formatShown(pick(totals))
    ) : (
      <ProductPrice price={usd} inline={true} />
    );

  // The coupon's discount as the backend priced it. A free-shipping or
  // percentage coupon has no fixed amount of its own (its discountAmount is
  // 0 or a percent), so the quote's couponDiscount is what it's worth.
  const couponDiscount = totals
    ? totals.exact.couponDiscount.amount
    : Number(discountAmount) || 0;
  const showCoupon = !!appliedCoupon && couponDiscount > 0;
  const couponLabel = useCouponLabel();
  // The rate's handling fee, shown as-is on its own line (display only)
  const handling =
    Number(totals?.exact?.handling?.amount) > 0 ? totals?.exact.handling : null;

  // No method picked yet: show "--", not "Free". Only a free_shipping rate
  // that costs nothing reads as "Free" (fixed shipping can have that type too).
  const shippingSelected = selectedShippingRates?.length > 0;
  const freeShipping =
    shippingSelected &&
    selectedShippingRates?.every(
      (r) =>
        r?.service_type === "free_shipping" && !(Number(r.total_charge) > 0),
    );

  const spinner = (
    <span
      role="status"
      aria-label="Updating shipping"
      className="inline-block h-4 w-4 align-middle rounded-full border-2 border-gray-300 border-t-confirmation animate-spin"
    />
  );
  return (
    <div className="bg-white border border-line rounded-[4px] h-fit sticky top-9">
      <div className="flex items-center justify-between p-[19.5px] border-b border-line">
        <h2 className="text-[15px] text-text-secondary">Order Summary</h2>
        <Link
          href="/cart"
          className="text-[13px] text-text-secondary hover:underline"
        >
          Edit Cart
        </Link>
      </div>

      <div className="text-[13px] text-text-secondary px-[19.5px] pt-[19.5px]">
        {itemCount} Item{itemCount !== 1 ? "s" : ""}
      </div>

      {hasBackorderDetails && (
        <BackorderDetailsSwitch
          checked={backorderDetails}
          onChange={setBackorderDetails}
        />
      )}

      {/* Cart Items */}
      <div className="space-y-4 max-h-[400px] overflow-y-auto p-[19.5px] border-b border-line">
        {cart.map((item, index) => (
          <div key={item.id} className="flex items-start gap-4">
            <div className="relative w-[60px] shrink-0">
              <Image
                src={item.image?.[0]?.path || "/checkouticon/orderimg.png"}
                alt={imageAltOf(item.image?.[0], item.name)}
                width={60}
                height={60}
                className="size-[60px] object-contain"
              />
            </div>
            <div className="flex-1 flex min-w-0 gap-4">
              <div className="flex-1 min-w-0">
                <p className="text-[13px] leading-[19.5px] text-text-secondary">
                  {item.quantity} x {item.name}
                </p>
                <LineDetails item={item} />
                <StockPositionLines
                  stockPosition={positionOf(item)}
                  quantity={item.quantity}
                  showDetails={backorderDetails}
                  colored
                />
              </div>
              <p className="text-[13px] text-text-secondary whitespace-nowrap">
                {amount(
                  (t) => t.exact.lines[index],
                  Number(item.price) * (item.quantity || 1),
                )}
              </p>
            </div>
          </div>
        ))}
        {/* A draft's custom products (no image); their lines follow the
            cart's in the quote */}
        {draftCustomItems.map((item, index) => {
          const line = totals?.exact.lines[cart.length + index];
          return (
            <div
              key={`custom-${item.orderItemId}`}
              className="flex items-start gap-4"
            >
              <div className="w-[60px] shrink-0" />
              <div className="flex-1 flex min-w-0 gap-4">
                <p className="flex-1 text-[13px] leading-[19.5px] text-text-secondary">
                  {item.quantity} x {item.name}
                </p>
                <p className="text-[13px] text-text-secondary whitespace-nowrap">
                  {line
                    ? formatShown(line)
                    : formatDraftAmount(
                        item.price,
                        item.quantity,
                        item.currencyCode,
                      )}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Coupon */}
      <div className="border-b border-line px-[19.5px] py-[19.5px]">
        <button
          type="button"
          className="text-[13px] w-full text-left"
          onClick={() => setShowCouponInput((prev) => !prev)}
        >
          Promo/Gift Certificate
        </button>

        {/* Promo input toggled */}
        {showCouponInput && (
          <div className="mt-4 flex flex-col gap-2">
            <div className="flex gap-2">
              <input
                id="checkoutPromoCode"
                {...fieldErrorProps("checkoutPromoCode", promoError)}
                type="text"
                aria-label="Promo or gift certificate code"
                placeholder="Enter code"
                className="w-full border border-gray-300 rounded px-4 py-3.5 focus:outline-none focus:ring-1 focus:ring-brand-primary"
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value)}
                onKeyDown={(e) => {
                  // Apply the code instead of submitting the checkout form
                  if (e.key === "Enter") {
                    e.preventDefault();
                    onApplyCoupon();
                  }
                }}
              />
              <button
                type="button"
                className="font-button bg-brand-primary text-text-on-brand px-4 py-1 rounded-none border-b-2 border-black text-2xl"
                onClick={onApplyCoupon}
              >
                Apply
              </button>
            </div>
            {promoError && (
              <p
                id={fieldErrorId("checkoutPromoCode")}
                role="alert"
                className="text-[13px] text-red-500"
              >
                {promoError}
              </p>
            )}
          </div>
        )}

        {/* Applied coupon: shown even while the promo box is closed (a
            coupon applied on the cart page was hidden until it was opened) */}
        {appliedCoupon && (
          <div className="mt-2 flex gap-3 items-center text-[13px]">
            <span>{appliedCoupon.couponCode}</span>
            <button
              onClick={onRemoveCoupon}
              className="font-bold hover:text-confirmation"
              type="button"
              aria-label={`Remove coupon ${appliedCoupon.couponCode}`}
            >
              X
            </button>
          </div>
        )}
      </div>

      {/* Totals */}
      <div className="space-y-3 text-[13px] pt-[19.5px] px-[19.5px]">
        <div className="flex justify-between text-text-secondary">
          <span>Subtotal</span>
          <span> {amount((t) => t.exact.subtotal, subtotal)}</span>
        </div>
        {showCoupon || manualDiscount > 0 ? (
          <div className="mt-2 overflow-hidden transition-all duration-300 ease-in-out">
            <div
              className="flex text-[13px] justify-between items-center text-gray-700 cursor-pointer select-none transition-colors duration-200 hover:text-text-hover"
              onClick={() => setDiscountOpen((prev) => !prev)}
            >
              <span className="flex items-center gap-1 font-medium">
                Discounts
                <svg
                  className={`w-4 h-4 transition-transform duration-300 ${
                    discountOpen ? "rotate-180" : "rotate-0"
                  }`}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M19 9l-7 7-7-7"
                  />
                </svg>
              </span>
              <span className="font-medium">
                -{amount((t) => t.exact.discount, Number(discountTotal))}
              </span>
            </div>

            <div
              className={`grid transition-all duration-300 ease-in-out ${
                discountOpen
                  ? "grid-rows-[1fr] opacity-100 py-4"
                  : "grid-rows-[0fr] opacity-0 mt-0"
              }`}
            >
              <div className="overflow-hidden">
                <div className="text-[13px] text-gray-600">
                  {manualDiscount > 0 && (
                    <div className="flex justify-between mt-1">
                      <span>Manual Discount</span>
                      <span>
                        -
                        {amount(
                          (t) => t.exact.manualDiscount,
                          Number(manualDiscount),
                        )}
                      </span>
                    </div>
                  )}

                  {showCoupon && (
                    <div className="flex justify-between mt-1">
                      <span>{couponLabel(appliedCoupon?.couponCode)}</span>
                      <span>
                        -
                        {amount(
                          (t) => t.exact.couponDiscount,
                          Number(discountAmount),
                        )}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : null}
        <div className="flex justify-between text-text-secondary">
          <span>Shipping</span>
          <span>
            {shippingUpdating
              ? spinner
              : !shippingSelected
                ? "--"
                : freeShipping
                  ? "Free"
                  : amount((t) => t.exact.shipping, shipping)}
          </span>
        </div>
        {handling && !shippingUpdating && (
          <div className="flex justify-between text-text-secondary">
            <span>Handling Fee</span>
            <span>{formatShown(handling)}</span>
          </div>
        )}
        <div className="flex justify-between text-text-secondary">
          <span>Tax</span>
          <span>{amount((t) => t.exact.tax, tax)}</span>
        </div>
        {totals?.exact.storeCredit && (
          <div className="flex justify-between text-text-secondary">
            <span>Store credit</span>
            <span>
              {shippingUpdating
                ? spinner
                : `-${formatShown(totals.exact.storeCredit)}`}
            </span>
          </div>
        )}
      </div>

      {/* Total */}
      <div className="flex flex-col py-[19.5px] px-[19.5px] mt-[19.5px] border-t border-line text-text-secondary">
        <div className="flex justify-between items-center">
          <span className="text-[15px]">Total</span>
          <span className="text-[30px] font-bold leading-none text-confirmation">
            {" "}
            {shippingUpdating
              ? spinner
              : amount((t) => t.exact.total, finalTotal)}
          </span>
        </div>
        <ChargeCurrencyNote chargeTotal={chargeTotal} />
      </div>
    </div>
  );
};

export default CheckoutOrderSummary;
