"use client";
import LineDetails from "@/app/components/Cart/LineDetails";
import { imageAltOf } from "@/utils/product";
import { useAppSelector } from "@/hooks/useReduxHooks";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import React, { useState } from "react";
import ChargeCurrencyNote from "../productprice/ChargeCurrencyNote";
import ProductPrice from "../productprice/ProductPrice";
import EditCartShipModal from "./EditCartShipModal";
import { useFormatLine, type OrderTotals } from "@/hooks/useFormatPrice";
import { Exact, formatShown, Money } from "@/lib/money";
interface OrderSummaryProps {
  // Summary in the display currency; null until exchange rates are known
  totals: OrderTotals | null;
  // A destination is being re-quoted: show a loader instead of stale amounts
  shippingUpdating?: boolean;
  // The rate(s) chosen for the order; empty until a method is picked
  selectedShippingRates?: any[];
  cart: any[];
  subtotal: number;
  shipping: number;
  tax: number;
  total: number;
  finalTotal: number;
  // The total Stripe charges, in the charge currency (for the billing note)
  chargeTotal?: Money | null;
  discountAmount: number;
  appliedCoupon: any;
  promoCode: string;
  setPromoCode: (code: string) => void;
  onApplyCoupon: () => void;
  onRemoveCoupon: () => void;
}
const CheckoutMultipleOrderSummary: React.FC<OrderSummaryProps> = ({
  totals,
  shippingUpdating = false,
  selectedShippingRates = [],
  cart,
  subtotal,
  shipping,
  tax,
  total,
  finalTotal,
  chargeTotal,
  discountAmount,
  appliedCoupon,
  promoCode,
  setPromoCode,
  onApplyCoupon,
  onRemoveCoupon,
}) => {
  const pathname = usePathname();
  const isOrderInfo = pathname === "/checkout/order-information";
  const [showPromo, setShowPromo] = useState(false);
  const [discountOpen, setDiscountOpen] = useState(false);
  const [showAllItems, setShowAllItems] = useState(false);
  const [showSingleAddressModal, setShowSingleAddressModal] = useState(false);
  const formatLine = useFormatLine();
  // Shows a line from `totals` so every line and the total add up exactly;
  // falls back to converting the USD amount while rates are loading.
  const amount = (pick: (t: OrderTotals) => Money | Exact, usd: number) =>
    totals ? (
      formatShown(pick(totals))
    ) : (
      <ProductPrice price={usd} inline={true} />
    );
  // No method picked yet: show "--", not "Free". Only a free_shipping
  // rate reads as "Free"; any other rate shows its amount.
  const shippingSelected = selectedShippingRates.length > 0;
  // The addresses' handling fees, added up, on their own line (display only:
  // the total is the backend's)
  const handling =
    Number(totals?.exact?.handling?.amount) > 0 ? totals?.exact.handling : null;
  const freeShipping =
    shippingSelected &&
    selectedShippingRates.every(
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
  // ✅ Redux se destinations lo
  const { destinations, isMultiAddress } = useAppSelector(
    (state) => state.multiAddress,
  );

  const buildMultiAddressItems = () => {
    const items: {
      id: string;
      name: string;
      price: number;
      quantity: number;
      image: any[];
      line?: any;
      destLabel: string;
      isAllocated: boolean;
    }[] = [];

    // ✅ Pehle sab cart items check karo
    cart?.forEach((cartItem) => {
      // ✅ Count total allocated across all destinations
      const allocatedPerDest: Record<string, number> = {};

      destinations?.forEach((dest, destIndex) => {
        const count = dest.allocatedItems.filter(
          (slot) => slot.split("-")[0] === String(cartItem.id),
        ).length;

        if (count > 0) {
          allocatedPerDest[`Destination #${destIndex + 1}`] = count;
        }
      });

      const totalAllocated = Object.values(allocatedPerDest).reduce(
        (s, c) => s + c,
        0,
      );
      const unallocated = (cartItem.quantity || 1) - totalAllocated;

      // ✅ Allocated items — har destination ke liye alag row
      Object.entries(allocatedPerDest)?.forEach(([destLabel, qty]) => {
        items.push({
          id: `${destLabel}-${cartItem.id}`,
          name: cartItem.name,
          price: Number(cartItem.price),
          quantity: qty,
          image: cartItem.image || [],
          line: cartItem,
          destLabel,
          isAllocated: true,
        });
      });

      // ✅ Unallocated items — agar kuch bache hain to show karo
      if (unallocated > 0) {
        items.push({
          id: `unallocated-${cartItem.id}`,
          name: cartItem.name,
          price: Number(cartItem.price),
          quantity: unallocated,
          image: cartItem.image || [],
          line: cartItem,
          destLabel: "",
          isAllocated: false,
        });
      }
    });

    return items;
  };

  const displayItems = isMultiAddress
    ? buildMultiAddressItems()
    : cart.map((item) => ({
        id: String(item.id),
        name: item.name,
        price: Number(item.price),
        quantity: item.quantity || 1,
        image: item.image || [],
        line: item,
        destLabel: "",
        isAllocated: true,
      }));
  const INITIAL_SHOW = 3;

  // const cartItemCount = cart.reduce((sum, item: any) => sum + (item?.quantity ?? 1), 0);
  const cartItemCount =
    isMultiAddress && destinations.some((d) => d.allocatedItems.length > 0)
      ? destinations.reduce((sum, d) => sum + d.allocatedItems.length, 0)
      : cart.reduce((sum, item: any) => sum + (item?.quantity ?? 1), 0);
  const visibleItems = showAllItems
    ? displayItems
    : displayItems.slice(0, INITIAL_SHOW);
  const hiddenCount = displayItems.length - INITIAL_SHOW;

  return (
    <>
      {showSingleAddressModal && (
        <EditCartShipModal
          open={showSingleAddressModal}
          onClose={() => setShowSingleAddressModal(false)}
        />
      )}
      <div className="bg-white border border-line rounded-[4px] h-fit sticky top-9">
        <div className="flex items-center justify-between p-[19.5px] border-b border-line">
          <h2 className="text-[15px] text-text-secondary">Order Summary Multi-Address</h2>
          <Link
            href="/cart"
            className="text-[13px] text-text-secondary hover:underline"
          >
            Edit Cart
          </Link>
        </div>

        <div className="text-[13px] text-text-secondary px-[19.5px] pt-[19.5px]">
          {cartItemCount} Item{cartItemCount !== 1 ? "s" : ""}
        </div>

        {/* Cart Items */}
        <div className="space-y-4 max-h-[400px] overflow-y-auto p-[19.5px] border-b border-line">
          <div className="space-y-0 px-6">
            {visibleItems.map((item) => {
              const primaryImage =
                item.image?.[0]?.url ||
                item.image?.[0]?.path ||
                "/checkouticon/orderimg.png";
              return (
                <div key={item.id} className="flex items-start gap-4">
                  <div className="relative w-[60px] shrink-0">
                    <Image
                      src={
                        item.image?.[0]?.path || "/checkouticon/orderimg.png"
                      }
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
                      <LineDetails item={item.line} />
                    </div>
                    <p className="text-[13px] text-text-secondary whitespace-nowrap">
                      {formatLine(item.price, item.quantity)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex w-full justify-end mb-1 mr-2 pr-1 ">
            {/* SEE MORE / SEE LESS */}
            {displayItems.length > INITIAL_SHOW && (
              <button
                type="button"
                onClick={() => setShowAllItems((prev) => !prev)}
                className="font-button flex items-center justify-end gap-2 py-3 p-2 text-sm font-bold text-text-on-brand bg-brand-primary hover:bg-confirmation-hover-light uppercase"
              >
                {showAllItems ? (
                  <>
                    SEE LESS
                    <svg
                      className="w-4 h-4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2.5}
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M5 15l7-7 7 7"
                      />
                    </svg>
                  </>
                ) : (
                  <>
                    SEE MORE
                    <svg
                      className="w-4 h-4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2.5}
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M19 9l-7 7-7-7"
                      />
                    </svg>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Coupon */}
        {!isOrderInfo && (
          <div className="border-b border-line px-[19.5px] py-[19.5px]">
            <button
              type="button"
              className="text-[13px] w-full text-left"
              onClick={() => setShowPromo((prev) => !prev)}
            >
              Promo/Gift Certificate
            </button>

            {/* Promo input toggled */}
            {showPromo && (
              <div className="mt-4 flex flex-col gap-2">
                <div className="flex gap-2">
                  <input
                    aria-label="Promo code or gift certificate"
                    type="text"
                    placeholder="Enter code"
                    className="w-full border border-gray-300 rounded px-4 py-3.5 focus:outline-none focus:ring-1 focus:ring-brand-primary"
                    value={promoCode}
                    onChange={(e) => setPromoCode(e.target.value)}
                  />
                  <button
                    type="button"
                    className="font-button bg-brand-primary text-text-on-brand px-4 py-1 rounded-none border-b-2 border-black text-2xl"
                    onClick={onApplyCoupon}
                  >
                    Apply
                  </button>
                </div>

                {/* Show applied coupon */}
                {appliedCoupon && (
                  <div className="flex gap-3 items-center px-4 py-2 rounded">
                    <span>
                      {" "}
                      <ProductPrice
                        price={Number(appliedCoupon.discountAmount)}
                        inline={true}
                      />{" "}
                      off the order total (
                      {appliedCoupon.couponCode.toUpperCase()})
                    </span>
                    <button
                      onClick={onRemoveCoupon}
                      className="font-bold hover:text-red-700"
                    >
                      X
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Totals */}
        <div className="space-y-3 text-[13px] pt-[19.5px] px-[19.5px]">
          <div className="flex justify-between text-text-secondary">
            <span>Subtotal</span>
            <span>
              {amount((t) => t.exact.subtotal, subtotal)}
            </span>
          </div>
          {appliedCoupon && discountAmount > 0 && (
            <div className="mt-2">
              <div
                className="flex text-[13px]  justify-between items-center text-text-primary cursor-pointer select-none"
                onClick={() => setDiscountOpen((prev) => !prev)}
              >
                <span className="flex items-center gap-1 font-medium">
                  Discounts
                  <svg
                    className={`w-4 h-4 transition-transform ${discountOpen ? "rotate-180" : "rotate-0"}`}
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
                  {" "}
                  -{amount((t) => t.exact.couponDiscount, discountAmount)}
                </span>
              </div>
              {discountOpen && (
                <div className="flex justify-between text-gray-600 text-[13px] mt-1">
                  <span>
                    <ProductPrice
                      price={Number(appliedCoupon.discountAmount)}
                      inline={true}
                    />
                    off ({appliedCoupon.couponCode.toUpperCase()})
                  </span>
                  <span className="font-medium">
                    -{amount((t) => t.exact.couponDiscount, discountAmount)}
                  </span>
                </div>
              )}
            </div>
          )}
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
            <span>
              {amount((t) => t.exact.tax, tax)}
            </span>
          </div>
        </div>

        {/* Total */}
        <div className="flex flex-col py-[19.5px] px-[19.5px] mt-[19.5px] border-t border-line text-text-secondary">
          <div className="flex justify-between items-center">
            <span className="text-[15px]">Total</span>
            <span className="text-[30px] font-bold leading-none text-confirmation">
              {shippingUpdating ? spinner : amount((t) => t.exact.total, finalTotal)}
            </span>
          </div>
          <ChargeCurrencyNote chargeTotal={chargeTotal} />
        </div>
      </div>
    </>
  );
};

export default CheckoutMultipleOrderSummary;
