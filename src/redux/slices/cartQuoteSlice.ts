import type { OrderTotals } from "@/hooks/useFormatPrice";
import type { QuoteCoupon } from "@/hooks/useCouponLabel";
import type { Money } from "@/lib/money";
import { createSlice, PayloadAction } from "@reduxjs/toolkit";

// The cart priced by the backend (order-calculate): saved shipping rate and
// coupon included. Kept by <CartQuoteSync />, read by every cart total
// (cart page, header cart, add-to-cart modal, cart sidebars).
interface CartQuoteState {
  totals: OrderTotals | null;
  // What checkout will charge (the store default for a display-only
  // currency), for the "you will be charged" note
  chargeTotal?: Money | null;
  // The applied coupon as the backend priced it (with its discountType)
  coupon?: QuoteCoupon | null;
  loading: boolean;
}

const initialState: CartQuoteState = {
  totals: null,
  chargeTotal: null,
  coupon: null,
  loading: false,
};

const cartQuoteSlice = createSlice({
  name: "cartQuote",
  initialState,
  reducers: {
    setCartQuote(state, action: PayloadAction<CartQuoteState>) {
      state.totals = action.payload.totals;
      state.chargeTotal = action.payload.chargeTotal ?? null;
      state.coupon = action.payload.coupon ?? null;
      state.loading = action.payload.loading;
    },
  },
});

export const { setCartQuote } = cartQuoteSlice.actions;
export default cartQuoteSlice.reducer;
