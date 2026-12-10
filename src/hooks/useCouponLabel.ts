import { useCartQuote } from "@/hooks/useCartQuote";
import { useFormatPrice } from "@/hooks/useFormatPrice";
import { useCallback } from "react";

// Coupon discount types (backend DiscountTypes)
export const DiscountTypes = {
  PerTotalDiscount: "per_total_discount",
  PerItemDiscount: "per_item_discount",
  PercentageDiscount: "percentage_discount",
  ShippingDiscount: "shipping_discount",
  FreeShipping: "free_shipping",
} as const;

// The applied coupon as order-calculate priced it (`coupon` in its response)
export type QuoteCoupon = {
  id?: number;
  couponCode?: string;
  discountType?: string;
  // Percent for percentage_discount, else an amount in the store default
  // currency (coupons are created in it); 0 for free_shipping
  discountAmount?: number | string;
};

// What the applied coupon does, for the order summary:
// "Free shipping (CODE)", "10% off (CODE)", "$5.00 off shipping (CODE)"…
// Uses the type from the cart's quote; just "Coupon (CODE)" until it's in.
export function useCouponLabel() {
  const { coupon } = useCartQuote();
  const formatPrice = useFormatPrice();

  return useCallback(
    (code?: string | null) => {
      const shownCode = code || coupon?.couponCode || "";
      const sameCoupon = !!coupon && (!code || coupon.couponCode === code);
      const type = sameCoupon ? coupon?.discountType : undefined;
      const value = Number(coupon?.discountAmount) || 0;
      return couponLabelText(type, shownCode, {
        percent: value,
        amount: value ? formatPrice(value) : null,
      });
    },
    [coupon, formatPrice],
  );
}

// The label for a coupon of `type`. `value.amount` is the coupon's fixed
// amount, formatted; `value.percent` its percent. Without them (e.g. an
// order that only records the type) the label says what kind of discount
// it is.
export function couponLabelText(
  type: string | null | undefined,
  code: string | null | undefined,
  value: { amount?: string | null; percent?: number | null } = {},
) {
  const { amount, percent } = value;
  let text: string;
  switch (type) {
    case DiscountTypes.FreeShipping:
      text = "Free shipping";
      break;
    case DiscountTypes.ShippingDiscount:
      text = amount ? `${amount} off shipping` : "Shipping discount";
      break;
    case DiscountTypes.PercentageDiscount:
      text = percent ? `${percent}% off` : "Percentage discount";
      break;
    case DiscountTypes.PerItemDiscount:
      text = amount ? `${amount} off each item` : "Discount on each item";
      break;
    case DiscountTypes.PerTotalDiscount:
      text = amount ? `${amount} off the order total` : "Order discount";
      break;
    default:
      text = "Coupon";
  }
  return code ? `${text} (${code})` : text;
}
