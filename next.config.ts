import type { NextConfig } from "next";
import { readdirSync } from "node:fs";
import path from "node:path";

// Fail `next dev` / `next build` when a required env var is missing, instead of
// shipping a build that silently calls the wrong API or drops the storeId header.
// Keep in sync with src/config/envConfig.ts and .env.example.
const REQUIRED_ENV = [
  "NEXT_PUBLIC_API_URL",
  "NEXT_PUBLIC_SITE_URL",
  "NEXT_PUBLIC_STORE_ID",
  "NEXT_PUBLIC_RECAPTCHA_SITE_KEY",
  "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY",
  "GEONAMES_USERNAME",
];
const missingEnv = REQUIRED_ENV.filter((name) => !process.env[name]?.trim());
if (missingEnv.length) {
  throw new Error(
    `Missing required environment variables: ${missingEnv.join(", ")}. ` +
      "Set them in .env (see .env.example) or in Vercel → Settings → Environment Variables.",
  );
}

// ---------------------------------------------------------------- security headers

const isDev = process.env.NODE_ENV !== "production";
const apiOrigin = new URL(process.env.NEXT_PUBLIC_API_URL!).origin;

// Third-party origins the storefront loads from. The browser blocks anything
// not listed, so add the origin here with each new integration, including a
// script from a new host in the dashboard's script manager. What gets blocked
// shows up in /api/csp-report (Vercel logs).
const CSP_SOURCES = {
  script: [
    "https://js.stripe.com",
    "https://*.js.stripe.com",
    "https://www.google.com", // reCAPTCHA
    "https://www.gstatic.com", // reCAPTCHA
    "https://widget.trustpilot.com",
    // Analytics/marketing hosts admins may add through the scripts manager
    "https://www.googletagmanager.com",
    "https://www.google-analytics.com",
    "https://connect.facebook.net",
    "https://*.clarity.ms",
    "https://*.hotjar.com",
  ],
  connect: [
    apiOrigin,
    "https://api.stripe.com",
    "https://widget.advertsedge.com", // reviews/stats widget
    "https://www.google.com",
    "https://www.googletagmanager.com",
    "https://*.google-analytics.com",
    "https://*.analytics.google.com",
    "https://www.facebook.com",
    "https://connect.facebook.net",
    "https://*.clarity.ms",
    "https://*.hotjar.com",
    "https://*.hotjar.io",
    "wss://*.hotjar.com",
  ],
  frame: [
    "https://js.stripe.com",
    "https://*.js.stripe.com",
    "https://hooks.stripe.com", // 3D Secure
    "https://www.google.com", // reCAPTCHA, Maps embeds
    "https://recaptcha.google.com",
    "https://www.googletagmanager.com", // its <noscript> frame
    "https://widget.trustpilot.com",
    "https://www.youtube.com",
    "https://www.youtube-nocookie.com",
    "https://player.vimeo.com",
  ],
};

// 'unsafe-inline' stays until Next.js inline scripts get nonces (needs
// middleware + dynamic rendering); scripts from other hosts are blocked.
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} ${CSP_SOURCES.script.join(" ")}`,
  // Banners and pages written in the dashboard bring their own stylesheets,
  // fonts, pictures and videos from any host
  "style-src 'self' 'unsafe-inline' https:",
  "font-src 'self' data: https:",
  "img-src 'self' data: blob: https: http://3.12.69.112 http://backend.sparemicro.com",
  "media-src 'self' data: blob: https:",
  "worker-src 'self' blob:",
  `connect-src 'self'${isDev ? " ws:" : ""} ${CSP_SOURCES.connect.join(" ")}`,
  `frame-src 'self' ${CSP_SOURCES.frame.join(" ")}`,
  "frame-ancestors 'self'", // clickjacking: no framing by other sites
  "base-uri 'self'",
  "object-src 'none'",
  "form-action 'self'",
  "report-uri /api/csp-report",
].join("; ");

// Browser features no page uses. payment is left out: Stripe's Apple Pay /
// Google Pay need it.
const PERMISSIONS_POLICY = [
  "camera",
  "microphone",
  "geolocation",
  "display-capture",
  "usb",
  "serial",
  "hid",
  "midi",
]
  .map((feature) => `${feature}=()`)
  .join(", ");

const SECURITY_HEADERS = [
  { key: "Content-Security-Policy", value: CSP },
  { key: "Permissions-Policy", value: PERMISSIONS_POLICY },
  // HTTPS only for 2 years. No includeSubDomains/preload until every
  // subdomain of the production domain is confirmed to serve HTTPS.
  { key: "Strict-Transport-Security", value: "max-age=63072000" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" }, // older browsers; CSP frame-ancestors above
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
];

// ---------------------------------------------------------------- public files

// URL paths of every real file in /public (e.g. "/fonts/x.woff2"). The
// middleware skips the redirect lookup only for these; any other path, even
// one ending in .png, can be an old URL with a redirect.
// Read once at startup: restart `next dev` after adding files to /public.
const listPublicFiles = (dir: string, base = ""): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? listPublicFiles(path.join(dir, entry.name), `${base}/${entry.name}`)
      : // Encoded the way it arrives in the request path ("support 2.png" → "support%202.png")
        [encodeURI(`${base}/${entry.name}`)],
  );
const PUBLIC_FILE_PATHS = listPublicFiles(path.join(process.cwd(), "public"));

const nextConfig: NextConfig = {
  env: {
    PUBLIC_FILE_PATHS: JSON.stringify(PUBLIC_FILE_PATHS),
  },
  reactStrictMode: true,
  poweredByHeader: false, // don't advertise "X-Powered-By: Next.js"
  compress: true,
  skipTrailingSlashRedirect: true,
  images: {
    unoptimized: false,
    // WebP only: AVIF was no smaller for our product photos and slower to make
    formats: ["image/webp"],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    // How long a resized image is kept. An image replaced under the same URL
    // can show the old one for this long.
    minimumCacheTTL: 14400, // 4 hours
    dangerouslyAllowSVG: true,
    contentDispositionType: "inline",

    // Explicit hosts + catch-all
    remotePatterns: [
      {
        protocol: "https",
        hostname: "ecom.brokercell.com",
        pathname: "/product_images/**",
      },
      {
        protocol: "https",
        hostname: "i.ebayimg.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "images.pexels.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "cdn11.bigcommerce.com",
        pathname: "/**",
      },
      // Catch-all for any other HTTPS image
      {
        protocol: "https",
        hostname: "*",
        pathname: "/**",
      },
      {
        protocol: "http",
        hostname: "3.12.69.112",
        pathname: "/**",
      },
      {
        protocol: "http",
        hostname: "backend.sparemicro.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "backend.sparemicro.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "dummyimage.com",
      },
    ],
  },
  eslint: {
    ignoreDuringBuilds: true, // ← yeh add karo
  },
  productionBrowserSourceMaps: false,

  compiler: {
    reactRemoveProperties: true,
  },

  experimental: {
    esmExternals: true,
    serverActions: { allowedOrigins: [] },
  },

  future: {
    webpack5: true,
  },

  async headers() {
    return [
      { source: "/:path*", headers: SECURITY_HEADERS },
      // Auth pages carry reset/magic-link tokens in the URL: never send the
      // URL to other sites as Referer
      {
        source: "/auth/:path*",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
      {
        source: "/:all*(svg|jpg|jpeg|png|gif|ico|webp|avif)",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        source: "/fonts/:all*(woff|woff2|ttf|otf)",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
    ];
  },
  async redirects() {
    // Search moved; its old links keep their query string
    return [
      { source: "/advanced-search", destination: "/search", permanent: true },
    ];
  },
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: "/robots.txt",
          destination: "/api/robots",
        },
        {
          source: "/sitemap.xml",
          destination: "/xmlsitemap",
        },
      ],
      afterFiles: [
        // Real nested routes — keep untouched
        { source: "/blogs/:path+", destination: "/blogs/:path+" },
        { source: "/brand/:path+", destination: "/brand/:path+" },
        { source: "/auth/:path+", destination: "/auth/:path+" },
        { source: "/api/:path+", destination: "/api/:path+" },
        { source: "/cart/:path+", destination: "/cart/:path+" },
        { source: "/checkout/:path+", destination: "/checkout/:path+" },
        { source: "/about-us/:path+", destination: "/about-us/:path+" },
        { source: "/my-account/:path+", destination: "/my-account/:path+" },
        { source: "/wishlist/:path+", destination: "/wishlist/:path+" },
        { source: "/products/:path+", destination: "/:path+" },
        {
          source: "/order-success/:path+",
          destination: "/order-success/:path+",
        },
        {
          source: "/payment-options/:path+",
          destination: "/payment-options/:path+",
        },
        {
          source: "/privacyPolicy/:path+",
          destination: "/privacyPolicy/:path+",
        },
        { source: "/returnPolicy/:path+", destination: "/returnPolicy/:path+" },
        {
          source: "/shipping-policy/:path+",
          destination: "/shipping-policy/:path+",
        },
        { source: "/subscribe/:path+", destination: "/subscribe/:path+" },
        {
          source: "/terms-conditions/:path+",
          destination: "/terms-conditions/:path+",
        },
        { source: "/warranty/:path+", destination: "/warranty/:path+" },

        // Unknown nested URLs → pass original path as query param
        {
          source: "/:slug/:path+",
          destination: "/:slug",
        },
      ],
      fallback: [],
    };
  },
  webpack(config, { dev, isServer }) {
    // Target modern JS in client build
    if (!dev && !isServer) {
      config.target = ["web", "es6"];
    }
    config.resolve.fallback = {
      ...config.resolve.fallback,
      fs: false,
      path: false,
    };
    return config;
  },
};

export default nextConfig;
