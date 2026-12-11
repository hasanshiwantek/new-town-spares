import { ENV_CONFIG } from "@/config/envConfig";
import { REGEX } from "@/const/regex";

// Edge-safe (used from middleware): plain fetch only, no browser/storage helpers.

export type RedirectResult = {
  redirect: string | null;
  entity_type?: string;
};

const REDIRECT_LOOKUP_TIMEOUT_MS = 3000;

const getStoreHeaders = (): Record<string, string> => {
  const headers: Record<string, string> = {};
  if (ENV_CONFIG.storeId) headers["storeId"] = ENV_CONFIG.storeId;
  if (ENV_CONFIG.storeHash) headers["X-Store-Hash"] = ENV_CONFIG.storeHash;
  return headers;
};

// Looks up whether an old storefront URL has been moved to a new one.
export const checkRedirect = async (
  path?: string | null,
): Promise<RedirectResult | null> => {
  if (!path || !ENV_CONFIG.baseURL) return null;
  const startedAt = Date.now();
  try {
    const base = ENV_CONFIG.baseURL.replace(REGEX.TRAILING_SLASHES, "");
    const res = await fetch(
      `${base}/web/check-redirect?path=${encodeURIComponent(path)}`,
      {
        headers: getStoreHeaders(),
        cache: "no-store",
        // A slow backend must not hold up every page load
        signal: AbortSignal.timeout(REDIRECT_LOOKUP_TIMEOUT_MS),
      },
    );
    // Read as text first so non-JSON error bodies are logged too
    const body = await res.text();
    if (!res.ok) return null;
    const data = JSON.parse(body);
    return data?.redirect ? data : null;
  } catch (error) {
    return null; // a failed lookup must never break the page
  }
};

const normalize = (p: string) => {
  let out = p;
  try {
    out = decodeURIComponent(p);
  } catch {}
  return out.replace(REGEX.TRAILING_SLASHES, "").toLowerCase();
};

// Returns the target to redirect to, or null when the current path is
// already the latest URL (avoids redirect loops).
export const getRedirectTarget = async (
  pathname?: string | null,
): Promise<string | null> => {
  const target = (await checkRedirect(pathname))?.redirect;
  if (!target || !pathname) return null;

  const targetPath = REGEX.HTTP_PREFIX.test(target)
    ? new URL(target).pathname
    : target;
  const isSameUrl = normalize(targetPath) === normalize(pathname);

  return isSameUrl ? null : target;
};
