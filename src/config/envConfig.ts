export const ENV_CONFIG = {
  baseURL: process.env.NEXT_PUBLIC_API_URL || "",
  siteURL: process.env.NEXT_PUBLIC_SITE_URL || "",
  storeId: process.env.NEXT_PUBLIC_STORE_ID || "",
  storeHash: process.env.NEXT_PUBLIC_STORE_HASH || "",
  sitekey: process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY || "",
  secretkey: process.env.RECAPTCHA_SECRET_KEY || "",
  stripePublishableKey: process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || "",
  // Pay through Stripe Checkout Sessions (needs POST web/checkout/stripe-session
  // on the backend) instead of creating a PaymentMethod for place-order
  stripeCheckoutSessions:
    process.env.NEXT_PUBLIC_STRIPE_CHECKOUT_SESSIONS === "true",
  geonamesUsername: process.env.GEONAMES_USERNAME || "",
  // "true" on test/staging sites: robots.txt blocks every crawler
  disallowIndexing: process.env.DISALLOW_INDEXING === "true",
} as const;
