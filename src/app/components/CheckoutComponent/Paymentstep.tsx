"use client";
import { Checkbox } from "@/components/ui/checkbox";
import type { CheckoutPaymentOption } from "@/hooks/useStorefrontPaymentMethods";
import type { StripeCheckoutSession } from "@/hooks/useStripeCheckoutSession";
import { PaymentElement, useElements } from "@stripe/react-stripe-js";
import type {
  StripePaymentElement,
  StripePaymentElementChangeEvent,
} from "@stripe/stripe-js";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { FieldErrors, UseFormRegister } from "react-hook-form";
import { FaApplePay } from "react-icons/fa";
import { FcGoogle } from "react-icons/fc";
import PaymentSkeleton from "./PaymentSkeleton";
import PaymentWalletButton, {
  type PaymentWalletProps,
  type PaymentWalletType,
} from "./PaymentWalletButton";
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

const WALLET_LABELS: Record<PaymentWalletType, string> = {
  apple_pay: "Apple Pay",
  google_pay: "Google Pay",
};

const WalletMark = ({ wallet }: { wallet: PaymentWalletType }) => (
  <span
    aria-hidden
    className="flex h-[28px] w-[56px] shrink-0 items-center justify-center rounded-[5px] border border-border-muted bg-white text-black"
  >
    {wallet === "apple_pay" ? (
      <FaApplePay size={38} />
    ) : (
      <span className="flex items-center gap-[3px] text-[14px] font-medium leading-none text-text-muted-cool">
        <FcGoogle size={15} />
        Pay
      </span>
    )}
  </span>
);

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
  // What the Google Pay / Apple Pay rows pay with; null when they can't show
  wallets: (PaymentWalletProps & { stripeKey: string }) | null;
  // The customer's store credit; null for guests and without a balance
  storeCredit: {
    available: string; // formatted, e.g. "$20.00"
    applied: boolean;
    onChange: (applied: boolean) => void;
  } | null;
  // Why the customer's credit can't be used here; null when it can
  storeCreditNotice: string | null;
  // Store credit pays the whole order: no payment method is needed
  coveredByStoreCredit: boolean;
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
  wallets,
  storeCredit,
  storeCreditNotice,
  coveredByStoreCredit,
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
  // Stripe's form is taken off the page while store credit pays everything,
  // and loads again when it comes back
  useEffect(() => {
    if (!coveredByStoreCredit) return;
    paymentElementRef.current = null;
    setStripeFormReady(false);
    setPayingInLocalCurrency(false);
  }, [coveredByStoreCredit]);
  const selected = paymentOptions.find((o) => o.value === watchedPaymentMethod);
  const stripeOption = paymentOptions.find((o) => o.kind === "stripe");
  const offlineOptions = payingInLocalCurrency
    ? []
    : paymentOptions.filter((o) => o.kind === "offline");
  // Google Pay / Apple Pay: the ones the store turned on. They charge the
  // store's currency, not the shopper's local one.
  const storeWallets: PaymentWalletType[] = [];
  if (wallets && !payingInLocalCurrency) {
    if (stripeOption?.stripe?.options.applePay) storeWallets.push("apple_pay");
    if (stripeOption?.stripe?.options.googlePay)
      storeWallets.push("google_pay");
  }
  // Which of them this browser supports, as Stripe reports it
  const [availableWallets, setAvailableWallets] = useState<
    Partial<Record<PaymentWalletType, boolean>>
  >({});
  const handleWalletAvailable = useCallback(
    (wallet: PaymentWalletType, available: boolean) =>
      setAvailableWallets((prev) => ({ ...prev, [wallet]: available })),
    [],
  );
  const shownWallets = storeWallets.filter((w) => availableWallets[w]);
  const selectedWallet = shownWallets.find((w) => w === watchedPaymentMethod);
  // Offline methods don't go through Stripe, so they don't wait for it
  const needsStripe = selected?.kind === "stripe";
  const stripeReady = checkoutSession
    ? !!checkoutSession.session
    : !!stripe && !!elements;
  const disabled =
    isProcessing ||
    !!notReadyMessage ||
    (!coveredByStoreCredit &&
      (paymentMethodsLoading || !selected || (needsStripe && !stripeReady)));

  const handleStripeChange = (event: StripePaymentElementChangeEvent) => {
    // Collapsed only because an offline method was picked, which
    // selectRow already stored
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

  // A row of ours (offline method or wallet): closes Stripe's form
  const selectRow = (value: string) => {
    handlePaymentSelection(value);
    onStripeMethodChange(null);
    paymentElementRef.current?.collapse();
  };

  const renderRow = (value: string, label: string, mark?: React.ReactNode) => {
    const isSelected = watchedPaymentMethod === value;
    return (
      <label
        key={value}
        className={`block rounded-[10px] border px-[22px] py-5 cursor-pointer transition-colors ${
          isSelected
            ? "border-text-secondary bg-surface-light"
            : "border-border-muted bg-white hover:border-text-disabled"
        }`}
      >
        <div className="flex items-center gap-[18px]">
          <input
            type="radio"
            value={value}
            {...register("paymentMethod")}
            checked={isSelected}
            onChange={() => selectRow(value)}
            className="sr-only peer"
          />
          <span
            aria-hidden
            className={`flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full border-2 bg-white peer-focus-visible:ring-2 peer-focus-visible:ring-text-secondary/40 ${
              isSelected ? "border-text-secondary" : "border-border-muted"
            }`}
          >
            {isSelected && (
              <span className="h-3 w-3 rounded-full bg-text-secondary" />
            )}
          </span>
          {mark}
          <span className="text-[15px] font-semibold text-text-secondary">
            {label}
          </span>
        </div>
      </label>
    );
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
        <div className="rounded-[10px] border border-border-muted px-[22px] py-5 text-sm">
          <p className="text-red-500">{checkoutSession.error}</p>
          <button
            type="button"
            onClick={checkoutSession.refresh}
            className="mt-2 font-semibold text-text-secondary underline"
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
        <span className="text-[13px] text-text-secondary">
          {paymentMethodLabel || "Payment method"}
        </span>
        <button
          type="button"
          onClick={onEdit}
          className="text-[13px] text-text-secondary hover:text-confirmation shrink-0"
        >
          Edit
        </button>
      </div>
    );
  }

  if (!isActive) return null;

  return (
    <div className="space-y-3">
      {storeCredit && (
        <div className="flex items-center gap-3 pb-2">
          <Checkbox
            id="useStoreCredit"
            checked={storeCredit.applied}
            disabled={isProcessing}
            onCheckedChange={(checked) =>
              storeCredit.onChange(checked === true)
            }
          />
          <label
            htmlFor="useStoreCredit"
            className="cursor-pointer text-[15px] text-text-secondary"
          >
            Apply {storeCredit.available} store credit to order
          </label>
        </div>
      )}

      {!storeCredit && storeCreditNotice && (
        <p className="text-sm text-text-subtle">{storeCreditNotice}</p>
      )}

      {coveredByStoreCredit ? (
        <p className="text-sm text-text-subtle">
          Your store credit covers this order. No other payment is needed.
        </p>
      ) : (
        <>
          {paymentMethodsLoading && paymentOptions.length === 0 && (
            <PaymentSkeleton />
          )}

          {!paymentMethodsLoading && paymentOptions.length === 0 && (
            <p className="text-sm text-red-500">
              {paymentMethodsError ||
                "No payment methods are available for your currency and country."}
            </p>
          )}

          {/* Card, Link... as the store turned them on */}
          {renderStripe()}

          {/* Google Pay / Apple Pay, where the browser supports them */}
          {shownWallets.map((wallet) =>
            renderRow(
              wallet,
              WALLET_LABELS[wallet],
              <WalletMark wallet={wallet} />,
            ),
          )}

          {/* Offline methods (bank deposit, cash on delivery, ...) */}
          {offlineOptions.map((option) =>
            renderRow(option.value, option.label),
          )}
        </>
      )}

      {errors.paymentMethod && (
        <p className="text-sm text-red-500 mt-2">
          {errors.paymentMethod.message as string}
        </p>
      )}

      {notReadyMessage && (
        <p role="status" className="text-sm text-text-subtle">
          {notReadyMessage}
        </p>
      )}

      {/* A picked wallet's own button takes the place of "Place order" */}
      <div className="relative">
        {wallets &&
          storeWallets.map((wallet) => {
            const { stripeKey, ...walletProps } = wallets;
            return (
              <PaymentWalletButton
                // A new account or currency needs new Elements
                key={`${wallet}|${stripeKey}|${walletProps.currency}`}
                {...walletProps}
                wallet={wallet}
                visible={selectedWallet === wallet}
                onAvailableChange={handleWalletAvailable}
              />
            );
          })}
        {!selectedWallet && (
          <button
            type="submit"
            disabled={disabled}
            className="mt-4 h-[52px] w-full rounded-[10px] bg-brand-primary text-[16px] font-semibold text-white transition-colors hover:opacity-50 disabled:opacity-60 disabled:cursor-not-allowed!"
          >
            {isProcessing ? "Processing..." : "Place order"}
          </button>
        )}
      </div>
    </div>
  );
};

export default PaymentStep;
