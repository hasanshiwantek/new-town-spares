"use client";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Elements,
  ExpressCheckoutElement,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js";
import type {
  BillingDetails,
  ShippingAddress,
  ShippingRate,
  Stripe,
  StripeElementsOptions,
  StripeExpressCheckoutElementConfirmEvent,
  StripeExpressCheckoutElementShippingAddressChangeEvent,
  StripeExpressCheckoutElementShippingRateChangeEvent,
} from "@stripe/stripe-js";
import { stripeAppearance, stripeFonts } from "./stripeElementStyles";

// "Check out faster with:" at the top of checkout, like BigCommerce's express
// buttons (Google Pay, Apple Pay, "Pay securely with Link"): guests only,
// before the payment step. The wallet collects email, phone, addresses and the
// shipping rate in its own window, and the order is placed from there.

// The wallets the store turned on (paymentOptions from web/payment-methods)
export interface ExpressWallets {
  link: boolean;
  googlePay: boolean;
  applePay: boolean;
}

// What the wallet hands back once the shopper pays
export interface LinkExpressResult {
  paymentMethodId: string;
  // Which button paid: "link", "google_pay" or "apple_pay"
  walletType: string;
  billingDetails?: BillingDetails;
  shippingAddress?: ShippingAddress;
  shippingRate?: ShippingRate;
}

export interface LinkExpressAddress {
  country: string;
  state: string;
  city: string;
  postalCode: string;
}

interface Props {
  stripe: Promise<Stripe | null>;
  currency: string;
  wallets: ExpressWallets;
  // The order total without shipping, in minor units of `currency`
  amountWithoutShipping: number;
  // Shipping rates for an address (amounts in minor units of `currency`);
  // empty when nothing ships there
  getShippingRates: (address: LinkExpressAddress) => Promise<ShippingRate[]>;
  // Places the order. Throwing shows the error in Link's window.
  onPaid: (result: LinkExpressResult) => Promise<void>;
  onCancel?: () => void;
}

// Stripe wants a rate before the address is known
const PENDING_RATE: ShippingRate = {
  id: "_",
  amount: 0,
  displayName: "Pending rates",
};

const ExpressButtons = ({
  wallets,
  amountWithoutShipping,
  getShippingRates,
  onPaid,
  onCancel,
}: Omit<Props, "stripe" | "currency">) => {
  const stripe = useStripe();
  const elements = useElements();
  // Hidden until Stripe says one of the wallets can show here (browser,
  // device and account allowing)
  const [available, setAvailable] = useState(false);
  // Link's window is open: its total includes the shipping picked there
  const openRef = useRef(false);
  const ratesRef = useRef<ShippingRate[]>([]);

  const setTotal = (shippingMinor: number) =>
    elements?.update({ amount: amountWithoutShipping + shippingMinor });

  // Follow the cart total while Link's window is closed
  useEffect(() => {
    if (!openRef.current) setTotal(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elements, amountWithoutShipping]);

  const handleShippingAddressChange = async (
    event: StripeExpressCheckoutElementShippingAddressChangeEvent,
  ) => {
    openRef.current = true;
    try {
      const rates = await getShippingRates({
        country: event.address.country,
        state: event.address.state || "",
        city: event.address.city || "",
        postalCode: event.address.postal_code || "",
      });
      ratesRef.current = rates;
      if (!rates.length) {
        event.reject();
        return;
      }
      setTotal(rates[0].amount);
      event.resolve({ shippingRates: rates });
    } catch (err) {
      console.error("Express checkout: shipping rates failed", err);
      event.reject();
    }
  };

  const handleShippingRateChange = (
    event: StripeExpressCheckoutElementShippingRateChangeEvent,
  ) => {
    setTotal(event.shippingRate.amount);
    event.resolve();
  };

  const handleConfirm = async (
    event: StripeExpressCheckoutElementConfirmEvent,
  ) => {
    if (!stripe || !elements) {
      event.paymentFailed({ reason: "fail" });
      return;
    }
    const { error: submitError } = await elements.submit();
    if (submitError) {
      event.paymentFailed({ reason: "fail", message: submitError.message });
      return;
    }
    const { error, paymentMethod } = await stripe.createPaymentMethod({
      elements,
    });
    if (error || !paymentMethod) {
      event.paymentFailed({
        reason: "fail",
        message: error?.message || "Payment failed. Please try again.",
      });
      return;
    }
    try {
      await onPaid({
        paymentMethodId: paymentMethod.id,
        walletType: event.expressPaymentType,
        billingDetails: event.billingDetails,
        shippingAddress: event.shippingAddress,
        shippingRate: event.shippingRate,
      });
    } catch (err: any) {
      event.paymentFailed({
        reason: "fail",
        message: err?.message || "We couldn't place your order.",
      });
    } finally {
      openRef.current = false;
    }
  };

  const handleCancel = () => {
    openRef.current = false;
    setTotal(0);
    onCancel?.();
  };

  return (
    <div className={available ? "mb-6" : "hidden"}>
      <p className="mb-3 text-center text-[15px] font-semibold text-text-secondary">
        Check out faster with:
      </p>
      <div className="mx-auto max-w-[680px]">
        <ExpressCheckoutElement
          options={{
            paymentMethods: {
              link: wallets.link ? "auto" : "never",
              applePay: wallets.applePay ? "always" : "never",
              googlePay: wallets.googlePay ? "always" : "never",
              amazonPay: "never",
              paypal: "never",
              klarna: "never",
            },
            emailRequired: true,
            phoneNumberRequired: true,
            billingAddressRequired: true,
            shippingAddressRequired: true,
            shippingRates: [PENDING_RATE],
            buttonHeight: 44,
            // Side by side on wide screens, stacked on phones. Don't add
            // maxRows/overflow "never": with them the element never fires
            // ready, so the buttons stay hidden.
            layout: { maxColumns: 2 },
          }}
          onReady={(e) => {
            const shown = e.availablePaymentMethods;
            setAvailable(
              !!shown &&
                ((wallets.link && !!shown.link) ||
                  (wallets.googlePay && !!shown.googlePay) ||
                  (wallets.applePay && !!shown.applePay)),
            );
          }}
          onShippingAddressChange={handleShippingAddressChange}
          onShippingRateChange={handleShippingRateChange}
          onConfirm={handleConfirm}
          onCancel={handleCancel}
        />
      </div>
      <div className="mt-5 flex items-center gap-4">
        <span className="h-px flex-1 bg-border-strong" />
        <span className="text-[13px] font-semibold text-text-secondary">OR</span>
        <span className="h-px flex-1 bg-border-strong" />
      </div>
    </div>
  );
};

const LinkExpressCheckout = ({ stripe, currency, ...rest }: Props) => {
  // Mounted once; the amount follows the cart through elements.update
  const initialAmount = useRef(rest.amountWithoutShipping).current;
  const options = useMemo<StripeElementsOptions>(
    () => ({
      mode: "payment",
      amount: initialAmount,
      currency: currency.toLowerCase(),
      // The order is placed with a PaymentMethod, like the card form
      paymentMethodCreation: "manual",
      appearance: stripeAppearance,
      fonts: stripeFonts,
    }),
    [initialAmount, currency],
  );

  return (
    // A new currency needs new Elements
    <Elements key={currency} stripe={stripe} options={options}>
      <ExpressButtons {...rest} />
    </Elements>
  );
};

export default LinkExpressCheckout;
