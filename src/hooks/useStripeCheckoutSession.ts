import axiosInstance from "@/lib/axiosInstance";
import { useCallback, useEffect, useRef, useState } from "react";

export interface StripeCheckoutSession {
  clientSecret: string;
  sessionId: string;
}

interface Options {
  // Create a session only while this is true (payment step open, total final)
  enabled: boolean;
  // A new session whenever this changes: the session's amount is fixed, so a
  // different total, currency or email needs a new one
  sessionKey: string;
  // The request body for POST web/checkout/stripe-session (read when sending)
  buildRequest: () => Record<string, unknown>;
  // While true (an order is being placed) the current session stays as it
  // is: changes that happen meanwhile (e.g. the saved shipping rate being
  // re-read after place-order) must not make a new one
  hold?: boolean;
}

// Waits this long after the last change before creating a session, so typing
// a coupon or switching shipping doesn't create one per keystroke
const DEBOUNCE_MS = 400;

const readSession = (body: any): StripeCheckoutSession | null => {
  const data = body?.data ?? body;
  const clientSecret = data?.clientSecret ?? data?.client_secret;
  const sessionId = data?.sessionId ?? data?.id;
  return clientSecret && sessionId ? { clientSecret, sessionId } : null;
};

// The Stripe Checkout Session the payment step pays through. The backend
// creates it for the order total and the store's Stripe options; while a new
// one is being made `session` is null, so the old amount can't be paid.
const useStripeCheckoutSession = ({
  enabled,
  sessionKey,
  buildRequest,
  hold = false,
}: Options) => {
  const [session, setSession] = useState<StripeCheckoutSession | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const buildRequestRef = useRef(buildRequest);
  buildRequestRef.current = buildRequest;
  // What the last finished request was for (enabled|key|attempt): once the
  // hold ends, the same inputs keep the session instead of making a new one
  const settledForRef = useRef<string | null>(null);

  useEffect(() => {
    const requestFor = `${enabled}|${sessionKey}|${attempt}`;
    if (hold || requestFor === settledForRef.current) return;

    setSession(null);
    setError(null);
    if (!enabled) {
      settledForRef.current = requestFor;
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(() => {
      // Local testing: the app's own stand-in route instead of the backend
      const url = "web/checkout/stripe-session";
      axiosInstance
        .post(url, buildRequestRef.current())
        .then((res) => {
          if (cancelled) return;
          const created = readSession(res.data);
          if (created) {
            setSession(created);
          } else {
            setError("Could not start the payment. Please try again.");
          }
        })
        .catch((err) => {
          if (cancelled) return;
          // The backend's text can be technical (routes, Stripe errors), so
          // customers get a plain message
          console.error(
            "stripe-session failed",
            err?.response?.data?.message || err,
          );
          setError("Could not load card payment. Please try again.");
        })
        .finally(() => {
          if (cancelled) return;
          settledForRef.current = requestFor;
          setLoading(false);
        });
    }, DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [enabled, sessionKey, attempt, hold]);

  // A fresh session, e.g. after a payment failed or the old one expired
  const refresh = useCallback(() => setAttempt((n) => n + 1), []);

  return { session, loading, error, refresh };
};

export default useStripeCheckoutSession;
