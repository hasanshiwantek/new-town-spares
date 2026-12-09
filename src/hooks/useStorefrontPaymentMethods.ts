import axiosInstance from "@/lib/axiosInstance";
import { getDetectedCountry } from "@/lib/detectCountry";
import { useEffect, useMemo, useState } from "react";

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
  paymentOptions?: StripePaymentOptions | null;
  // Stripe only: which Stripe account to load Stripe.js for
  publishableKey?: string | null;
  stripeAccountId?: string | null;
  stripeAccountMode?: string | null;
  stripeEnvironment?: string | null;
  // The currency Stripe payments are created in (Adaptive Pricing converts
  // from it)
  stripeCurrency?: string | null;
  // The store's Stripe Payment Method Configuration: when set, the card form
  // must offer exactly its methods (place-order charges with it)
  paymentMethodConfigurationId?: string | null;
}

export interface StripePaymentOptions {
  card?: boolean;
  applePay?: boolean;
  googlePay?: boolean;
  link?: boolean;
  // Proposed: show Stripe's local-currency selector (Phase 2)
  adaptivePricing?: boolean;
}

// What checkout needs to run Stripe for this store
export interface StripeCheckoutConfig {
  publishableKey: string | null;
  stripeAccountId: string | null;
  stripeCurrency: string | null;
  paymentMethodConfigurationId: string | null;
  options: Required<StripePaymentOptions>;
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
  // Stripe: account and which of its options the store turned on
  stripe?: StripeCheckoutConfig;
}

const stripeConfigOf = (m: StorefrontPaymentMethod): StripeCheckoutConfig => {
  // Card only when the API doesn't say
  const po = m.paymentOptions ?? { card: true };
  return {
    // The store's account for this currency: payment methods and sessions
    // must be made on it for place-order to charge them
    publishableKey: m.publishableKey || null,
    stripeAccountId: m.stripeAccountId || null,
    stripeCurrency: m.stripeCurrency || null,
    paymentMethodConfigurationId: m.paymentMethodConfigurationId || null,
    options: {
      card: !!po.card,
      applePay: !!po.applePay,
      googlePay: !!po.googlePay,
      link: !!po.link,
      adaptivePricing: !!po.adaptivePricing,
    },
  };
};

// Turn the API's methods into the options checkout can actually pay with.
// Stripe is one option: the Payment Element lists its methods, limited to the
// options the store turned on. Other online methods (e.g. PayPal) have no storefront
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
      const stripe = stripeConfigOf(m);
      const { card, applePay, googlePay, link } = stripe.options;
      // Nothing to pay with when every Stripe option is off
      if (!card && !applePay && !googlePay && !link) continue;
      options.push({
        value: "stripe",
        kind: "stripe",
        label: m.displayName || "Stripe",
        methodCode: m.methodCode,
        stripe,
      });
    }
  }
  return options.filter(
    (o, i, list) => list.findIndex((x) => x.value === o.value) === i,
  );
};

// Payment methods the store has enabled for `currency` and the shopper's
// country (ISO-2, detected from their IP; left out if detection fails). Pass
// null until the currency is final (nothing is fetched). Refetches when it
// changes; a stale response is dropped.
const useStorefrontPaymentMethods = (currency: string | null | undefined) => {
  const [methods, setMethods] = useState<StorefrontPaymentMethod[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!currency) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    // One shared /api/detect-country request per page load
    getDetectedCountry()
      .then((d) => d?.country_code || null)
      .catch(() => null)
      .then((country) =>
        axiosInstance.get("web/payment-methods", {
          params: country ? { currency, country } : { currency },
          headers: { Accept: "application/json" },
        }),
      )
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
  }, [currency]);

  const options = useMemo(() => toCheckoutOptions(methods), [methods]);

  // Waiting for the currency counts as loading, not as "no methods"
  return { methods, options, loading: loading || !currency, error };
};

export default useStorefrontPaymentMethods;
