import axiosInstance from "@/lib/axiosInstance";
import { rejectedMessage } from "@/redux/rejectedMessage";
import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";

export const fetchShippingRates = createAsyncThunk(
  "shippingZone/fetchShippingRates",
  async ({ data }: { data: any }, thunkAPI) => {
    const { destination } = data;
    const state = thunkAPI.getState() as any;
    const currency =
      state?.currency?.selectedCurrency || state?.currency?.baseCurrency;
    try {
      const res = await axiosInstance.post(`web/checkout/get-shipping-rates`, {
        destination,
        currency,
      });
      return res.data;
    } catch (err: any) {
      return thunkAPI.rejectWithValue(
        err.response?.data?.message || "Failed to fetch shipping rates",
      );
    }
  },
);

export const addShippingCost = createAsyncThunk(
  "cart/shipping-by-rate",
  async (data, thunkAPI) => {
    try {
      const res = await axiosInstance.post(
        `web/cart/add/shipping-by-rate`,
        data,
      );
      return res.data;
    } catch (err: any) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return thunkAPI.rejectWithValue(
        err.response?.data?.message || "Failed to add cart",
      );
    }
  },
);
// The saved shipping detail in a shipping-by-rate save response, if the
// backend returns it in the same shape as `get/shipping-by-rate`
export const savedDetailOf = (payload: any) =>
  payload?.data?.rate && payload?.data?.country ? payload.data : null;

export const fetchShippingRate = createAsyncThunk(
  "cart/fetchShippingDetails",
  async (_, thunkAPI) => {
    try {
      const res = await axiosInstance.get(`web/cart/get/shipping-by-rate`);
      return res.data;
    } catch (err: any) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return thunkAPI.rejectWithValue(
        err.response?.data?.message || "Failed to fetch shipping details",
      );
    }
  },
);
// The shipping/billing parts of a saved checkout form (`web/checkout-form/get`
// → data). The API returns them as `shippingFormData` / `billingFormData`;
// older responses used `shipping_form_data` / `billing_form_data`.
export const savedFormOf = (data: any) => ({
  shipping: data?.shippingFormData ?? data?.shipping_form_data ?? null,
  billing: data?.billingFormData ?? data?.billing_form_data ?? null,
});

// The oldest of the signed-in shopper's saved addresses
// (`web/customer-address/list`): earliest createdAt, then lowest id
export const oldestAddressOf = (addresses: any[] | null | undefined) => {
  const list = Array.isArray(addresses) ? addresses.filter(Boolean) : [];
  const time = (a: any) => {
    const t = Date.parse(a?.createdAt ?? "");
    return Number.isNaN(t) ? Infinity : t;
  };
  return (
    [...list].sort(
      (a, b) =>
        time(a) - time(b) || Number(a?.id ?? 0) - Number(b?.id ?? 0),
    )[0] ?? null
  );
};

// Whether the form's shipping address is this saved address
// The destination a coupon is checked against: only the shipping saved on
// the cart (shippingDetail), like BigCommerce checks the cart's saved
// address. Address fields typed but not saved don't count; with nothing
// saved there is no destination (location-limited coupons are refused).
export const couponDestinationOf = (saved: any) =>
  saved?.country
    ? {
        countryCode: saved.country as string,
        state: (saved.state ?? null) as string | null,
        postalCode: (saved.zip ?? null) as string | null,
      }
    : null;

export const isSameAddress = (form: any, saved: any) =>
  !!saved &&
  !!String(form?.address1 ?? "").trim() &&
  String(form?.address1 ?? "").trim() ===
    String(saved?.addressLine1 ?? "").trim() &&
  String(form?.zip ?? "").trim() === String(saved?.zip ?? "").trim() &&
  String(form?.country ?? "") === String(saved?.country ?? "");

export const getCheckoutForm = createAsyncThunk(
  "cart/checkout-form/get",
  async (_, thunkAPI) => {
    try {
      const res = await axiosInstance.get(`web/checkout-form/get`);
      return res.data;
    } catch (err: any) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return thunkAPI.rejectWithValue(
        err.response?.data?.message || "Failed to fetch shipping details",
      );
    }
  },
);

export const checkoutFormSave = createAsyncThunk(
  "shippingZone/checkout-form",
  async ({ data }: { data: any }, thunkAPI) => {
    try {
      const res = await axiosInstance.post(`web/checkout-form/save`, data);
      return res.data;
    } catch (err: any) {
      return thunkAPI.rejectWithValue(
        err.response?.data?.message || "Failed to fetch shipping rates",
      );
    }
  },
);
export const removeShippingRate = createAsyncThunk(
  "shippingZone/remove-shipping-rate",
  async (_, thunkAPI) => {
    try {
      const res = await axiosInstance.delete(`web/cart/remove-shipping-rate`);
      return res.data;
    } catch (err: any) {
      return thunkAPI.rejectWithValue(
        err.response?.data?.message || "Failed to remove shipping rate",
      );
    }
  },
);

// The rates to offer from a get-shipping-rates answer. A draft order
// (`isDraftShipping`) gets only the method chosen on it in the dashboard
// (`draftMethodId`), so checkout selects that one and it can't be changed.
// Matched by method id: the draft's saved rate can carry another service_type
// ("custom") than the list does. Every other cart gets the whole list.
export const offeredRatesOf = (data: any, savedServiceType?: string): any[] => {
  const rates: any[] = data?.rates?.rates ?? [];
  if (data?.isDraftShipping !== true || data.draftMethodId == null)
    return rates;
  const draftRates = rates.filter(
    (rate) => String(rate.method_id) === String(data.draftMethodId),
  );
  // Not offered for this address: the shopper picks from the list as usual
  if (!draftRates.length) return rates;
  // A carrier has several services under one method: keep the saved one
  const saved = draftRates.find(
    (rate) => rate.service_type === savedServiceType,
  );
  return saved ? [saved] : draftRates;
};

const initialState = {
  shippingRates: [] as any[],
  shippingDetail: null,
  saveDetail: null as any,
  ratesLoader: false,
  // A carrier quote has come back (or failed) at least once this page load.
  // Until then the rates list is empty only because it hasn't loaded yet.
  ratesQuoted: false,
  loading: false,
  error: null as string | null,
  // requestId of the latest fetchShippingRates: quotes take seconds and aren't
  // cancelled, so an older address's answer can arrive after a newer one
  ratesRequestId: null as string | null,
};

const shippingZoneSlice = createSlice({
  name: "shippingZone",
  initialState,
  reducers: {
    resetShippingRates: (state) => {
      state.shippingRates = [];
      state.ratesLoader = false;
      state.error = null;
      state.ratesRequestId = null; // quotes still in flight no longer apply
    },
    setShippingRates: (state, action) => {
      state.shippingRates = action.payload;
      state.ratesLoader = false;
      state.ratesQuoted = true;
      state.error = null;
      state.ratesRequestId = null;
    },
    // Show the rates loader as soon as a re-quote is scheduled (address typing
    // is debounced), not only once the request starts
    setRatesLoading: (state, action: { payload: boolean }) => {
      state.ratesLoader = action.payload;
    },
  },

  extraReducers: (builder) => {
    builder
      .addCase(fetchShippingRates.pending, (state, action) => {
        state.ratesLoader = true;
        state.ratesRequestId = action.meta.requestId;
      })
      // Only the latest quote updates the list; callers that need an older
      // one's answer read it from .unwrap()
      .addCase(fetchShippingRates.fulfilled, (state, action) => {
        if (action.meta.requestId !== state.ratesRequestId) return;
        state.ratesLoader = false;
        state.ratesQuoted = true;
        state.shippingRates = offeredRatesOf(
          action.payload?.data,
          (state.shippingDetail as any)?.rate?.service_type,
        );
        state.error = null;
      })
      .addCase(fetchShippingRates.rejected, (state, action) => {
        if (action.meta.requestId !== state.ratesRequestId) return;
        state.ratesLoader = false;
        state.ratesQuoted = true;
        // No rates for this address (e.g. NO_SHIPPING_ZONE): drop the list so
        // an earlier address's methods can't still be picked
        state.shippingRates = [];
        state.error = rejectedMessage(
          action,
          "Shipping is not available in your region.",
        );
      })

      // add shipping rate
      .addCase(addShippingCost.pending, (state) => {
        state.loading = true;
      })
      .addCase(addShippingCost.fulfilled, (state, action) => {
        state.loading = false;
        // When the save response already carries the saved shipping detail,
        // use it, so callers can skip re-reading it with fetchShippingRate
        if (savedDetailOf(action.payload)) {
          state.shippingDetail = action.payload.data;
        }
      })
      .addCase(addShippingCost.rejected, (state, action) => {
        state.loading = false;
        // rejectWithValue carries the backend's message; action.error.message
        // is only RTK's generic "Rejected"
        state.error = rejectedMessage(
          action,
          "Failed to save the shipping method",
        );
      })

      // get shipping rate
      .addCase(fetchShippingRate.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchShippingRate.fulfilled, (state, action) => {
        state.shippingDetail = action.payload?.data || null;
        state.loading = false;
      })
      .addCase(fetchShippingRate.rejected, (state) => {
        // 404 = no shipping method saved on the cart yet (normal before one is
        // picked): not an error to show. Callers still catch the rejection.
        state.loading = false;
        state.shippingDetail = null;
      })

      .addCase(getCheckoutForm.pending, (state) => {
        state.loading = true;
      })
      .addCase(getCheckoutForm.fulfilled, (state, action) => {
        state.saveDetail = action.payload?.data || null;
        state.loading = false;
      })
      .addCase(getCheckoutForm.rejected, (state) => {
        // No saved form just means an empty one; nothing to show the shopper
        state.loading = false;
        state.saveDetail = null;
      });
  },
});
export const { resetShippingRates, setShippingRates, setRatesLoading } =
  shippingZoneSlice.actions;

export default shippingZoneSlice.reducer;
