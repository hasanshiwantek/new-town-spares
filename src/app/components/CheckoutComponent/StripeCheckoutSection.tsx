"use client";
import { ENV_CONFIG } from "@/config/envConfig";
import type { StripeCheckoutConfig } from "@/hooks/useStorefrontPaymentMethods";
import {
  CheckoutProvider,
  CurrencySelectorElement,
  PaymentElement,
  useCheckout,
} from "@stripe/react-stripe-js/checkout";
import type {
  Stripe,
  StripeCheckoutContact,
  StripePaymentElement,
  StripePaymentElementChangeEvent,
} from "@stripe/stripe-js";
import { loadStripe } from "@stripe/stripe-js";
import React, { useEffect, useMemo } from "react";
import {
  paymentElementFields,
  paymentElementLayout,
  stripeAppearance,
  stripeFonts,
  walletsFor,
} from "./stripeElementStyles";

// What the checkout form hands over when the customer places the order
export interface StripeConfirmDetails {
  email: string;
  // No phone: Stripe only takes one when the session has
  // phone_number_collection enabled (the order still carries it)
  billingAddress?: StripeCheckoutContact;
}

export type StripeConfirmResult = { ok: true } | { ok: false; message: string };

export type StripeConfirm = (
  details: StripeConfirmDetails,
) => Promise<StripeConfirmResult>;

// One Stripe.js instance per Stripe account (loadStripe must not run on
// every render)
const stripeInstances = new Map<string, Promise<Stripe | null>>();
export const stripeInstanceFor = (
  publishableKey: string | null,
  stripeAccountId: string | null,
) => {
  const key = publishableKey || ENV_CONFIG.stripePublishableKey;
  const account = stripeAccountId || "";
  const cacheKey = `${key}|${account}`;
  let instance = stripeInstances.get(cacheKey);
  if (!instance) {
    instance = loadStripe(
      key,
      account ? { stripeAccount: account } : undefined,
    );
    stripeInstances.set(cacheKey, instance);
  }
  return instance;
};
// The backend creates the session on the store's account for this currency,
// so Stripe.js must load on that account (another key or account gives
// "No such checkout.session")
const stripeFor = (config: StripeCheckoutConfig) =>
  stripeInstanceFor(config.publishableKey, config.stripeAccountId);

interface Props {
  clientSecret: string;
  config: StripeCheckoutConfig;
  // Filled with a function that confirms the payment, for the form's submit
  confirmRef: React.MutableRefObject<StripeConfirm | null>;
  // The shopper's email, handed to Stripe from the page: that is what lets
  // Link recognise a returning shopper and ask for their code
  email: string;
  onChange: (event: StripePaymentElementChangeEvent) => void;
  onReady: (element: StripePaymentElement) => void;
  // The form couldn't load (bad session, Stripe error): shown instead
  onLoadError?: () => void;
  // Adaptive Pricing: true while the shopper pays in their local currency
  // (only Stripe can convert, so offline methods are hidden meanwhile)
  onLocalCurrencyChange?: (isLocal: boolean) => void;
}

const Inner = ({
  config,
  confirmRef,
  email,
  onChange,
  onReady,
  onLoadError,
  onLocalCurrencyChange,
}: Omit<Props, "clientSecret">) => {
  const checkoutState = useCheckout();

  const sessionFailed = checkoutState.type === "error";
  useEffect(() => {
    if (sessionFailed) onLoadError?.();
  }, [sessionFailed, onLoadError]);

  // Give Stripe the email as soon as the session loads (unless the session
  // already has one), so Link can look the shopper up
  const checkoutLoaded = checkoutState.type === "success";
  const sessionEmail =
    checkoutState.type === "success" ? checkoutState.checkout.email : null;
  useEffect(() => {
    if (checkoutState.type !== "success" || !email || sessionEmail) return;
    checkoutState.checkout.updateEmail(email).then((result) => {
      if (result.type === "error") {
        console.error("Stripe updateEmail failed:", result.error.message);
      }
    });
    // Once per loaded session and email
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkoutLoaded, email, sessionEmail]);

  // The currency option with a conversion is the shopper's local one
  const isLocalCurrency =
    checkoutState.type === "success" &&
    !!checkoutState.checkout.currencyOptions?.some(
      (o) =>
        !!o.currencyConversion &&
        o.currency === checkoutState.checkout.currency,
    );
  useEffect(() => {
    onLocalCurrencyChange?.(isLocalCurrency);
  }, [isLocalCurrency, onLocalCurrencyChange]);
  useEffect(
    () => () => onLocalCurrencyChange?.(false),
    [onLocalCurrencyChange],
  );

  useEffect(() => {
    if (checkoutState.type !== "success") {
      confirmRef.current = null;
      return;
    }
    const { checkout } = checkoutState;
    confirmRef.current = async ({ email, billingAddress }) => {
      const result = await checkout.confirm({
        // Cards, wallets and Link finish here; only redirect-based methods
        // leave the page (to the session's return_url)
        redirect: "if_required",
        // The session may already carry the email (for Link); it can't be
        // changed then
        ...(checkout.email ? {} : { email }),
        ...(billingAddress ? { billingAddress } : {}),
      });
      if (result.type === "success") return { ok: true };
      return {
        ok: false,
        message: result.error?.message || "Payment failed. Please try again.",
      };
    };
    return () => {
      confirmRef.current = null;
    };
  }, [checkoutState, confirmRef]);

  if (checkoutState.type === "error") {
    return (
      <p className="text-sm text-red-500">{checkoutState.error.message}</p>
    );
  }

  return (
    <div className="space-y-3">
      {/* Stripe requires it with Adaptive Pricing; renders nothing when the
          shopper has no other currency to pick */}
      {config.options.adaptivePricing && <CurrencySelectorElement />}
      <PaymentElement
        options={{
          layout: paymentElementLayout,
          wallets: walletsFor(config.options),
          fields: paymentElementFields,
        }}
        onChange={onChange}
        onReady={onReady}
        onLoadError={onLoadError}
      />
    </div>
  );
};

// Stripe's methods (card, wallets, Link) paid through a Checkout Session the
// backend created for this order
const StripeCheckoutSection = ({ clientSecret, ...rest }: Props) => {
  const stripe = stripeFor(rest.config);
  const adaptivePricing = rest.config.options.adaptivePricing;
  const options = useMemo(
    () => ({
      clientSecret,
      elementsOptions: { appearance: stripeAppearance, fonts: stripeFonts },
      // Local-currency pricing, when the store turned it on (the session
      // must have adaptive_pricing enabled too)
      adaptivePricing: { allowed: adaptivePricing },
    }),
    [clientSecret, adaptivePricing],
  );

  return (
    // A new session (new total) needs a new provider
    <CheckoutProvider key={clientSecret} stripe={stripe} options={options}>
      <Inner {...rest} />
    </CheckoutProvider>
  );
};

export default StripeCheckoutSection;
