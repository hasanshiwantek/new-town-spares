import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axiosInstance from "@/lib/axiosInstance";
import type { ListingFilter } from "@/app/components/Filters/FilterPanel";

interface AdvanceState {
  loading: boolean;
  success: string | null;
  error: string | null;
  products: any;
  categories: any;
  brands: any;
  productCount: number;
  pagination: any;
  // Set up in the dashboard (Products > Filtering); empty while it's off
  filters: ListingFilter[];
  requestId: string | null; // the latest search; older answers are ignored
}

const initialState: AdvanceState = {
  loading: false,
  success: null,
  error: null,
  products: [],
  categories: [],
  brands: [],
  productCount: 0,
  pagination: null,
  filters: [],
  requestId: null,
};

// Search thunk
export const advancedSearch = createAsyncThunk(
  "advanceSearch/advancedSearch",
  // The query string of `web/search`
  async (query: string, thunkAPI) => {
    try {
      const res = await axiosInstance.get(
        `web/search?${query.replace(/%2C/g, ",")}`,
      );
      return res.data;
    } catch (err: any) {
      return thunkAPI.rejectWithValue(
        err.response?.data?.message || "Search failed",
      );
    }
  },
);
const advanceSearchSlice = createSlice({
  name: "advanceSearch",
  initialState,
  reducers: {
    clearSearchData: (state) => {
      // state.searchData = null;
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // Search
      .addCase(advancedSearch.pending, (state, action) => {
        state.loading = true;
        state.requestId = action.meta.requestId;
        // state.searchData = null;
        state.error = null;
      })
      .addCase(advancedSearch.fulfilled, (state, action) => {
        if (state.requestId !== action.meta.requestId) return;
        const { data } = action.payload;
        state.loading = false;
        state.products = data?.products?.items || [];
        state.categories = data?.categories?.items || [];
        state.brands = data?.brands?.items || [];
        state.productCount = data?.products?.count;
        state.pagination = data?.products?.pagination;
        state.filters = data?.filteringEnabled ? (data.filters ?? []) : [];
      })
      .addCase(advancedSearch.rejected, (state, action) => {
        if (state.requestId !== action.meta.requestId) return;
        state.loading = false;
        state.error = action.payload as string;
      });
  },
});

export const { clearSearchData } = advanceSearchSlice.actions;
export default advanceSearchSlice.reducer;
