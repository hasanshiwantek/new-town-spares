// store/slices/couponSlice.ts
import { HttpStatusEnum } from "@/const/httpStatus";
import { REGEX } from "@/const/regex";
import axiosInstance from "@/lib/axiosInstance";
import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import { RootState } from "../store";

interface Coupon {
  id?: number;
  coupon_id?: number;
  couponCode?: string;
  coupon_code?: string;
  discountType?: "per_total_discount" | "percentage_discount" | string;
  discountAmount?: string | number;
  discount_amount?: string | number;
  enabled?: string;
  usageId?: number | null;
  manualDiscount?: string | number;
  // add other fields as needed
}

interface CouponUsageItem {
  id?: number;
  coupon_id?: number;
  coupon_code?: string;
  couponCode?: string;
  discount_amount?: string | number;
  email?: string;
  created_at?: string;
  updated_at?: string;
  [key: string]: any;
}

interface CouponState {
  appliedCoupon: Coupon | null;
  couponUsageId: number | null;
  discountAmount: number;
  manualDiscount: number;
  loading: boolean;
  quoteToken: string | null;
  orderId: number | null;
  error: string | null;
}

const initialState: CouponState = {
  appliedCoupon: null,
  couponUsageId: null,
  discountAmount: 0,
  manualDiscount: 0,
  loading: false,
  error: null,
  quoteToken: null,
  orderId: null,
};

const normalizeCoupon = (
  coupon?: Partial<Coupon> | Partial<CouponUsageItem> | null,
) => {
  if (!coupon) return null;

  const code = coupon.couponCode ?? coupon.coupon_code ?? "";
  const isUsage = "coupon_id" in coupon;
  const couponId = isUsage ? coupon.coupon_id : coupon.id;
  const usageId = isUsage ? coupon.id : (coupon as Partial<Coupon>).usageId;
  const discountValue =
    (coupon as Partial<Coupon>)?.discountAmount ??
    (coupon as Partial<CouponUsageItem>)?.discount_amount ??
    0;

  return {
    ...coupon,
    id: couponId ?? undefined,
    coupon_id: couponId ?? undefined,
    couponCode: code,
    coupon_code: code,
    discountAmount: Number(discountValue),
    discount_amount: Number(discountValue),
    usageId: usageId ?? null,
  } as Coupon;
};

export const fetchMyCouponUsage = createAsyncThunk(
  "coupon/fetchMyCouponUsage",
  async (_, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.get("/web/coupons/my-coupon-usage");
      const manualDiscount = response?.data?.manualDiscount;

      const usageData = response?.data?.data;
      // Several usages (an older coupon wasn't removed): the latest one is
      // the coupon the shopper applied last
      const activeUsage = Array.isArray(usageData)
        ? ([...usageData].sort(
            (a, b) => (Number(b?.id) || 0) - (Number(a?.id) || 0),
          )[0] ?? null)
        : usageData || null;
      const normalizedUsage = normalizeCoupon(activeUsage);

      return {
        activeUsage: normalizedUsage,
        couponUsageId: activeUsage?.id ?? null,
        discountAmount: Number(normalizedUsage?.discountAmount ?? 0),
        manualDiscount: Number(manualDiscount ?? 0),
      };
    } catch (error: any) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to fetch coupon usage",
      );
    }
  },
);

export const removeCoupon = createAsyncThunk(
  "coupon/remove",
  async (_, { getState, rejectWithValue }) => {
    try {
      const state = getState() as RootState;
      const usageId =
        state.coupon?.couponUsageId ??
        state.coupon?.appliedCoupon?.usageId ??
        null;

      if (usageId) {
        await axiosInstance.delete(`/web/coupons/my-coupon-usage/${usageId}`);
      }

      return { usageId };
    } catch (error: any) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to remove coupon",
      );
    }
  },
);

// Async thunk to apply coupon
export const applyCoupon = createAsyncThunk(
  "coupon/apply",
  async (
    {
      couponCode,
      total,
      cart,
      destination,
      shippingMethodId,
    }: {
      couponCode: string;
      total: number;
      cart: { id?: string | number; quantity?: number }[];
      // Where the order ships and how: coupons can depend on them (e.g. a
      // free-shipping coupon only for some countries or methods)
      destination?: {
        countryCode?: string | null;
        state?: string | null;
        postalCode?: string | null;
      } | null;
      shippingMethodId?: number | string | null;
    },
    { getState, rejectWithValue },
  ) => {
    try {
      const state = getState() as RootState;
      // Coupons work only in the currency they were created in: with the
      // selected currency the backend rejects a wrong-currency coupon here
      // (400 + message) instead of later at order-calculate / place-order
      const currencyId = state.currency?.selectedCurrencyPayload?.id;
      const text = (v?: string | null) => String(v ?? "").trim() || undefined;
      const methodId =
        shippingMethodId != null && shippingMethodId !== ""
          ? Number(shippingMethodId)
          : undefined;
      const response = await axiosInstance.post(
        "/web/coupons/apply-couponcode",
        {
          couponCode,
          cart: cart.map((item) => ({
            productId: Number(item.id),
            quantity: item.quantity || 1,
          })),
          currencyId,
          countryCode: text(destination?.countryCode),
          state: text(destination?.state),
          postalCode: text(destination?.postalCode),
          shippingMethodId: Number.isFinite(methodId) ? methodId : undefined,
          manualDiscount: Number(state.coupon?.manualDiscount) || 0,
        },
      );

      const coupon = response?.data?.data;

      // One coupon per order: the new one is valid, so remove the one applied
      // before. Otherwise my-coupon-usage can still return the old coupon,
      // the order is priced with it again and the new total never shows.
      const { coupon: couponState } = getState() as RootState;
      const previousUsageId =
        couponState?.couponUsageId ??
        couponState?.appliedCoupon?.usageId ??
        null;
      const previousCode = couponState?.appliedCoupon?.couponCode ?? "";
      if (
        previousUsageId &&
        previousCode.toLowerCase() !== String(couponCode).toLowerCase()
      ) {
        try {
          await axiosInstance.delete(
            `/web/coupons/my-coupon-usage/${previousUsageId}`,
          );
        } catch {
          // Already gone: nothing to remove
        }
      }

      let discountAmount = 0;

      if (coupon.discountType === "per_total_discount") {
        discountAmount = Number(coupon.discountAmount);
      } else if (coupon.discountType === "percentage_discount") {
        discountAmount = (total * Number(coupon.discountAmount)) / 100;
      }

      return { coupon: normalizeCoupon(coupon), discountAmount };
    } catch (error: any) {
      // Re-applying the applied coupon failed (it no longer fits this
      // address/method): remove its usage too, or my-coupon-usage brings it
      // back on the next page load
      const { coupon: couponState } = getState() as RootState;
      const usageId =
        couponState?.couponUsageId ??
        couponState?.appliedCoupon?.usageId ??
        null;
      const sameCode =
        String(couponState?.appliedCoupon?.couponCode ?? "").toLowerCase() ===
        String(couponCode).toLowerCase();
      if (usageId && sameCode) {
        try {
          await axiosInstance.delete(`/web/coupons/my-coupon-usage/${usageId}`);
        } catch {
          // Already gone
        }
      }
      return rejectWithValue(
        error.response?.data?.message || "Failed to apply coupon",
      );
    }
  },
);

export const fetchLoadSavedQuote = createAsyncThunk(
  "cart/fetchLoadSavedQuote",
  async (quoteToken: string, thunkAPI) => {
    try {
      const res = await axiosInstance.post(
        `web/cart/load-saved-quote`,
        { quoteToken },
        { keepSignedIn: true },
      );
      const state = thunkAPI.getState() as RootState;
      const currentUserId = state.auth?.user?.id;
      const userId = res?.data?.data?.customer?.id;
      return res?.data;
    } catch (err: any) {
      // needsSignIn tells "sign in first" from a draft that no longer exists.
      // A deleted or wrong link is a 401 too ("Invalid or expired quote
      // token"), so the status alone can't: a missing sign-in says
      // "Unauthenticated."
      const status = err.response?.status as number | undefined;
      return thunkAPI.rejectWithValue({
        needsSignIn:
          status === HttpStatusEnum.FORBIDDEN ||
          (status === HttpStatusEnum.UNAUTHORIZED &&
            REGEX.UNAUTHENTICATED.test(err.response?.data?.message ?? "")),
        message: err.response?.data?.message || "Failed to load saved quote",
      });
    }
  },
);

export const fetchCustomerDiscounts = createAsyncThunk(
  "coupon/fetchCustomerDiscounts",
  async (_, thunkAPI) => {
    try {
      const res = await axiosInstance.get(`web/customer-discounts`);
      return res?.data;
    } catch (err: any) {
      return thunkAPI.rejectWithValue(
        err.response?.data?.message || "Failed to load saved quote",
      );
    }
  },
);
const couponSlice = createSlice({
  name: "coupon",
  initialState,
  reducers: {
    clearError: (state) => {
      state.error = null;
    },
    removeManualDiscount: (state) => {
      state.manualDiscount = 0;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(applyCoupon.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(applyCoupon.fulfilled, (state, action) => {
        state.loading = false;
        state.appliedCoupon = action.payload.coupon;
        state.discountAmount = action.payload.discountAmount;
        state.error = null;
      })
      .addCase(applyCoupon.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
        // The coupon that failed must not show as applied, or be sent to
        // order-calculate (e.g. re-applying the same code after the address
        // changed). A different coupon applied before stays.
        const failed = String(action.meta.arg?.couponCode ?? "").toLowerCase();
        const current = String(
          state.appliedCoupon?.couponCode ?? "",
        ).toLowerCase();
        if (failed && failed === current) {
          state.appliedCoupon = null;
          state.couponUsageId = null;
          state.discountAmount = 0;
        }
      })

      .addCase(fetchMyCouponUsage.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchMyCouponUsage.fulfilled, (state, action) => {
        state.loading = false;
        state.appliedCoupon = action.payload.activeUsage ?? null;
        state.couponUsageId = action.payload.couponUsageId ?? null;
        state.discountAmount = Number(action.payload.discountAmount ?? 0);
        state.manualDiscount = Number(action?.payload?.manualDiscount ?? 0);
        state.error = null;
      })
      .addCase(fetchMyCouponUsage.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })

      .addCase(removeCoupon.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(removeCoupon.fulfilled, (state) => {
        state.loading = false;
        state.appliedCoupon = null;
        state.couponUsageId = null;
        state.discountAmount = 0;
        state.error = null;
      })
      .addCase(removeCoupon.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })

      .addCase(fetchLoadSavedQuote.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchLoadSavedQuote.fulfilled, (state, action) => {
        state.loading = false;
        const coupon = {
          discountAmount: Number(action?.payload?.data?.discountAmount),
          couponCode: action?.payload?.data?.couponCode,
        };
        let quoteToken: string | null = null;
        const isDraftUrl = action?.payload?.data?.isDraftUrl;
        const orderId = action?.payload?.data?.id;
        if (isDraftUrl) {
          try {
            quoteToken = new URL(isDraftUrl).searchParams.get("quoteToken");
            state.orderId = orderId;
          } catch {
            quoteToken = null;
          }
        }

        // state.quoteToken = quoteToken;
        state.error = null;
      })
      .addCase(fetchLoadSavedQuote.rejected, (state, action) => {
        state.loading = false;
        state.error =
          (action.payload as { message?: string } | undefined)?.message ??
          "Failed to load saved quote";
      });
  },
});

export const { clearError, removeManualDiscount } = couponSlice.actions;
export default couponSlice.reducer;
