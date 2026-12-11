import { REGEX } from "@/const/regex";
import { getRedirectTarget } from "@/lib/api/redirect";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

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
  // Redirect moved URLs here, before any HTML is rendered, so the browser
  // (and crawlers) get a real HTTP redirect instead of a streamed page that redirects
  // client-side after it has already painted.
  console.log({ request });
  if (shouldCheckRedirect(request)) {
    const target = await getRedirectTarget(request.nextUrl.pathname);
    if (target) {
      // Behind a proxy (production: `next start` on port 3002) request.url is
      // the internal http://localhost:3002/..., so never resolve against it.
      // Relative targets go out as a relative Location; the browser resolves
      // it against the address it actually used. Absolute targets stay as-is.
      const url = new URL(target, "http://placeholder.invalid");
      if (!url.search) url.search = request.nextUrl.search;
      const location = REGEX.HTTP_PREFIX.test(target)
        ? url.toString()
        : url.pathname + url.search + url.hash;
      // 307 (temporary): browsers don't cache it, so editing a redirect in
      // admin takes effect immediately. 308 would be cached permanently.
      const response = new NextResponse(null, {
        status: 307,
        headers: { Location: location },
      });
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
