// lib/axiosInstance.ts
import { ENV_CONFIG } from "@/config/envConfig";
import { getStoreHeaders } from "@/lib/apiFetch";
import { errorMessage } from "@/utils/message";
import {
  getFromStorage,
  getPersistedAuth,
  getSessionId,
  removeFromStorage,
} from "@/utils/storage";
import axios from "axios";
import { HttpStatusEnum } from "@/const/httpStatus";

declare module "axios" {
  export interface AxiosRequestConfig {
    // A 401 of this request doesn't sign the shopper out: the caller handles it
    keepSignedIn?: boolean;
  }
}

const currentToken = () => getPersistedAuth()?.token ?? getFromStorage("token");

// Clears the signed-in state. Set by Providers.tsx: the store imports this file,
// so it can't be imported here, and loading it on a 401 delayed the sign-out.
let clearSignIn: (() => Promise<unknown>) | null = null;
export const setClearSignIn = (clear: () => Promise<unknown>) => {
  clearSignIn = clear;
};

// Several requests can 401 at once; log out only once.
let isLoggingOut = false;

// The backend refused `failedAuth` (the request's Authorization header): sign
// out here and go to the login page. No logout request: the token is already
// dead, and waiting for the answer kept the shopper on a broken page.
const handleUnauthenticated = async (failedAuth: string) => {
  if (typeof window === "undefined" || isLoggingOut) return;
  // A late 401 from before a new sign-in must not end the new one
  if (failedAuth !== `Bearer ${currentToken()}`) return;
  isLoggingOut = true;

  try {
    await clearSignIn?.();
    // Drop the legacy token keys too, or the next page load picks the dead
    // token back up and loops.
    removeFromStorage("token");
    removeFromStorage("tokenExpiry");
    removeFromStorage("user");
    // Not in a component, so no router here; replace() keeps history the same.
    // Skip when already there, or a 401 on the login page would reload forever.
    if (!window.location.pathname.startsWith("/auth/login")) {
      window.location.replace("/auth/login");
    }
  } finally {
    // Without a reload this file stays loaded: the next 401 must work too
    isLoggingOut = false;
  }
};

const axiosInstance = axios.create({
  baseURL: ENV_CONFIG.baseURL,
  // Free ngrok tunnels answer browser GETs with an HTML warning page without this
  headers: ENV_CONFIG.baseURL.includes("ngrok")
    ? { "ngrok-skip-browser-warning": "true" }
    : {},
});

axiosInstance.interceptors.request.use((config) => {
  // Store headers don't depend on the browser, so the server gets them too.
  config.headers.set(getStoreHeaders());

  if (typeof window !== "undefined") {
    const sessionId = getSessionId();
    const token = currentToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    if (sessionId) {
      config.headers["X-Session-ID"] = sessionId;
    }
  }

  return config;
});

axiosInstance.interceptors.response.use(
  (response) => {
    if (response.data?.message) {
    }
    return response;
  },
  (error) => {
    if (error.response?.data?.message) {
    }

    // Token expired/invalid: only when we actually sent one, so a failed
    // login (no token yet) doesn't trigger a logout.
    if (
      error.response?.status === HttpStatusEnum.UNAUTHORIZED &&
      error.config?.headers?.Authorization &&
      !error.config.keepSignedIn
    ) {
      handleUnauthenticated(String(error.config.headers.Authorization));
      return Promise.reject(error);
    }

    const errors = error.response?.data.errors;
    if (errors && typeof errors === "object") {
      Object.values(errors).forEach((fieldErrors) => {
        if (Array.isArray(fieldErrors)) {
          fieldErrors.forEach((err) => errorMessage(err));
        }
      });
    }

    return Promise.reject(error);
  },
);

export default axiosInstance;
