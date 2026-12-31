import { createSlice, PayloadAction } from "@reduxjs/toolkit";

// Products ticked for comparison, in the order they were ticked. Persisted, so
// they can be picked across several pages.
const initialState: { ids: number[] } = { ids: [] };

const compareSlice = createSlice({
  name: "compare",
  initialState,
  reducers: {
    toggleCompare: (state, action: PayloadAction<number>) => {
      const id = action.payload;
      state.ids = state.ids.includes(id)
        ? state.ids.filter((other) => other !== id)
        : [...state.ids, id];
    },
    removeCompare: (state, action: PayloadAction<number>) => {
      state.ids = state.ids.filter((id) => id !== action.payload);
    },
    clearCompare: (state) => {
      state.ids = [];
    },
  },
});

export const { toggleCompare, removeCompare, clearCompare } =
  compareSlice.actions;
export default compareSlice.reducer;
