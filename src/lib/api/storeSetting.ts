import { ENV_CONFIG } from "@/config/envConfig";
import { REGEX } from "@/const/regex";

// Edge-safe (used from middleware): plain fetch only, no browser/storage helpers.

const LOOKUP_TIMEOUT_MS = 3000;
// A dashboard change shows up within this window; checkout doesn't wait on
// the backend on every visit.
const CACHE_MS = 30_000;

let cached: { value: boolean; at: number } | null = null;

const getStoreHeaders = (): Record<string, string> => {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (ENV_CONFIG.storeId) headers["storeId"] = ENV_CONFIG.storeId;
  if (ENV_CONFIG.storeHash) headers["X-Store-Hash"] = ENV_CONFIG.storeHash;
  return headers;
};

// Settings > Miscellaneous > allowPurchasing.
// Setting nahi mili to purchase block mat karo: backend khud 403 deta hai.
export const fetchAllowPurchasing = async (): Promise<boolean> => {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.value;
  if (!ENV_CONFIG.baseURL) return true;
  try {
    const base = ENV_CONFIG.baseURL.replace(REGEX.TRAILING_SLASHES, "");
    const res = await fetch(`${base}/web/store-setting/get-store-setting`, {
      headers: getStoreHeaders(),
      cache: "no-store",
      signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
    });
    if (!res.ok) return true;
    const body = await res.json();
    const value = body?.data?.[0]?.miscellaneous?.allowPurchasing !== false;
    cached = { value, at: Date.now() };
    return value;
  } catch {
    return true;
  }
};
