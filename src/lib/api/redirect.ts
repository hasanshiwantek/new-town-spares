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

const MAX_REDIRECT_HOPS = 5;

const pathOf = (target: string) =>
  REGEX.HTTP_PREFIX.test(target) ? new URL(target).pathname : target;

// Returns the final target to redirect to, or null when the current path is
// already the latest URL. Follows chains (A → B → C goes straight to C) so the
// shopper gets one redirect, and returns null on a cycle (A → B → A, e.g. two
// admin redirects pointing at each other), which would otherwise loop forever
// (ERR_TOO_MANY_REDIRECTS). Extra lookups happen only when a redirect exists.
export const getRedirectTarget = async (
  pathname?: string | null,
): Promise<string | null> => {
  if (!pathname) return null;
  const seen = new Set([normalize(pathname)]);
  let finalTarget: string | null = null;
  let current = pathname;

  for (let hop = 0; hop < MAX_REDIRECT_HOPS; hop++) {
    const target = (await checkRedirect(current))?.redirect;
    if (!target) break;
    const key = normalize(pathOf(target));
    if (seen.has(key)) {
      // hop 0: the path redirects to itself; later: a cycle
      if (hop > 0) console.warn("Redirect cycle, not redirecting:", [...seen, key]);
      return null;
    }
    seen.add(key);
    finalTarget = target;
    // An absolute target may be another site: end the chain there
    if (REGEX.HTTP_PREFIX.test(target)) break;
    current = target;
  }
  return finalTarget;
};
