// LOCAL TESTING ONLY: stands in for the backend's
// POST web/checkout/stripe-session so Link and Adaptive Pricing can be tried
// before the backend has it. Creates a real Checkout Session in a Stripe TEST
// account. It never runs in a production build and refuses live keys.
//
// .env.local (git-ignored):
//   STRIPE_SECRET_KEY=sk_test_...   (same Stripe account as the API's pk_test_)
//   NEXT_PUBLIC_STRIPE_CHECKOUT_SESSIONS=true
//   NEXT_PUBLIC_STRIPE_DEV_SESSION=true
//   NEXT_PUBLIC_STRIPE_DEV_OPTIONS={"link":true,"adaptivePricing":true}
//   NEXT_PUBLIC_STRIPE_DEV_PUBLISHABLE_KEY=pk_test_...  (only when the secret key
//   is from a different test account than the store: that account's pk_test_)
import { NextRequest, NextResponse } from "next/server";

const STRIPE_SESSIONS_URL = "https://api.stripe.com/v1/checkout/sessions";

const devOptions = (): Record<string, boolean> => {
  try {
    return JSON.parse(process.env.NEXT_PUBLIC_STRIPE_DEV_OPTIONS || "{}");
  } catch {
    return {};
  }
};

const createSession = (secretKey: string, params: URLSearchParams) =>
  fetch(STRIPE_SESSIONS_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: params.toString(),
  });

export async function POST(req: NextRequest) {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ message: "Not found" }, { status: 404 });
  }

  const secretKey = process.env.STRIPE_SECRET_KEY || "";
  if (!secretKey.startsWith("sk_test_")) {
    return NextResponse.json(
      {
        message:
          "Set STRIPE_SECRET_KEY=sk_test_... in .env.local (test keys only).",
      },
      { status: 500 },
    );
  }

  const body = await req.json().catch(() => ({}));
  const amount = Math.round(Number(body?.amount));
  const currency = String(body?.currency || body?.stripeCurrency || "usd")
    .toLowerCase();
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  if (!(amount > 0)) {
    return NextResponse.json(
      { message: "amount (minor units) is required" },
      { status: 400 },
    );
  }

  const options = devOptions();
  const origin = req.nextUrl.origin;

  const params = (uiMode: string) => {
    const p = new URLSearchParams();
    p.set("mode", "payment");
    p.set("ui_mode", uiMode);
    p.set("line_items[0][quantity]", "1");
    p.set("line_items[0][price_data][currency]", currency);
    p.set("line_items[0][price_data][unit_amount]", String(amount));
    p.set(
      "line_items[0][price_data][product_data][name]",
      "Test order (local dev)",
    );
    // Current API versions reject payment_method_types on Checkout Sessions
    p.set("allowed_payment_method_types[0]", "card");
    if (options.link) p.set("allowed_payment_method_types[1]", "link");
    p.set("adaptive_pricing[enabled]", options.adaptivePricing ? "true" : "false");
    // Card, wallets and Link don't redirect; Stripe still wants a return URL
    p.set(
      "return_url",
      `${origin}/checkout/complete?session_id={CHECKOUT_SESSION_ID}`,
    );
    // The page gives Stripe the email (so Link can recognise the shopper),
    // and Stripe won't let it change one set here. Only the
    // test+location_XX@example.com addresses go on the session: they pick
    // the country Adaptive Pricing assumes.
    if (/^test\+location_[a-z]{2}@example\.com$/i.test(email)) {
      p.set("customer_email", email);
    }
    p.set("metadata[source]", "local-dev");
    return p;
  };

  // Newer API versions call this ui_mode "elements", older ones "custom"
  let res = await createSession(secretKey, params("elements"));
  let data = await res.json();
  if (!res.ok && /ui_mode/i.test(data?.error?.message || "")) {
    res = await createSession(secretKey, params("custom"));
    data = await res.json();
  }

  if (!res.ok) {
    return NextResponse.json(
      { message: data?.error?.message || "Stripe refused the session" },
      { status: res.status },
    );
  }

  return NextResponse.json({
    status: true,
    data: { clientSecret: data.client_secret, sessionId: data.id },
  });
}
