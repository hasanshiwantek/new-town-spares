import { ENV_CONFIG } from "@/config/envConfig";
import { LIVE_HOSTS } from "@/const/appConstants";

const isLocalHost = (host: string) =>
  /^(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)(:\d+)?$/i.test(host);

// The origin the shopper actually used: the forwarded / Host header, then
// NEXT_PUBLIC_SITE_URL on a production build behind a proxy that hides the
// host, then request.url (local dev, Vercel). Must stay absolute: Next's
// middleware adapter fails with a 500 on a relative Location.
export const publicOriginOf = (request: Request): string => {
  const requestURL = new URL(request.url);
  let siteURL: URL | null = null;
  try {
    siteURL = ENV_CONFIG.siteURL ? new URL(ENV_CONFIG.siteURL) : null;
  } catch {}

  const firstOf = (name: string) =>
    request.headers.get(name)?.split(",")[0].trim() || "";
  const host = firstOf("x-forwarded-host") || firstOf("host");
  if (host && !isLocalHost(host)) {
    const proto =
      firstOf("x-forwarded-proto") ||
      (siteURL?.host === host ? siteURL.protocol : requestURL.protocol).replace(
        ":",
        "",
      );
    return `${proto}://${host}`;
  }
  if (process.env.NODE_ENV === "production" && siteURL) return siteURL.origin;
  return requestURL.origin;
};

// Only the live store may be in search results. Decided by domain, so a test
// server without DISALLOW_INDEXING stays out too.
export const isIndexingAllowed = (request: Request): boolean =>
  !ENV_CONFIG.disallowIndexing &&
  LIVE_HOSTS.includes(new URL(publicOriginOf(request)).hostname);
