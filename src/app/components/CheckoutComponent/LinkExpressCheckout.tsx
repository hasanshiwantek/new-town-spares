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

// "Check out faster with: Pay securely with Link" at the top of checkout,
// like BigCommerce's Stripe Link button: guests only, before the payment
// step. Link collects email, phone, addresses and the shipping rate in its
// own window, and the order is placed from there.

// What Link hands back once the shopper pays
export interface LinkExpressResult {
  paymentMethodId: string;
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

const LinkButton = ({
  amountWithoutShipping,
  getShippingRates,
  onPaid,
  onCancel,
}: Omit<Props, "stripe" | "currency">) => {
  const stripe = useStripe();
  const elements = useElements();
  // Hidden until Stripe says Link can show here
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
      console.error("Link: shipping rates failed", err);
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
      <p className="mb-3 text-center text-[15px] font-semibold text-[#333333]">
        Check out faster with:
      </p>
      <div className="mx-auto max-w-[320px]">
        <ExpressCheckoutElement
          options={{
            paymentMethods: {
              link: "auto",
              applePay: "never",
              googlePay: "never",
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
          }}
          onReady={(e) => setAvailable(!!e.availablePaymentMethods?.link)}
          onShippingAddressChange={handleShippingAddressChange}
          onShippingRateChange={handleShippingRateChange}
          onConfirm={handleConfirm}
          onCancel={handleCancel}
        />
      </div>
      <div className="mt-5 flex items-center gap-4">
        <span className="h-px flex-1 bg-[#8b8b8b]" />
        <span className="text-[13px] font-semibold text-[#333333]">OR</span>
        <span className="h-px flex-1 bg-[#8b8b8b]" />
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
      <LinkButton {...rest} />
    </Elements>
  );
};

export default LinkExpressCheckout;
