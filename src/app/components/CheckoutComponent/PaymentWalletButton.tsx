"use client";
import {
  Elements,
  ExpressCheckoutElement,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js";
import type {
  Stripe,
  StripeElementsOptions,
  StripeExpressCheckoutElementClickEvent,
  StripeExpressCheckoutElementConfirmEvent,
} from "@stripe/stripe-js";
import { useEffect, useMemo, useRef } from "react";
import { placeOrderErrorMessage } from "@/lib/placeOrderError";
import { stripeAppearance, stripeFonts } from "./stripeElementStyles";

// The Google Pay or Apple Pay button that takes the place of "Place order"
// when that row is picked on the payment step (guests and signed-in). The
// Payment Element can only show these wallets when the shopper already has a
// card in them ("auto"); this button works in every browser that supports the
// wallet ("always"). Only Stripe's own button may open the wallet. The email,
// addresses and shipping come from the checkout form, so the wallet only pays.

export type PaymentWalletType = "google_pay" | "apple_pay";

export interface PaymentWalletProps {
  stripe: Promise<Stripe | null>;
  // The order total and its currency, as place-order will charge it
  amount: number;
  currency: string;
  email: string;
  // Called when a button is clicked: false keeps the wallet closed (the page
  // says why)
  canPay: () => boolean;
  // Places the order. Throwing shows the error.
  onPaid: (paymentMethodId: string, wallet: PaymentWalletType) => Promise<void>;
  onError: (message: string) => void;
}

interface Props extends PaymentWalletProps {
  wallet: PaymentWalletType;
  // Its row is picked. The button stays mounted (invisible) otherwise, to
  // tell whether this browser supports the wallet and to open without a wait.
  visible: boolean;
  onAvailableChange: (wallet: PaymentWalletType, available: boolean) => void;
}

const WalletButton = ({
  wallet,
  visible,
  onAvailableChange,
  amount,
  email,
  canPay,
  onPaid,
  onError,
}: Omit<Props, "stripe" | "currency">) => {
  const stripe = useStripe();
  const elements = useElements();
  // The total the wallet's window opened with
  const shownAmountRef = useRef<number | null>(null);

  useEffect(() => {
    if (amount > 0) elements?.update({ amount });
  }, [elements, amount]);

  // A new account or currency mounts a new button: ask Stripe again
  useEffect(
    () => () => onAvailableChange(wallet, false),
    [wallet, onAvailableChange],
  );

  const handleClick = (event: StripeExpressCheckoutElementClickEvent) => {
    if (!canPay()) {
      event.reject();
      return;
    }
    shownAmountRef.current = amount;
    event.resolve();
  };

  const handleConfirm = async (
    event: StripeExpressCheckoutElementConfirmEvent,
  ) => {
    const fail = (message: string) => {
      event.paymentFailed({ reason: "fail", message });
      onError(message);
    };
    if (!stripe || !elements) {
      fail("Payment service is not ready yet. Please try again.");
      return;
    }
    // Never charge a total the shopper didn't see in the wallet
    if (shownAmountRef.current !== amount) {
      fail("Your order total changed. Please check it and try again.");
      return;
    }
    try {
      const { error: submitError } = await elements.submit();
      if (submitError) throw submitError;
      const { error, paymentMethod } = await stripe.createPaymentMethod({
        elements,
        params: { billing_details: { email } },
      });
      if (error) throw error;
      await onPaid(paymentMethod.id, wallet);
    } catch (err: any) {
      fail(
        placeOrderErrorMessage(
          err,
          "We couldn't place your order. Please try again.",
        ),
      );
    }
  };

  return (
    // Transparent rather than hidden while its row isn't picked: browsers
    // don't draw a hidden iframe, so the button would show up late.
    <div
      inert={!visible}
      className={
        visible
          ? "mt-4 min-h-[52px]"
          : "pointer-events-none absolute inset-x-0 top-4 -z-10 opacity-0"
      }
    >
      <ExpressCheckoutElement
        options={{
          paymentMethods: {
            googlePay: wallet === "google_pay" ? "always" : "never",
            applePay: wallet === "apple_pay" ? "always" : "never",
            link: "never",
            amazonPay: "never",
            paypal: "never",
            klarna: "never",
          },
          buttonHeight: 52,
        }}
        onReady={({ availablePaymentMethods: shown }) =>
          onAvailableChange(
            wallet,
            wallet === "google_pay" ? !!shown?.googlePay : !!shown?.applePay,
          )
        }
        onClick={handleClick}
        onConfirm={handleConfirm}
      />
    </div>
  );
};

const PaymentWalletButton = ({ stripe, currency, ...rest }: Props) => {
  // Mounted once; the amount follows the order through elements.update
  const initialAmount = useRef(rest.amount).current;
  const options = useMemo<StripeElementsOptions>(
    () => ({
      mode: "payment",
      amount: initialAmount,
      currency: currency.toLowerCase(),
      // Wallets pay with a card; the order is placed with a PaymentMethod
      paymentMethodTypes: ["card"],
      paymentMethodCreation: "manual",
      appearance: stripeAppearance,
      fonts: stripeFonts,
    }),
    [initialAmount, currency],
  );

  return (
    <Elements stripe={stripe} options={options}>
      <WalletButton {...rest} />
    </Elements>
  );
};

export default PaymentWalletButton;
