"use client";
import React from "react";
import Image from "next/image";
import {
  CardNumberElement,
  CardExpiryElement,
  CardCvcElement,
} from "@stripe/react-stripe-js";
import { UseFormRegister, FieldErrors } from "react-hook-form";
import type { CheckoutPaymentOption } from "@/hooks/useStorefrontPaymentMethods";

interface PaymentStepProps {
  register: UseFormRegister<any>;
  errors: FieldErrors;
  watchedPaymentMethod: string;
  handlePaymentSelection: (method: string) => void;
  cardCompletion: {
    number: boolean;
    expiry: boolean;
    cvc: boolean;
  };
  setCardCompletion: React.Dispatch<
    React.SetStateAction<{
      number: boolean;
      expiry: boolean;
      cvc: boolean;
    }>
  >;
  cardError: string | null;
  setCardError: React.Dispatch<React.SetStateAction<string | null>>;
  walletSupport: {
    applePay: boolean;
    googlePay: boolean;
  };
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

const stripeElementOptions = {
  style: {
    base: {
      fontSize: "16px",
      color: "#333",
      "::placeholder": {
        color: "#aaa",
      },
    },
    invalid: {
      color: "#fa755a",
    },
  },
};

const PaymentStep: React.FC<PaymentStepProps> = ({
  register,
  errors,
  watchedPaymentMethod,
  handlePaymentSelection,
  setCardCompletion,
  cardError,
  setCardError,
  walletSupport,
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
  const selected = paymentOptions.find((o) => o.value === watchedPaymentMethod);
  // Offline methods don't go through Stripe, so they don't wait for it
  const needsStripe = !!selected && selected.kind !== "offline";
  const disabled =
    isProcessing ||
    !!notReadyMessage ||
    paymentMethodsLoading ||
    !selected ||
    (needsStripe && !stripe);

  const optionFor = (value: string) =>
    paymentOptions.find((o) => o.value === value);
  const cardOption = optionFor("credit_card");
  const appleOption = optionFor("apple_pay");
  const googleOption = optionFor("google_pay");
  const offlineOptions = paymentOptions.filter((o) => o.kind === "offline");

  if (isCompleted && !isActive) {
    // Show completed state with payment method and edit button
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
    <div className="space-y-4">
      <p className="text-[15px] text-[#333333]">Payment Methods</p>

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

      {/* Credit Card (Stripe) */}
      {cardOption && (
        <label className="flex flex-col bg-[#ebebeb] rounded p-[22px] cursor-pointer">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-6">
              <input
                type="radio"
                value="credit_card"
                {...register("paymentMethod", {
                  required: "Please select a payment method",
                })}
                checked={watchedPaymentMethod === "credit_card"}
                onChange={() => handlePaymentSelection("credit_card")}
                className="accent-[#FF482E] scale-[2]"
              />
              <span className="text-[15px] font-bold text-[#333333]">
                {cardOption.label}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Image
                src="/checkouticon/card.png"
                alt="Cards"
                width={200}
                height={80}
              />
            </div>
          </div>

          {watchedPaymentMethod === "credit_card" && (
            <div className="space-y-4 mt-4 pl-[30px]">
              <div>
                <label className="text-[13px] font-medium mb-2 block text-[#333333]">
                  Credit Card Number
                </label>
                <div className="border border-[#ebebeb] rounded p-3 bg-white  hover:border-gray-400 focus-within:border-red-600">
                  <CardNumberElement
                    onChange={(event) => {
                      setCardCompletion((prev) => ({
                        ...prev,
                        number: event.complete,
                      }));
                      setCardError(event.error?.message || null);
                    }}
                    options={stripeElementOptions}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[13px] font-medium mb-2 block text-[#333333]">
                    Expiration
                  </label>
                  <div className="border  border-[#ebebeb] rounded p-3 bg-white hover:border-gray-400 focus-within:border-red-600">
                    <CardExpiryElement
                      onChange={(event) => {
                        setCardCompletion((prev) => ({
                          ...prev,
                          expiry: event.complete,
                        }));
                        setCardError(event.error?.message || null);
                      }}
                      options={stripeElementOptions}
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[13px] font-medium mb-2 block text-[#333333]">
                    CVV
                  </label>
                  <div className="border  border-[#ebebeb] rounded p-3 bg-white hover:border-gray-400 focus-within:border-red-600">
                    <CardCvcElement
                      onChange={(event) => {
                        setCardCompletion((prev) => ({
                          ...prev,
                          cvc: event.complete,
                        }));
                        setCardError(event.error?.message || null);
                      }}
                      options={stripeElementOptions}
                    />
                  </div>
                </div>
              </div>

              {cardError && <p className="text-sm text-red-500">{cardError}</p>}
            </div>
          )}
        </label>
      )}

      {/* Apple Pay (only where the device supports it) */}
      {appleOption && walletSupport.applePay && (
        <label className="flex items-center justify-between border-[1px] border-gray-400 rounded-lg p-4 cursor-pointer bg-white hover:border-red-600 transition-colors">
          <div className="flex items-center gap-3">
            <input
              type="radio"
              value="apple_pay"
              {...register("paymentMethod")}
              checked={watchedPaymentMethod === "apple_pay"}
              onChange={() => handlePaymentSelection("apple_pay")}
            />
            <Image
              src="/checkouticon/Apple-icon.svg"
              alt={appleOption.label}
              width={30}
              height={30}
            />
          </div>
          <Image
            src="/checkouticon/card.png"
            alt="Cards"
            width={100}
            height={30}
          />
        </label>
      )}

      {/* Google Pay (only where the device supports it) */}
      {googleOption && walletSupport.googlePay && (
        <label className="flex items-center justify-between border-[1px] border-gray-400 rounded-lg p-4 cursor-pointer bg-white hover:border-red-600 transition-colors">
          <div className="flex items-center gap-3">
            <input
              type="radio"
              value="google_pay"
              {...register("paymentMethod")}
              checked={watchedPaymentMethod === "google_pay"}
              onChange={() => handlePaymentSelection("google_pay")}
            />
            <Image
              src="/checkouticon/googlepay.png"
              alt={googleOption.label}
              width={60}
              height={30}
            />
          </div>
          <Image
            src="/checkouticon/card.png"
            alt="Cards"
            width={100}
            height={30}
          />
        </label>
      )}

      {/* Offline methods (bank deposit, cash on delivery, ...) */}
      {offlineOptions.map((option) => {
        const isSelected = watchedPaymentMethod === option.value;
        return (
          <label
            key={option.value}
            className={`flex flex-col border-[1px] rounded-lg p-4 cursor-pointer bg-white hover:border-red-600 transition-colors ${isSelected ? "border-red-600" : "border-gray-400"}`}
          >
            <div className="flex items-center gap-3">
              <input
                type="radio"
                value={option.value}
                {...register("paymentMethod")}
                checked={isSelected}
                onChange={() => handlePaymentSelection(option.value)}
              />
              <span className="text-[15px] font-bold text-[#333333]">
                {option.label}
              </span>
            </div>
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
        className="h-[54px] w-full bg-[#FD5430] text-[18px] text-white rounded-sm disabled:opacity-60 disabled:cursor-not-allowed!"
      >
        {isProcessing ? "Processing..." : "PLACE YOUR ORDER"}
      </button>
    </div>
  );
};

export default PaymentStep;
