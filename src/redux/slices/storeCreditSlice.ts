import axiosInstance from "@/lib/axiosInstance";
import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";

// The signed-in customer's store credit, always in the store's default currency
// (web/customer-profile → storeCredit "20.00"). Not persisted, so a page never opens with a balance from before the last order; SiteStartup
// loads it on every page load and sign-in.
interface StoreCreditState {
  balance: number;
}

const initialState: StoreCreditState = { balance: 0 };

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
      return { balance: Number(customer?.storeCredit) || 0 };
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
    },
  },
  extraReducers: (builder) => {
    builder.addCase(fetchStoreCredit.fulfilled, (state, action) => {
      state.balance = action.payload.balance;
    });
  },
});

export const { clearStoreCredit } = storeCreditSlice.actions;
export default storeCreditSlice.reducer;
