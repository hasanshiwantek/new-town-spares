"use client";
import React, { useEffect, useMemo } from "react";
import {
  CheckoutProvider,
  PaymentElement,
  useCheckout,
} from "@stripe/react-stripe-js/checkout";
import { loadStripe } from "@stripe/stripe-js";
import type {
  Stripe,
  StripeCheckoutContact,
  StripePaymentElement,
  StripePaymentElementChangeEvent,
} from "@stripe/stripe-js";
import { ENV_CONFIG } from "@/config/envConfig";
import type { StripeCheckoutConfig } from "@/hooks/useStorefrontPaymentMethods";
import {
  paymentElementLayout,
  stripeAppearance,
  stripeFonts,
  walletsFor,
} from "./stripeElementStyles";

// What the checkout form hands over when the customer places the order
export interface StripeConfirmDetails {
  email: string;
  phone?: string;
  billingAddress?: StripeCheckoutContact;
}

export type StripeConfirmResult =
  | { ok: true }
  | { ok: false; message: string };

export type StripeConfirm = (
  details: StripeConfirmDetails,
) => Promise<StripeConfirmResult>;

// One Stripe.js instance per Stripe account (loadStripe must not run on
// every render)
const stripeInstances = new Map<string, Promise<Stripe | null>>();
const stripeFor = (config: StripeCheckoutConfig) => {
  const key = config.publishableKey || ENV_CONFIG.stripePublishableKey;
  const account = config.stripeAccountId || "";
  const cacheKey = `${key}|${account}`;
  let instance = stripeInstances.get(cacheKey);
  if (!instance) {
    instance = loadStripe(key, account ? { stripeAccount: account } : undefined);
    stripeInstances.set(cacheKey, instance);
  }
  return instance;
};

interface Props {
  clientSecret: string;
  config: StripeCheckoutConfig;
  // Filled with a function that confirms the payment, for the form's submit
  confirmRef: React.MutableRefObject<StripeConfirm | null>;
  onChange: (event: StripePaymentElementChangeEvent) => void;
  onReady: (element: StripePaymentElement) => void;
}

const Inner = ({
  config,
  confirmRef,
  onChange,
  onReady,
}: Omit<Props, "clientSecret">) => {
  const checkoutState = useCheckout();

  useEffect(() => {
    if (checkoutState.type !== "success") {
      confirmRef.current = null;
      return;
    }
    const { checkout } = checkoutState;
    confirmRef.current = async ({ email, phone, billingAddress }) => {
      const result = await checkout.confirm({
        // Cards, wallets and Link finish here; only redirect-based methods
        // leave the page (to the session's return_url)
        redirect: "if_required",
        // The session may already carry the email (for Link); it can't be
        // changed then
        ...(checkout.email ? {} : { email }),
        ...(phone ? { phoneNumber: phone } : {}),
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
    <PaymentElement
      options={{
        layout: paymentElementLayout,
        wallets: walletsFor(config.options),
      }}
      onChange={onChange}
      onReady={onReady}
    />
  );
};

// Stripe's methods (card, wallets, Link) paid through a Checkout Session the
// backend created for this order
const StripeCheckoutSection = ({ clientSecret, ...rest }: Props) => {
  const stripe = stripeFor(rest.config);
  const options = useMemo(
    () => ({
      clientSecret,
      elementsOptions: { appearance: stripeAppearance, fonts: stripeFonts },
      // Phase 2: the local-currency selector
      adaptivePricing: { allowed: false },
    }),
    [clientSecret],
  );

  return (
    // A new session (new total) needs a new provider
    <CheckoutProvider key={clientSecret} stripe={stripe} options={options}>
      <Inner {...rest} />
    </CheckoutProvider>
  );
};

export default StripeCheckoutSection;
