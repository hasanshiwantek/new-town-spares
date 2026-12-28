import axiosInstance from "@/lib/axiosInstance";
import { HttpStatusEnum } from "@/const/httpStatus";

// Finishing a paid Stripe Checkout Session (NEXT_PUBLIC_STRIPE_CHECKOUT_SESSIONS):
// place-order with `checkoutSessionId` makes the order from what the backend
// stored with the session; Stripe's webhook does the same if the page never
// gets there. Used by checkout and by /checkout/complete (where Stripe returns
// after redirect-based methods).

// The session being paid, kept for the whole tab so a refresh or Stripe's
// redirect can still finish the order
const SESSION_KEY = "stripeCheckoutSession";

type RememberedSession = { sessionId: string; email: string };

export const rememberCheckoutSession = (sessionId: string, email: string) => {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ sessionId, email }));
  } catch {
    // Storage unavailable (private mode): the order can still finish here
  }
};

export const rememberedCheckoutSession = (): RememberedSession | null => {
  try {
    const saved = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
    return saved?.sessionId ? saved : null;
  } catch {
    return null;
  }
};

export const forgetCheckoutSession = () => {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {}
};

// How often and how long to ask whether the webhook has made the order
const POLL_EVERY_MS = 3000;
const POLL_FOR_MS = 2 * 60 * 1000;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Paid, but Stripe hasn't confirmed it to the backend yet: the order is made
// by the webhook. The shopper must not pay again.
const stillConfirming = (err: any) => {
  const status = err?.response?.status;
  return (
    status === HttpStatusEnum.SERVICE_UNAVAILABLE ||
    (status === HttpStatusEnum.CONFLICT &&
      err?.response?.data?.reason === "awaiting_payment")
  );
};

// place-order's response as `[{ orderNumber, ... }]`. A multi-address
// checkout is one order (one number, its addresses are consignments), so
// only the first entry is ever used. Reads `data[]`, `orderNumbers[]` or a
// lone `orderNumber`.
export const ordersOf = (body: any): any[] => {
  const numbers: string[] = Array.isArray(body?.orderNumbers)
    ? body.orderNumbers.filter((n: any) => n != null && n !== "").map(String)
    : [];
  const data = body?.data;
  const list = Array.isArray(data)
    ? data
    : data && typeof data === "object"
      ? [data]
      : [];
  if (list.length) {
    const first = list[0];
    return [
      {
        ...first,
        orderNumber:
          first?.orderNumber ?? first?.order_number ?? numbers[0] ?? undefined,
      },
    ];
  }
  const orderNumber = numbers[0] ?? body?.orderNumber ?? body?.order_number;
  return [{ orderNumber }];
};

// Makes (or finds) the order of a paid session. Resolves with place-order's
// `data[]` (each with `orderNumber`); rejects with the backend's error or, if
// the order still isn't there after polling, a "don't pay again" message.
export async function completeCheckoutSession(
  sessionId: string,
  email: string,
): Promise<any[]> {
  try {
    const res = await axiosInstance.post("web/orders/place-order", {
      checkoutSessionId: sessionId,
      // Guests: must match the checkout email
      email,
      paymentMethodId: "",
    });
    forgetCheckoutSession();
    return ordersOf(res.data);
  } catch (err) {
    if (!stillConfirming(err)) throw err;
  }

  // Wait for the webhook to make the order (status only, it creates nothing)
  const until = Date.now() + POLL_FOR_MS;
  while (Date.now() < until) {
    await wait(POLL_EVERY_MS);
    let status: any;
    try {
      const res = await axiosInstance.get(
        `web/checkout/stripe-session/${encodeURIComponent(sessionId)}`,
        // Guests are also recognised by X-Session-ID; the email covers a
        // shopper whose visitor session changed
        { params: email ? { email } : undefined },
      );
      status = res.data?.data;
    } catch (err: any) {
      // 503: Stripe couldn't be read this time; keep waiting
      if (err?.response?.status === HttpStatusEnum.SERVICE_UNAVAILABLE)
        continue;
      throw err;
    }
    if (status?.orderCreated && status.orderNumber) {
      forgetCheckoutSession();
      return [{ orderNumber: status.orderNumber }];
    }
    if (
      status?.checkoutStatus === "failed" ||
      status?.checkoutStatus === "expired"
    ) {
      forgetCheckoutSession();
      throw new Error(
        status.paymentReleaseStatus === "refunded" ||
          status.paymentReleaseStatus === "canceled"
          ? "This order couldn't be completed, so your payment has been released."
          : "This order couldn't be completed. Please contact us before paying again.",
      );
    }
  }

  throw new Error(
    "Your payment is still being confirmed. Please don't pay again: your order will be created as soon as it's confirmed.",
  );
}
