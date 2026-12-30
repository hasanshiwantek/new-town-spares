"use client";
import LineDetails from "@/app/components/Cart/LineDetails";
import { imageAltOf } from "@/utils/product";
import { couponLabelText } from "@/hooks/useCouponLabel";
import Image from "next/image";
import React, { useState } from "react";
import ProductPrice from "../productprice/ProductPrice";
import BackorderDetailsSwitch from "./BackorderDetailsSwitch";
import OrderStockLines from "./OrderStockLines";
import { Button } from "@/components/ui/button";

interface OrderSummaryProps {
  cart: any[];
  subtotal: number;
  shipping: number;
  tax: number;
  total: number;
  finalTotal: number;
  discountAmount: number;
  manualDiscount: number;
  discountTotal: number;
  storeCredit?: number; // what store credit paid (already off finalTotal)
  appliedCoupon: string | null;
  // The coupon's discount type (DiscountTypes), for its label
  couponType?: string | null;
  promoCode: string;
  setPromoCode: (code: string) => void;
  currency: string;
  symbol?: string;
  handlingFee?: {
    showHandlingFee: boolean;
    value: number;
  };
  // When the order's backordered items ship, as it was when it was placed
  backorderShippingMessage?: string | null;
}

const OrderInformationSummary: React.FC<OrderSummaryProps> = ({
  cart,
  subtotal,
  shipping,
  tax,
  finalTotal,
  discountAmount,
  appliedCoupon,
  couponType,
  promoCode,
  setPromoCode,
  manualDiscount,
  discountTotal,
  storeCredit = 0,
  currency,
  symbol,
  handlingFee,
  backorderShippingMessage,
}) => {
  const currencyProps = { currency, symbol };

  // See More / See Less
  const [showAllCartItems, setShowAllCartItems] = useState(false);

  // On at first, as on BigCommerce's confirmation page
  const [backorderDetails, setBackorderDetails] = useState(true);
  const hasBackorders = cart.some(
    (item) => Number(item?.quantityBackordered) > 0,
  );

  const visibleCartItems = showAllCartItems ? cart : cart.slice(0, 3);

  const cartItemCount = cart?.reduce(
    (sum, item: any) => sum + (item?.quantity ?? 1),
    0,
  );

  return (
    <div className="bg-white border-[1px] border-border-strong rounded-sm shadow-sm py-6 h-fit sticky top-9">
      <div className="flex items-center justify-between mb-6 px-6 border-b-[1px] border-border-strong">
        <h2 className="text-xl font-normal text-text-warm p-4">
          Order Summary
        </h2>
      </div>

      <div className="mb-4 text-[13px] text-text-warm px-6 roboto-font">
        {cartItemCount} Item{cartItemCount !== 1 ? "s" : ""}
      </div>

      {hasBackorders && (
        <BackorderDetailsSwitch
          checked={backorderDetails}
          onChange={setBackorderDetails}
          className="mt-0 mb-4 px-6"
        />
      )}

      {/* Cart Items */}
      <div className="px-6 border-b-[1px] border-border-strong">
        <div className="space-y-4">
          {visibleCartItems.map((item) => (
            <div
              key={item.orderItemId ?? item.id}
              className="flex items-start gap-4 pb-4 border-b last:border-b-0
  animate-in fade-in slide-in-from-top-1 duration-300"
            >
              {/* Fixed box: tall photos are fitted inside it, not cropped */}
              <div className="w-20 h-20 shrink-0">
                <Image
                  src={item.image?.[0]?.path || "/checkouticon/orderimg.png"}
                  alt={imageAltOf(item.image?.[0], item.name)}
                  width={80}
                  height={80}
                  className="w-full h-full object-contain rounded"
                  fetchPriority="high"
                />
              </div>

              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-normal line-clamp-2 mb-1 text-text-primary roboto-font">
                  {item.quantity} x {item.name}
                </p>
                <LineDetails item={item} />
                {backorderDetails && <OrderStockLines product={item} colored />}

                <p className="text-base font-semibold text-gray-900">
                  {/* ${Number(item.price).toFixed(2)} */}
                </p>
              </div>

              <div className="text-base font-normal text-[13px] text-text-primary roboto-font">
                <ProductPrice
                  price={Number(item.price) * (item.quantity || 1)}
                  inline={true}
                  {...currencyProps}
                />
              </div>
            </div>
          ))}
        </div>

        {/* See More / See Less */}
        {cart.length > 3 && (
          <div className="flex justify-center py-4">
            <Button
              type="button"
              onClick={() => setShowAllCartItems((prev) => !prev)}
              variant="outline"
              color="primary"
              className="px-5 py-2 rounded-full text-sm font-normal
  border border-gray-300 hover:bg-gray-50
  transition-all duration-300 ease-in-out
  active:scale-95"
            >
              {showAllCartItems ? "See Less ↑" : "See More ↓"}
            </Button>
          </div>
        )}
      </div>

      {/* Totals */}
      <div className="space-y-3 pt-4 px-6">
        <div className="flex justify-between text-[13px] text-text-primary roboto-font">
          <span>Subtotal</span>
          <span className="font-medium">
            <ProductPrice price={subtotal} inline={true} {...currencyProps} />
          </span>
        </div>

        {/* Discounts */}
        {Number(discountTotal) > 0 && (
          <div className="mt-2">
            <div className="flex text-[13px] justify-between items-center text-gray-700 select-none">
              <span className="flex items-center gap-1 font-medium">
                Discounts
              </span>

              <span className="font-medium">
                -
                <ProductPrice
                  price={discountTotal}
                  inline={true}
                  {...currencyProps}
                />
              </span>
            </div>

            {manualDiscount > 0 && (
              <div className="flex justify-between text-gray-600 text-[13px] mt-1">
                <span>Manual Discount</span>
                <span className="font-medium">
                  -
                  <ProductPrice
                    price={manualDiscount}
                    inline={true}
                    {...currencyProps}
                  />
                </span>
              </div>
            )}

            {/* Applied Coupon */}
            {appliedCoupon && Number(discountAmount) > 0 && (
              <div className="flex justify-between text-gray-600 text-[13px] mt-1">
                <span>{couponLabelText(couponType, appliedCoupon)}</span>
                <span className="font-medium">
                  -
                  <ProductPrice
                    price={Number(discountAmount)}
                    inline={true}
                    {...currencyProps}
                  />
                </span>
              </div>
            )}
          </div>
        )}

        <div className="flex justify-between text-[13px] text-text-primary roboto-font">
          <span>Shipping</span>
          <span className="font-medium">
            <ProductPrice
              price={Number(shipping)}
              inline={true}
              {...currencyProps}
            />
          </span>
        </div>
        {handlingFee?.showHandlingFee && (
          <div className="flex justify-between text-[13px] text-text-primary roboto-font">
            <span>Handling Fee</span>
            <span className="font-medium">
              <ProductPrice
                price={Number(handlingFee.value)}
                inline={true}
                {...currencyProps}
              />
            </span>
          </div>
        )}
        <div className="flex justify-between pb-[10px] text-[13px] text-text-primary roboto-font">
          <span>Tax</span>
          <span className="font-medium">
            <ProductPrice
              price={Number(tax)}
              inline={true}
              {...currencyProps}
            />
          </span>
        </div>
        {storeCredit > 0 && (
          <div className="flex justify-between pb-[10px] text-[13px] text-text-primary roboto-font">
            <span>Store credit</span>
            <span className="font-medium">
              -
              <ProductPrice
                price={storeCredit}
                inline={true}
                {...currencyProps}
              />
            </span>
          </div>
        )}
      </div>

      {/* Total */}
      <div className="flex flex-col mt-4 pt-4 pb-2 px-6 border-t-[1px] border-border-strong text-gray-700">
        <div className="flex justify-between items-center text-[15px] text-text-primary roboto-font">
          <span>
            Total <br />
          </span>

          <span className="font-bold text-[16px]">
            <ProductPrice
              price={Number(finalTotal)}
              inline={true}
              {...currencyProps}
            />
          </span>
        </div>

        {/* Savings Message */}
        {discountTotal > 0 && (
          <div className="text-text-secondary font-medium text-[13px] mt-1 self-end">
            You saved{" "}
            <span className="text-success-bright!">
              <ProductPrice
                price={discountTotal}
                inline={true}
                {...currencyProps}
              />
            </span>{" "}
            in total!
          </div>
        )}

        {backorderShippingMessage && (
          <p className="mt-3 text-[13px] leading-[19.5px] text-text-subtle">
            {backorderShippingMessage}
          </p>
        )}
      </div>
    </div>
  );
};

export default OrderInformationSummary;
