import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getRedirectTarget } from "@/lib/api/redirect";
import { SEARCH_PATH } from "@/lib/searchUrl";
import { fetchAllowPurchasing } from "@/lib/api/storeSetting";
import { ENV_CONFIG } from "@/config/envConfig";

const isLocalHost = (host: string) =>
  /^(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)(:\d+)?$/i.test(host);

// The origin the shopper actually used: the forwarded / Host header, then
// NEXT_PUBLIC_SITE_URL on a production build behind a proxy that hides the
// host, then request.url (local dev, Vercel). Must stay absolute: Next's
// middleware adapter fails with a 500 on a relative Location.
const publicOriginOf = (request: NextRequest): string => {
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

// Top-level app routes that never have redirects. Redirects exist for
// product, category, page, brand and blog URLs, so /brand/* and /blogs/*
// must NOT be listed here.
const APP_ROUTES = new Set([
  "about-us",
  "action",
  "advanced-search",
  "api",
  "auth",
  "brands",
  "cart",
  "checkout",
  "compare",
  "contact-us",
  "my-account",
  "order-success",
  "payment-options",
  "privacyPolicy",
  "result",
  "sitemap",
  "wishlist",
  "xmlsitemap",
]);

// Real files served from /public (listed in next.config.ts) plus files Next
// serves itself. Any other path — even /hello/kaifabbas.png — may be an old
// URL, so it is checked for a redirect.
const STATIC_FILES = new Set<string>([
  ...JSON.parse(process.env.PUBLIC_FILE_PATHS || "[]"),
  "/favicon.ico",
  "/robots.txt",
]);

// BigCommerce's search URLs (?search_query=…) → the search results page
const OLD_SEARCH_PATHS = new Set(["/search", "/search.php"]);

const shouldCheckRedirect = (request: NextRequest) => {
  if (request.method !== "GET" && request.method !== "HEAD") return false;
  // Client-side navigations / RSC fetches are handled by the full request below
  if (request.headers.get("next-router-prefetch")) return false;

  const { pathname } = request.nextUrl;
  if (
    pathname === "/" ||
    pathname.startsWith("/_next/") ||
    STATIC_FILES.has(pathname)
  )
    return false;

  const firstSegment = pathname.split("/")[1];
  return !APP_ROUTES.has(firstSegment);
};

export async function middleware(request: NextRequest) {
  // Store ne purchasing band ki hai to checkout nahi khulta: real 307 to /cart
  // before any HTML, for page loads and client-side navigations alike.
  if (
    request.nextUrl.pathname === "/checkout" &&
    !request.headers.get("next-router-prefetch") &&
    !(await fetchAllowPurchasing())
  ) {
    const response = NextResponse.redirect(
      new URL("/cart", publicOriginOf(request)),
      307,
    );
    response.headers.set("Cache-Control", "no-store");
    return response;
  }

  // Redirect moved URLs here, before any HTML is rendered, so the browser
  // (and crawlers) get a real HTTP redirect instead of a streamed page that redirects
  // client-side after it has already painted.
  if (shouldCheckRedirect(request)) {
    const { pathname } = request.nextUrl;
    // A redirect set in admin wins
    const target =
      (await getRedirectTarget(pathname)) ??
      (OLD_SEARCH_PATHS.has(pathname.replace(/\/+$/, "").toLowerCase())
        ? SEARCH_PATH
        : null);
    if (target) {
      // Not request.url: under `next start` Next builds it from the server's
      // own hostname + port (https://localhost:3002/...), not the Host header.
      const url = new URL(target, publicOriginOf(request));
      if (!url.search) url.search = request.nextUrl.search;
      // 307 (temporary): browsers don't cache it, so editing a redirect in
      // admin takes effect immediately. 308 would be cached permanently.
      const response = NextResponse.redirect(url, 307);
      // Old URLs can end in .png/.jpg, which next.config.ts gives a 1-year
      // immutable cache header — that would cache this redirect too.
      response.headers.set("Cache-Control", "no-store");
      return response;
    }
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-full-url", request.url);
  requestHeaders.set("x-pathname", request.nextUrl.pathname);

  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
