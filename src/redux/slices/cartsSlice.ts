// src/redux/slices/cartsSlice.ts
import { CHECKOUT_STORAGE_KEY } from "@/app/components/CheckoutComponent/CheckoutComponent";
import axiosInstance from "@/lib/axiosInstance";
import { rejectedMessage } from "@/redux/rejectedMessage";
import { cartErrorOf, hasFieldErrors } from "@/utils/cartError";
import { errorMessage } from "@/utils/message";
import { getFromStorage, setInStorage } from "@/utils/storage";
import type { StockPosition } from "@/utils/stock";
import { createAsyncThunk, createSlice, PayloadAction } from "@reduxjs/toolkit";
export interface CartItem {
  productId: any;
  quantity: number;
  // How the line is filled from stock (cart/list)
  stockPosition?: StockPosition | null;
  // baki jo bhi props product ke andar aate hain unhe dynamically allow karenge
  [key: string]: any;
}
interface ShippingRates {
  country: string;
  state: string;
  city: string;
  zip: string;
  cartIds: number[]; // ya string[]
  rate: any;
}
// A custom product on a draft order (not in the catalog). `cart/list` sends
// them in `draftCustomItems`, apart from the cart rows: they are shown, but
// never sent in products[] (the backend adds their price itself)
export interface DraftCustomItem {
  orderItemId: number;
  isCustom: true;
  name: string;
  sku?: string | null;
  quantity: number;
  price: number;
  lineTotal: number;
  currencyCode?: string;
}

// The address of a draft order opened from its link, as checkout's fields
export interface DraftAddress {
  firstName: string;
  lastName: string;
  company: string;
  phone: string;
  address1: string;
  address2: string;
  city: string;
  country: string;
  state: string;
  zip: string;
}

interface CartState {
  items: CartItem[];
  draftCustomItems: DraftCustomItem[];
  // Set only for a draft with only custom products (see Cart.tsx)
  draftAddress: DraftAddress | null;
  // When backordered items ship; null when nothing is backordered
  shippingExpectationMessage: string | null;
  loading: boolean;
  cartLoading: boolean;
  // The cart list has come back (or failed) once since the page loaded
  loaded: boolean;
  redirectToCart: string | null;
  error: any;
}

export const addCart = createAsyncThunk(
  "cart/addCart",
  async ({ data }: { data: CartItem }, thunkAPI) => {
    try {
      const res = await axiosInstance.post(`web/cart/add-cart`, data);

      return res.data;
    } catch (err: any) {
      return thunkAPI.rejectWithValue(
        cartErrorOf(err, "Failed to add to cart"),
      );
    }
  },
);
export const cartTransfer = createAsyncThunk(
  "cart/addCart",
  async ({ data }: any, thunkAPI) => {
    try {
      const res = await axiosInstance.post(`web/cart/transfer`);
      return res.data;
    } catch (err: any) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return thunkAPI.rejectWithValue(
        err.response?.data?.message || "Failed to add cart",
      );
    }
  },
);
export const clearAllCart = createAsyncThunk(
  "cart/clearCart",
  async (_, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.delete("/web/cart/clear-all");

      return response.data;
    } catch (error: any) {
      return rejectWithValue(
        error.response?.data || {
          message: "Failed to clear cart",
        },
      );
    }
  },
);

export const addBySku = createAsyncThunk(
  "cart/addBySku",
  async (data: { sku: string; quantity: number }, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.post("/web/cart/add-by-sku", data);

      return response.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data);
    }
  },
);

export const fetchCartList = createAsyncThunk(
  "cart/fetchCartList",
  async (_, thunkAPI) => {
    try {
      const res = await axiosInstance.get(`web/cart/list`);
      return res.data;
    } catch (err: any) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return thunkAPI.rejectWithValue(
        err.response?.data?.message || "Failed to add cart",
      );
    }
  },
);

export const updateCart = createAsyncThunk(
  "cart/update",
  async (
    { id, data }: { id: string | number; data: any },
    { rejectWithValue },
  ) => {
    try {
      const response = await axiosInstance.put(`web/cart/update/${id}`, data);
      return response.data;
    } catch (error: any) {
      return rejectWithValue(cartErrorOf(error, "Failed to update cart"));
    }
  },
);

// A draft's custom product: only its quantity can change (at least 1)
export const updateCustomItem = createAsyncThunk(
  "cart/updateCustomItem",
  async (
    { orderItemId, quantity }: { orderItemId: number; quantity: number },
    { rejectWithValue },
  ) => {
    try {
      const response = await axiosInstance.put(
        `web/cart/update-custom-item/${orderItemId}`,
        { quantity },
      );
      return response.data;
    } catch (error: any) {
      return rejectWithValue(cartErrorOf(error, "Failed to update cart"));
    }
  },
);

export const deleteCart = createAsyncThunk(
  "account/updatecustomer",
  async ({ id }: { id: string | number }, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.delete(`web/cart/delete/${id}`);
      return response.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || error.message);
    }
  },
);
export const removeProducts = createAsyncThunk(
  "account/updatecustomer",
  async ({ product_ids }: { product_ids: number[] }, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.delete(
        "web/cart/cart-remove-product",
        {
          data: { product_ids },
        },
      );

      return response.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || error.message);
    }
  },
);

// Helper function to save cart into checkout localStorage
const saveCartToCheckoutStorage = (items: CartItem[]) => {
  try {
    const savedData = getFromStorage(CHECKOUT_STORAGE_KEY);
    if (!savedData) return;

    const checkoutData = savedData;
    checkoutData._cartItems = items.map((item) => ({
      id: item.id,
      productId: item.productId,
      name: item.name,
      price: item.price,
      quantity: item.quantity,
      image: item.image,
      // Add any other fields you need
    }));

    setInStorage(CHECKOUT_STORAGE_KEY, checkoutData);
  } catch (e) {}
};

const initialState: CartState = {
  items: [],
  draftCustomItems: [],
  draftAddress: null,
  shippingExpectationMessage: null,
  loading: false,
  cartLoading: false,
  loaded: false,
  redirectToCart: "false",
  error: null as string | any,
};

const cartsSlice = createSlice({
  name: "carts",
  initialState,
  reducers: {
    addToCart: (state, action: PayloadAction<any>) => {
      const newProduct = action.payload;
      const existingItem = state.items.find(
        (item) => item.id === newProduct.id,
      );

      if (existingItem) {
        // ✅ increase by selected quantity
        existingItem.quantity += newProduct.quantity || 1;
      } else {
        // ✅ add new product with selected quantity
        state.items.push({
          ...newProduct,
          quantity: newProduct.quantity || 1,
        });
      }
    },

    removeFromCart: (state, action: PayloadAction<string | number>) => {
      state.items = state.items.filter((item) => item.id !== action.payload);
      saveCartToCheckoutStorage(state.items);
    },

    increaseQty: (state, action: PayloadAction<string | number>) => {
      const item = state.items.find((i) => i.id === action.payload);
      if (item) {
        item.quantity += 1;
      }
    },

    decreaseQty: (state, action: PayloadAction<string | number>) => {
      const item = state.items.find((i) => i.id === action.payload);
      if (item && item.quantity > 1) {
        item.quantity -= 1;
      }
    },
    updateQty: (
      state,
      action: PayloadAction<{ id: string | number; quantity: number }>,
    ) => {
      const { id, quantity } = action.payload;
      const item = state.items.find((i) => i.id === id);
      if (item) {
        item.quantity = quantity < 1 ? 1 : quantity;
      }
    },
    clearCart: (state) => {
      state.items = [];
      state.draftCustomItems = [];
      state.draftAddress = null;
      state.shippingExpectationMessage = null;
    },
    setDraftAddress: (state, action: PayloadAction<DraftAddress | null>) => {
      state.draftAddress = action.payload;
    },
    // ✅ Restore Cart from localStorage
    restoreCart: (state, action: PayloadAction<any[]>) => {
      state.items = action.payload.map((item) => ({
        ...item,
        quantity: Number(item.quantity) || 1,
      }));
    },
  },

  extraReducers: (builder) => {
    builder

      // add
      .addCase(addCart.pending, (state) => {
        state.loading = true;
      })
      .addCase(addCart.fulfilled, (state, action) => {
        state.loading = false;
      })
      .addCase(addCart.rejected, (state, action) => {
        state.loading = false;
        state.error = rejectedMessage(action, "Failed to add to cart");
      })

      // update
      .addCase(updateCart.pending, (state) => {
        state.loading = true;
      })
      .addCase(updateCart.fulfilled, (state, action) => {
        state.loading = false;
      })
      .addCase(updateCart.rejected, (state, action) => {
        state.loading = false;
        state.error = rejectedMessage(action, "Failed to update cart");
      })

      // update a custom product
      .addCase(updateCustomItem.pending, (state) => {
        state.loading = true;
      })
      .addCase(updateCustomItem.fulfilled, (state) => {
        state.loading = false;
      })
      .addCase(updateCustomItem.rejected, (state, action) => {
        state.loading = false;
        state.error = rejectedMessage(action, "Failed to update cart");
      })

      // get
      .addCase(fetchCartList.pending, (state) => {
        state.cartLoading = true;
      })
      .addCase(fetchCartList.fulfilled, (state, action) => {
        state.cartLoading = false;
        state.loaded = true;
        state.draftCustomItems = Array.isArray(action.payload?.draftCustomItems)
          ? action.payload.draftCustomItems
          : [];
        // A draft with only custom products has no cart rows, but isn't empty
        state.redirectToCart =
          action.payload?.data?.length == 0 && !state.draftCustomItems.length
            ? "true"
            : "false";
        state.items =
          action.payload?.data?.map((item: any) => ({
            ...item.product,
            // The variant bought; links and reviews use catalogProductId
            id: item.productId ?? item.product?.id,
            catalogProductId: item.catalogProductId ?? item.product?.id,
            productOptions: item.productOptions ?? [],
            // Priced by the API (sale, bulk tier, price list): the price
            // every cart view and total uses, not the product's list price
            price: item.unitPrice ?? item.product?.price,
            calculatedPrice: item.unitPrice ?? item.product?.calculatedPrice,
            // The choice is made: one price, not the product's range
            priceRange: null,
            lineTotal: item.lineTotal ?? null,
            cartItemId: item.id,
            quantity: item.quantity,
            stockPosition: item.stockPosition ?? null,
          })) ?? [];
        state.shippingExpectationMessage =
          action.payload?.shippingExpectationMessage || null;
      })
      .addCase(fetchCartList.rejected, (state, action) => {
        state.cartLoading = false;
        state.loaded = true;
        state.draftCustomItems = [];
        state.redirectToCart = "true";
        state.error = rejectedMessage(action, "Failed to load cart");
      })

      // delete
      .addCase(deleteCart.pending, (state) => {
        state.loading = true;
      })
      .addCase(deleteCart.fulfilled, (state, action) => {
        state.loading = false;
      })
      .addCase(deleteCart.rejected, (state, action) => {
        state.loading = false;
        state.error = rejectedMessage(action, "Failed to remove from cart");
      })

      .addCase(clearAllCart.fulfilled, (state) => {
        state.items = [];
        state.shippingExpectationMessage = null;
      })

      .addCase(addBySku.pending, (state) => {
        state.loading = true;
      })
      .addCase(addBySku.fulfilled, (state, action) => {
        state.loading = false;
      })
      .addCase(addBySku.rejected, (state, action: any) => {
        state.loading = false;
        state.error = rejectedMessage(action, "Failed to add SKU to cart");

        // (field errors already have their own toasts)
        if (!hasFieldErrors(action.payload)) errorMessage(state.error);
      });
  },
  // ✅ NEW: Restore cart from localStorage
});

export const {
  addToCart,
  removeFromCart,
  increaseQty,
  decreaseQty,
  updateQty,
  clearCart,
  setDraftAddress,
  restoreCart,
} = cartsSlice.actions;

export default cartsSlice.reducer;
