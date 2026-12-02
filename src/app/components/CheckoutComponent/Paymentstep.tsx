"use client";
import React from "react";
import { PaymentElement, useElements } from "@stripe/react-stripe-js";
import type { StripePaymentElementChangeEvent } from "@stripe/stripe-js";
import { UseFormRegister, FieldErrors } from "react-hook-form";
import type { CheckoutPaymentOption } from "@/hooks/useStorefrontPaymentMethods";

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
}

// Each Stripe method is its own bordered row, nothing open until the
// customer picks one; the offline rows below are styled to match
const paymentElementOptions = {
  layout: {
    type: "accordion" as const,
    defaultCollapsed: true,
    radios: "always" as const,
    spacedAccordionItems: true,
  },
};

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
}) => {
  const elements = useElements();
  const selected = paymentOptions.find((o) => o.value === watchedPaymentMethod);
  const stripeOption = paymentOptions.find((o) => o.kind === "stripe");
  const offlineOptions = paymentOptions.filter((o) => o.kind === "offline");
  // Offline methods don't go through Stripe, so they don't wait for it
  const needsStripe = selected?.kind === "stripe";
  const disabled =
    isProcessing ||
    !!notReadyMessage ||
    paymentMethodsLoading ||
    !selected ||
    (needsStripe && (!stripe || !elements));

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
  const handleStripeReady = () => {
    if (watchedPaymentMethod === "stripe") {
      handlePaymentSelection("");
      onStripeMethodChange(null);
    }
  };

  const selectOffline = (value: string) => {
    handlePaymentSelection(value);
    onStripeMethodChange(null);
    elements?.getElement("payment")?.collapse();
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
        <p role="status" className="text-sm text-[#757575]">
          Loading payment methods...
        </p>
      )}

      {!paymentMethodsLoading && paymentOptions.length === 0 && (
        <p className="text-sm text-red-500">
          {paymentMethodsError ||
            "No payment methods are available for your currency and country."}
        </p>
      )}

      {/* Card, Google Pay, Apple Pay, bank... as enabled in Stripe */}
      {stripeOption && (
        <PaymentElement
          options={paymentElementOptions}
          onChange={handleStripeChange}
          onReady={handleStripeReady}
        />
      )}

      {/* Offline methods (bank deposit, cash on delivery, ...) */}
      {offlineOptions.map((option) => {
        const isSelected = watchedPaymentMethod === option.value;
        return (
          <label
            key={option.value}
            className={`block rounded-lg border px-5 py-4 cursor-pointer transition-colors ${
              isSelected
                ? "border-[#333333] bg-[#f5f5f5]"
                : "border-[#d9d9d9] bg-white hover:border-[#999999]"
            }`}
          >
            <div className="flex items-center gap-4">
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
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 peer-focus-visible:ring-2 peer-focus-visible:ring-[#333333]/40 ${
                  isSelected ? "border-[#333333]" : "border-[#d9d9d9]"
                }`}
              >
                {isSelected && (
                  <span className="h-2.5 w-2.5 rounded-full bg-[#333333]" />
                )}
              </span>
              <span className="text-[15px] font-semibold text-[#333333]">
                {option.label}
              </span>
            </div>
            {isSelected && option.instructions && (
              <p className="mt-3 pl-9 whitespace-pre-line text-[13px] text-[#545454]">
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
        className="mt-2 h-[54px] w-full bg-[#FD5430] text-[18px] text-white rounded-sm disabled:opacity-60 disabled:cursor-not-allowed!"
      >
        {isProcessing ? "Processing..." : "PLACE YOUR ORDER"}
      </button>
    </div>
  );
};

export default PaymentStep;
