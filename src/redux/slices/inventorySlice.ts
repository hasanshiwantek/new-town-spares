import axiosInstance from "@/lib/axiosInstance";
import type { InventorySettings } from "@/utils/stock";
import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";

// Loaded once per page load, in SiteStartup
export const fetchInventorySettings = createAsyncThunk(
  "inventory/fetchInventorySettings",
  async (_, thunkAPI) => {
    try {
      const res = await axiosInstance.get("web/inventory/settings");
      return (res.data?.data ?? null) as InventorySettings | null;
    } catch (err: any) {
      return thunkAPI.rejectWithValue(
        err.response?.data?.message || "Failed to fetch inventory settings",
      );
    }
  },
);

interface InventoryState {
  // null = not loaded (or failed): no optional stock text is shown
  settings: InventorySettings | null;
}

const initialState: InventoryState = { settings: null };

const inventorySlice = createSlice({
  name: "inventory",
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder.addCase(fetchInventorySettings.fulfilled, (state, action) => {
      state.settings = action.payload;
    });
  },
});

export default inventorySlice.reducer;
