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
  // LOCAL TESTING ONLY (ignored in production builds): create Checkout
  // Sessions through /api/dev/stripe-session instead of the backend, and
  // override the API's Stripe flags, e.g. {"link":true,"adaptivePricing":true}
  stripeDevSession:
    process.env.NODE_ENV !== "production" &&
    process.env.NEXT_PUBLIC_STRIPE_DEV_SESSION === "true",
  stripeDevOptions:
    process.env.NODE_ENV !== "production"
      ? parseJsonObject(process.env.NEXT_PUBLIC_STRIPE_DEV_OPTIONS)
      : null,
  // Load Stripe.js with this key instead of the API's publishableKey, so it
  // matches the account of STRIPE_SECRET_KEY (pk_test_ only)
  stripeDevPublishableKey:
    process.env.NODE_ENV !== "production" &&
    (process.env.NEXT_PUBLIC_STRIPE_DEV_PUBLISHABLE_KEY || "").startsWith(
      "pk_test_",
    )
      ? process.env.NEXT_PUBLIC_STRIPE_DEV_PUBLISHABLE_KEY!
      : null,
  geonamesUsername: process.env.GEONAMES_USERNAME || "",
} as const;

function parseJsonObject(value: string | undefined) {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, boolean>)
      : null;
  } catch {
    return null;
  }
}
