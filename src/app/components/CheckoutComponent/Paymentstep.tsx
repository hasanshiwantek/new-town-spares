"use client";
import type { CheckoutPaymentOption } from "@/hooks/useStorefrontPaymentMethods";
import type { StripeCheckoutSession } from "@/hooks/useStripeCheckoutSession";
import { PaymentElement, useElements } from "@stripe/react-stripe-js";
import type {
  StripePaymentElement,
  StripePaymentElementChangeEvent,
} from "@stripe/stripe-js";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { FieldErrors, UseFormRegister } from "react-hook-form";
import PaymentSkeleton from "./PaymentSkeleton";
import StripeCheckoutSection, { StripeConfirm } from "./StripeCheckoutSection";
import {
  paymentElementFields,
  paymentElementLayout,
  walletsFor,
} from "./stripeElementStyles";

// Stripe through a Checkout Session (NEXT_PUBLIC_STRIPE_CHECKOUT_SESSIONS)
export interface CheckoutSessionState {
  session: StripeCheckoutSession | null;
  loading: boolean;
  error: string | null;
  refresh: () => void;
  confirmRef: React.MutableRefObject<StripeConfirm | null>;
  // Given to Stripe from the page so Link can recognise a returning shopper
  email: string;
}

interface PaymentStepProps {
  register: UseFormRegister<any>;
  errors: FieldErrors;
  watchedPaymentMethod: string;
  handlePaymentSelection: (method: string) => void;
  // The Stripe method open in the Payment Element ("card", "google_pay", ...),
  // null when none is
  onStripeMethodChange: (type: string | null) => void;
  isProcessing: boolean;
  stripe: any;
  // Why payment is blocked (e.g. exchange rates still loading); null when ready
  notReadyMessage?: string | null;
  isActive: boolean;
  isCompleted: boolean;
  onEdit?: () => void;
  paymentMethodLabel?: string;
  // Methods the store offers for this currency/country (GET web/payment-methods)
  paymentOptions: CheckoutPaymentOption[];
  paymentMethodsLoading: boolean;
  paymentMethodsError: string | null;
  // Set when paying through a Checkout Session; null for the Payment Element
  // + PaymentMethod flow
  checkoutSession: CheckoutSessionState | null;
}

const PaymentStep: React.FC<PaymentStepProps> = ({
  register,
  errors,
  watchedPaymentMethod,
  handlePaymentSelection,
  onStripeMethodChange,
  isProcessing,
  stripe,
  notReadyMessage,
  isActive,
  isCompleted,
  onEdit,
  paymentMethodLabel,
  paymentOptions,
  paymentMethodsLoading,
  paymentMethodsError,
  checkoutSession,
}) => {
  const elements = useElements();
  // The mounted Payment Element, to collapse it when an offline method is
  // picked (same for both flows)
  const paymentElementRef = useRef<StripePaymentElement | null>(null);
  // Adaptive Pricing: the shopper is paying in their local currency, which
  // only Stripe can charge
  const [payingInLocalCurrency, setPayingInLocalCurrency] = useState(false);
  // Stripe's card form has rendered (or failed to); a skeleton shows until then
  const [stripeFormReady, setStripeFormReady] = useState(false);
  // A new Checkout Session mounts a new form
  const sessionSecret = checkoutSession?.session?.clientSecret;
  useEffect(() => {
    setStripeFormReady(false);
  }, [sessionSecret]);
  const selected = paymentOptions.find((o) => o.value === watchedPaymentMethod);
  const stripeOption = paymentOptions.find((o) => o.kind === "stripe");
  const offlineOptions = payingInLocalCurrency
    ? []
    : paymentOptions.filter((o) => o.kind === "offline");
  // Offline methods don't go through Stripe, so they don't wait for it
  const needsStripe = selected?.kind === "stripe";
  const stripeReady = checkoutSession
    ? !!checkoutSession.session
    : !!stripe && !!elements;
  const disabled =
    isProcessing ||
    !!notReadyMessage ||
    paymentMethodsLoading ||
    !selected ||
    (needsStripe && !stripeReady);

  const handleStripeChange = (event: StripePaymentElementChangeEvent) => {
    // Collapsed only because an offline method was picked, which
    // selectOffline already stored
    if (event.collapsed || !event.value?.type) {
      onStripeMethodChange(null);
      return;
    }
    handlePaymentSelection("stripe");
    onStripeMethodChange(event.value.type);
  };

  // The Payment Element mounts collapsed, so a "stripe" left over from an
  // earlier visit to this step no longer matches what's on screen
  const handleStripeReady = (element: StripePaymentElement) => {
    paymentElementRef.current = element;
    setStripeFormReady(true);
    if (watchedPaymentMethod === "stripe") {
      handlePaymentSelection("");
      onStripeMethodChange(null);
    }
  };

  const handleLocalCurrencyChange = useCallback(
    (isLocal: boolean) => {
      setPayingInLocalCurrency(isLocal);
      // An offline method can't be paid in the local currency
      if (
        isLocal &&
        paymentOptions.some(
          (o) => o.kind === "offline" && o.value === watchedPaymentMethod,
        )
      ) {
        handlePaymentSelection("");
      }
    },
    [paymentOptions, watchedPaymentMethod, handlePaymentSelection],
  );

  const selectOffline = (value: string) => {
    handlePaymentSelection(value);
    onStripeMethodChange(null);
    paymentElementRef.current?.collapse();
  };

  // Stripe's form stays mounted (it has to, to load) but invisible under the
  // skeleton until it's ready
  const withSkeleton = (form: React.ReactNode) => (
    <div className="relative">
      {!stripeFormReady && <PaymentSkeleton label="Loading card payment" />}
      <div
        aria-hidden={!stripeFormReady}
        className={
          stripeFormReady
            ? undefined
            : "pointer-events-none absolute inset-x-0 top-0 opacity-0"
        }
      >
        {form}
      </div>
    </div>
  );
  // Show Stripe's own error instead of a skeleton that never ends
  const handleStripeLoadError = () => setStripeFormReady(true);

  const renderStripe = () => {
    if (!stripeOption) return null;

    // Payment Element + PaymentMethod for place-order
    if (!checkoutSession) {
      return withSkeleton(
        <PaymentElement
          options={{
            layout: paymentElementLayout,
            wallets: walletsFor(stripeOption.stripe?.options),
            fields: paymentElementFields,
          }}
          onChange={handleStripeChange}
          onReady={handleStripeReady}
          onLoadError={handleStripeLoadError}
        />,
      );
    }

    // Checkout Session: one per order total, made by the backend
    if (checkoutSession.session && stripeOption.stripe) {
      return withSkeleton(
        <StripeCheckoutSection
          clientSecret={checkoutSession.session.clientSecret}
          config={stripeOption.stripe}
          confirmRef={checkoutSession.confirmRef}
          email={checkoutSession.email}
          onChange={handleStripeChange}
          onReady={handleStripeReady}
          onLoadError={handleStripeLoadError}
          onLocalCurrencyChange={handleLocalCurrencyChange}
        />,
      );
    }
    if (checkoutSession.error) {
      return (
        <div className="rounded-[10px] border border-[#d9d9d9] px-[22px] py-5 text-sm">
          <p className="text-red-500">{checkoutSession.error}</p>
          <button
            type="button"
            onClick={checkoutSession.refresh}
            className="mt-2 font-semibold text-[#333333] underline"
          >
            Try again
          </button>
        </div>
      );
    }
    // The session is being created
    return <PaymentSkeleton label="Loading card payment" />;
  };

  if (isCompleted && !isActive) {
    return (
      <div className="flex items-center justify-between gap-4">
        <span className="text-[13px] text-[#333333]">
          {paymentMethodLabel || "Payment method"}
        </span>
        <button
          type="button"
          onClick={onEdit}
          className="text-[13px] text-[#333333] hover:text-[#FF482E] shrink-0"
        >
          Edit
        </button>
      </div>
    );
  }

  if (!isActive) return null;

  return (
    <div className="space-y-3">
      {paymentMethodsLoading && paymentOptions.length === 0 && (
        <PaymentSkeleton />
      )}

      {!paymentMethodsLoading && paymentOptions.length === 0 && (
        <p className="text-sm text-red-500">
          {paymentMethodsError ||
            "No payment methods are available for your currency and country."}
        </p>
      )}

      {/* Card, Google Pay, Apple Pay, Link... as the store turned them on */}
      {renderStripe()}

      {/* Offline methods (bank deposit, cash on delivery, ...) */}
      {offlineOptions.map((option) => {
        const isSelected = watchedPaymentMethod === option.value;
        return (
          <label
            key={option.value}
            className={`block rounded-[10px] border px-[22px] py-5 cursor-pointer transition-colors ${
              isSelected
                ? "border-[#333333] bg-[#f4f4f4]"
                : "border-[#d9d9d9] bg-white hover:border-[#999999]"
            }`}
          >
            <div className="flex items-center gap-[18px]">
              <input
                type="radio"
                value={option.value}
                {...register("paymentMethod")}
                checked={isSelected}
                onChange={() => selectOffline(option.value)}
                className="sr-only peer"
              />
              <span
                aria-hidden
                className={`flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full border-2 bg-white peer-focus-visible:ring-2 peer-focus-visible:ring-[#333333]/40 ${
                  isSelected ? "border-[#333333]" : "border-[#d9d9d9]"
                }`}
              >
                {isSelected && (
                  <span className="h-3 w-3 rounded-full bg-[#333333]" />
                )}
              </span>
              <span className="text-[15px] font-semibold text-[#333333]">
                {option.label}
              </span>
            </div>
            {isSelected && option.instructions && (
              <p className="mt-3 pl-11 whitespace-pre-line text-[13px] text-[#545454]">
                {option.instructions}
              </p>
            )}
          </label>
        );
      })}

      {errors.paymentMethod && (
        <p className="text-sm text-red-500 mt-2">
          {errors.paymentMethod.message as string}
        </p>
      )}

      {notReadyMessage && (
        <p role="status" className="text-sm text-[#757575]">
          {notReadyMessage}
        </p>
      )}

      <button
        type="submit"
        disabled={disabled}
        className="mt-4 h-[52px] w-full rounded-[10px] bg-[#333333] text-[16px] font-semibold text-white transition-colors hover:bg-[#1f1f1f] disabled:opacity-60 disabled:cursor-not-allowed!"
      >
        {isProcessing ? "Processing..." : "Place order"}
      </button>
    </div>
  );
};

export default PaymentStep;
