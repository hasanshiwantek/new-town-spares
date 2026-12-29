import axiosInstance from "@/lib/axiosInstance";
import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";

// The signed-in customer's store credit and the currency it is in
// (web/customer-profile → storeCredit "20.00", currencyCode "EUR"). Not persisted, so
// a page never opens with a balance from before the last order; SiteStartup
// loads it on every page load and sign-in.
interface StoreCreditState {
  balance: number;
  currency: string | null; // null: not loaded, or the profile has none
}

const initialState: StoreCreditState = { balance: 0, currency: null };

export const fetchStoreCredit = createAsyncThunk(
  "storeCredit/fetch",
  // `token`: right after sign-in it may not be in storage yet, which is where
  // axiosInstance reads it from
  async (token: string, thunkAPI) => {
    try {
      const res = await axiosInstance.get("web/customer-profile", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const body = res.data;
      const customer =
        body?.data?.customer ?? body?.customer ?? body?.data ?? body;
      return {
        balance: Number(customer?.storeCredit) || 0,
        currency: customer?.currencyCode
          ? String(customer.currencyCode).toUpperCase()
          : "USD",
      };
    } catch (err: any) {
      return thunkAPI.rejectWithValue(
        err.response?.data?.message || "Failed to fetch store credit",
      );
    }
  },
);

const storeCreditSlice = createSlice({
  name: "storeCredit",
  initialState,
  reducers: {
    clearStoreCredit: (state) => {
      state.balance = 0;
      state.currency = null;
    },
  },
  extraReducers: (builder) => {
    builder.addCase(fetchStoreCredit.fulfilled, (state, action) => {
      state.balance = action.payload.balance;
      state.currency = action.payload.currency;
    });
  },
});

export const { clearStoreCredit } = storeCreditSlice.actions;
export default storeCreditSlice.reducer;
