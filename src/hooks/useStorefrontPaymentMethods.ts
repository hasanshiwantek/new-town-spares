import { useEffect, useMemo, useState } from "react";
import axiosInstance from "@/lib/axiosInstance";

// One method as GET web/payment-methods returns it
export interface StorefrontPaymentMethod {
  methodCode: string;
  category: "online" | "wallet" | "offline" | string;
  displayName: string;
  description?: string;
  icon?: string;
  isEnabled: boolean;
  isConfigured: boolean;
  isAvailable: boolean;
  availableCountries?: { allCountries: boolean; countries: string[] } | null;
  supportedCurrencies?: string[];
  paymentInstructions?: string | null;
  // Stripe only: the options enabled under it
  paymentOptions?: {
    card?: boolean;
    applePay?: boolean;
    googlePay?: boolean;
    link?: boolean;
  } | null;
}

export type CheckoutPaymentKind =
  "card" | "apple_pay" | "google_pay" | "offline";

// A radio option on the checkout payment step. `value` is what the form's
// `paymentMethod` holds: "credit_card" / "apple_pay" / "google_pay" for the
// Stripe flows, the method code for offline methods.
export interface CheckoutPaymentOption {
  value: string;
  kind: CheckoutPaymentKind;
  label: string;
  methodCode: string;
}

const walletKind = (code: string): CheckoutPaymentKind | null => {
  const c = code.toLowerCase();
  if (c.includes("apple")) return "apple_pay";
  if (c.includes("google")) return "google_pay";
  return null;
};

// Turn the API's methods into the options checkout can actually pay with.
// Online methods other than Stripe (e.g. PayPal) have no storefront flow yet,
// so they're left out.
export const toCheckoutOptions = (
  methods: StorefrontPaymentMethod[],
): CheckoutPaymentOption[] => {
  const options: CheckoutPaymentOption[] = [];
  for (const m of methods) {
    if (!m.isEnabled || !m.isConfigured || m.isAvailable === false) continue;
    if (m.category === "offline") {
      options.push({
        value: m.methodCode,
        kind: "offline",
        label: m.displayName,
        methodCode: m.methodCode,
      });
    } else if (m.category === "wallet") {
      const kind = walletKind(m.methodCode);
      if (kind) {
        options.push({
          value: kind,
          kind,
          label: m.displayName,
          methodCode: m.methodCode,
        });
      }
    } else if (m.methodCode === "stripe") {
      // Which Stripe options the store turned on; card only when not sent
      const po = m.paymentOptions ?? { card: true };
      if (po.card) {
        options.push({
          value: "credit_card",
          kind: "card",
          label: "Credit Card",
          methodCode: m.methodCode,
        });
      }
      if (po.applePay) {
        options.push({
          value: "apple_pay",
          kind: "apple_pay",
          label: "Apple Pay",
          methodCode: m.methodCode,
        });
      }
      if (po.googlePay) {
        options.push({
          value: "google_pay",
          kind: "google_pay",
          label: "Google Pay",
          methodCode: m.methodCode,
        });
      }
      // `link` (Stripe Link) has no checkout flow yet
    }
  }
  // Same value twice (e.g. two wallet rows for Apple Pay): keep the first
  return options.filter(
    (o, i, list) => list.findIndex((x) => x.value === o.value) === i,
  );
};

// Payment methods the store has enabled for `currency` (and `country`, when
// known). Refetches when either changes; a stale response is dropped.
const useStorefrontPaymentMethods = (
  currency: string | null | undefined,
  country: string | null | undefined,
) => {
  const [methods, setMethods] = useState<StorefrontPaymentMethod[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!currency) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    axiosInstance
      .get("web/payment-methods", {
        params: { currency, ...(country ? { country } : {}) },
        headers: { Accept: "application/json" },
      })
      .then((res) => {
        if (cancelled) return;
        const list = res.data?.data?.paymentMethods;
        setMethods(Array.isArray(list) ? list : []);
      })
      .catch((err) => {
        if (cancelled) return;
        setMethods([]);
        setError(
          err?.response?.data?.message ||
            "Could not load payment methods. Please refresh and try again.",
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [currency, country]);

  const options = useMemo(() => toCheckoutOptions(methods), [methods]);

  return { methods, options, loading, error };
};

export default useStorefrontPaymentMethods;
