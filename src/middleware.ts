import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { pageExists } from "@/lib/api/pageExists";
import { getRedirectTarget } from "@/lib/api/redirect";
import { SEARCH_PATH } from "@/lib/searchUrl";
import { fetchAllowPurchasing } from "@/lib/api/storeSetting";
import { HttpStatusEnum } from "@/const/httpStatus";
import { isIndexingAllowed, publicOriginOf } from "@/lib/publicOrigin";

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

// Pages for one shopper, never in search results on any domain
const PRIVATE_ROUTES = new Set([
  "action",
  "advanced-search",
  "auth",
  "cart",
  "checkout",
  "my-account",
  "order-success",
  "wishlist",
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

// Shows the page, with noindex unless it may be in search results
const showPage = (
  request: NextRequest,
  requestHeaders: Headers,
  status?: number,
) => {
  const response = NextResponse.next({
    status,
    request: { headers: requestHeaders },
  });
  const firstSegment = request.nextUrl.pathname.split("/")[1];
  if (PRIVATE_ROUTES.has(firstSegment) || !isIndexingAllowed(request)) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  return response;
};

export async function middleware(request: NextRequest) {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-full-url", request.url);
  requestHeaders.set("x-pathname", request.nextUrl.pathname);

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

  // "Complete Your Order" link of abandoned cart emails: the cart page itself
  // restores the cart. The token is renamed because ?token= is a sign-in link
  // on every page (SiteStartup). The coupon comes from the recover API.
  if (/^\/cart\/recover\/?$/i.test(request.nextUrl.pathname)) {
    const url = new URL("/cart", publicOriginOf(request));
    url.search = request.nextUrl.search;
    url.searchParams.delete("token");
    url.searchParams.delete("couponCode");
    url.searchParams.set(
      "recoverToken",
      request.nextUrl.searchParams.get("token") ?? "",
    );
    const response = NextResponse.redirect(url, 307);
    response.headers.set("Cache-Control", "no-store");
    return response;
  }

  // Redirect moved URLs here, before any HTML is rendered, so the browser
  // (and crawlers) get a real HTTP redirect instead of a streamed page that redirects
  // client-side after it has already painted.
  if (shouldCheckRedirect(request)) {
    const { pathname } = request.nextUrl;
    // A redirect set in admin wins

    // In-app navigations ("empty") have no status to show: the page itself
    // answers them with the 404 page
    const isPageLoad = request.headers.get("sec-fetch-dest") !== "empty";
    const [redirectTarget, exists] = await Promise.all([
      getRedirectTarget(pathname),
      !isPageLoad || pageExists(pathname),
    ]);
    const target =
      redirectTarget ??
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
    // A real 404 status for the page, which shows the 404 page. Its own
    // notFound() comes too late for that: PersistGate renders nothing on the
    // server, so the response has already started with a 200.
    if (!exists) {
      return showPage(request, requestHeaders, HttpStatusEnum.NOT_FOUND);
    }
  }

  return showPage(request, requestHeaders);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
