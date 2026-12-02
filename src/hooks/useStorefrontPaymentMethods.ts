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

export type CheckoutPaymentKind = "stripe" | "offline";

// A radio option on the checkout payment step. `value` is what the form's
// `paymentMethod` holds: "stripe" for everything Stripe's Payment Element
// offers (card, Google Pay, Apple Pay, bank...), the method code for offline
// methods.
export interface CheckoutPaymentOption {
  value: string;
  kind: CheckoutPaymentKind;
  label: string;
  methodCode: string;
  // Offline methods: what the customer is told to do (bank details, ...)
  instructions?: string | null;
}

// Turn the API's methods into the options checkout can actually pay with.
// Stripe is one option: the Payment Element lists the methods enabled in the
// Stripe Dashboard. Other online methods (e.g. PayPal) have no storefront
// flow yet, so they're left out.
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
        instructions: m.paymentInstructions,
      });
    } else if (m.methodCode === "stripe") {
      options.push({
        value: "stripe",
        kind: "stripe",
        label: m.displayName || "Stripe",
        methodCode: m.methodCode,
      });
    }
  }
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
