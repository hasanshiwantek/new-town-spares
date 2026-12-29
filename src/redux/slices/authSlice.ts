import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axiosInstance from "@/lib/axiosInstance";
import {
  removeFromSessionStorage,
  removeFromStorage,
  setInStorage,
} from "@/utils/storage";
import { removeManualDiscount } from "./couponSlice";
import { HttpStatusEnum } from "@/const/httpStatus";

export interface RegisterPayload {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  phoneNumber?: string;
  password_confirmation?: string;
  companyName?: string;
  addressLine1?: string;
  addressLine2?: string;
  suburb?: string;
  country?: string;
  state?: string;
  zip?: string;
}
interface SendMagicLinkPayload {
  email: string;
}
interface VerifyMagicLinkPayload {
  token: string;
}
interface AuthState {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  user: any;
  token: string | null;
  expireAt?: string | null;
  loginloading: boolean;
  loading: boolean;
  registerLoading: boolean;
  error: string | null;
  isAuthenticated: boolean;
  stores: { storeId: number; name?: string }[];
}

const initialState: AuthState = {
  user: null,
  token: null,
  expireAt: null,
  loginloading: false,
  registerLoading: false,
  error: null,
  isAuthenticated: false,
  stores: [],
  loading: false,
};

// Login thunk
export const loginUser = createAsyncThunk(
  "auth/login",
  async (data: any, thunkAPI) => {
    try {
      const res = await axiosInstance.post("customer-login", data);

      return res.data;
    } catch (err: any) {
      console.groupEnd();
      return thunkAPI.rejectWithValue(
        err.response?.data?.message || "Login failed",
      );
    }
  },
);
// customer profile thunk
export const customerProfile = createAsyncThunk(
  "auth/customer-profile",
  async (_, thunkAPI) => {
    try {
      const res = await axiosInstance.get("web/customer-profile");
      return res.data;
    } catch (err: any) {
      return thunkAPI.rejectWithValue(
        err.response?.data?.message || "Failed to fetch profile",
      );
    }
  },
);

export const customerLogout = createAsyncThunk(
  "auth/customerLogout",
  async (_, thunkAPI) => {
    let lastError: any = null;

    try {
      const res = await axiosInstance.post("web/customer/logout");
      return res.data;
    } catch (err: any) {
      lastError = err;
      if (err.response?.status !== HttpStatusEnum.NOT_FOUND) {
        return thunkAPI.rejectWithValue(
          err.response?.data?.message || "Logout failed",
        );
      }
    }
    return thunkAPI.rejectWithValue(
      lastError?.response?.data?.message || "Logout failed",
    );
  },
);

// Register thunk
export const registerUser = createAsyncThunk(
  "auth/registerUser",
  async (formData: RegisterPayload, thunkAPI) => {
    try {
      const res = await axiosInstance.post("user/register", formData);
      return res.data;
    } catch (err: any) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return thunkAPI.rejectWithValue(
        err.response?.data?.message || "Registration failed",
      );
    }
  },
);

// Update Password thunk
export const updatePassword = createAsyncThunk(
  "auth/updatePassword",
  async ({ data }: { data: any }, thunkAPI) => {
    try {
      const res = await axiosInstance.post("auth/change-password", data);
      return res.data;
    } catch (err: any) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return thunkAPI.rejectWithValue(
        err.response?.data?.message || "Password Updation failed",
      );
    }
  },
);
export const checkAuthToken = createAsyncThunk(
  "auth/checkToken",
  async (_, thunkAPI) => {
    try {
      const res = await axiosInstance.post(`web/customer/check-token`);
      return res.data;
    } catch (err: any) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return thunkAPI.rejectWithValue(
        err.response?.data?.message || "Failed to check token",
      );
    }
  },
);

export const sendMagicLink = createAsyncThunk(
  "auth/sendMagicLink",
  async (payload: SendMagicLinkPayload, thunkAPI) => {
    try {
      const res = await axiosInstance.post("auth/send-magic-link", payload);
      return res.data;
    } catch (err: any) {
      return thunkAPI.rejectWithValue(
        err.response?.data?.message || "Failed to send magic link",
      );
    }
  },
);

export const verifyMagicLink = createAsyncThunk(
  "auth/verifyMagicLink",
  async (payload: VerifyMagicLinkPayload, thunkAPI) => {
    try {
      const res = await axiosInstance.post("auth/verify-magic-link", payload);
      return res.data;
    } catch (err: any) {
      return thunkAPI.rejectWithValue(
        err.response?.data?.message || "Magic link is invalid or expired",
      );
    }
  },
);
const clearAuthStorage = () => {
  if (typeof window === "undefined") {
    return;
  }

  removeManualDiscount();
  ["persist:auth", "token", "tokenExpiry", "user"].forEach((key) => {
    removeFromStorage(key);
  });
};
// Slice
const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    logout: (state) => {
      state.user = null;
      state.token = null;
      state.expireAt = null;
      state.isAuthenticated = false;
      state.loading = false;
      clearAuthStorage();
    },
  },
  extraReducers: (builder) => {
    builder
      // Pending
      .addCase(loginUser.pending, (state) => {
        state.loginloading = true;
        state.error = null;
      })
      .addCase(customerProfile.pending, (state) => {
        state.loginloading = true;
        state.error = null;
      })
      .addCase(registerUser.pending, (state) => {
        state.registerLoading = true;
        state.error = null;
      })

      // Fulfilled - login
      .addCase(loginUser.fulfilled, (state, action) => {
        const { user, customer, token, expireAt } =
          action.payload.data || action.payload;
        state.loginloading = false;
        state.user = user || customer;
        state.token = token;
        state.expireAt = expireAt;
        state.isAuthenticated = true;
      })

      // Fulfilled - register
      .addCase(registerUser.fulfilled, (state, action) => {
        const { user, customer, token, expireAt } =
          action.payload.data || action.payload;
        state.registerLoading = false;
        state.user = customer || user;
        state.token = token;
        state.expireAt = expireAt;
        state.isAuthenticated = true;
      })
      .addCase(customerProfile.fulfilled, (state, action) => {
        const { user, customer, token, expireAt } = action.payload;
        state.loginloading = false;
        state.user = user || customer;
        state.token = token;
        state.expireAt = expireAt;
        state.isAuthenticated = true;
        setInStorage("token", token);
        setInStorage("tokenExpiry", expireAt);
        setInStorage("user", customer);
      })
      // Rejected
      .addCase(loginUser.rejected, (state, action) => {
        state.loginloading = false;
        state.error = action.payload as string;
      })
      .addCase(customerProfile.rejected, (state, action) => {
        state.loginloading = false;
        state.error = action.payload as string;
      })
      .addCase(registerUser.rejected, (state, action) => {
        state.registerLoading = false;
        state.error = action.payload as string;
      })
      .addCase(customerLogout.pending, (state) => {
        state.error = null;
        state.loading = true;
      })
      .addCase(customerLogout.fulfilled, (state) => {
        state.user = null;
        state.token = null;
        state.expireAt = null;
        state.loading = false;
        state.isAuthenticated = false;
        state.stores = [];
        state.loginloading = false;
        state.registerLoading = false;
        clearAuthStorage();
      })
      .addCase(customerLogout.rejected, (state, action) => {
        state.loading = false;
        state.error = null;
      })

      // Send Magic Link
      .addCase(sendMagicLink.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(sendMagicLink.fulfilled, (state) => {
        state.loading = false;
      })
      .addCase(sendMagicLink.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })

      .addCase(verifyMagicLink.pending, (state) => {
        state.error = null;
      })
      .addCase(verifyMagicLink.fulfilled, (state, action) => {
        const { customer, token, expireAt, store, permissions } =
          action.payload;

        state.user = customer;
        state.token = token;
        state.expireAt = expireAt;
        state.isAuthenticated = true;
        state.error = null;
        if (token) {
          setInStorage("token", token);
          setInStorage("tokenExpiry", expireAt);
          setInStorage("user", customer);
        }
      })
      .addCase(verifyMagicLink.rejected, (state, action) => {
        state.isAuthenticated = false;
        state.error = action.payload as string;
      });
  },
});

export const { logout } = authSlice.actions;
export default authSlice.reducer;
