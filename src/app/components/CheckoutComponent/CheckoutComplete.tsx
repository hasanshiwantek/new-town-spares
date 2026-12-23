"use client";
import { useAppDispatch } from "@/hooks/useReduxHooks";
import {
  completeCheckoutSession,
  rememberedCheckoutSession,
} from "@/lib/stripeCheckoutCompletion";
import { clearCart } from "@/redux/slices/cartsSlice";
import { removeCoupon, removeManualDiscount } from "@/redux/slices/couponSlice";
import {
  resetMultiAddress,
  setIsMultiAddress,
} from "@/redux/slices/multiAddressSlice";
import { setLastOrder } from "@/redux/slices/orderslice";
import { resetShippingRates } from "@/redux/slices/shippingSlice";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

// Where Stripe sends the shopper back after a redirect-based payment
// (return_url = /checkout/complete?session_id=cs_...). Finishes the order from
// the paid Checkout Session and opens it.
const CheckoutComplete = () => {
  const dispatch = useAppDispatch();
  const sessionId = useSearchParams().get("session_id");
  const [error, setError] = useState<string | null>(null);
  // Once per page (StrictMode runs effects twice in dev)
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    if (!sessionId?.startsWith("cs_")) {
      setError("This payment link is not valid.");
      return;
    }
    // Guests are matched by the checkout email, kept when they paid
    const saved = rememberedCheckoutSession();
    const email = saved?.sessionId === sessionId ? saved.email : "";

    completeCheckoutSession(sessionId, email)
      .then((orders) => {
        const orderNumber = orders?.[0]?.orderNumber;
        if (!orderNumber) throw new Error("Unable to identify the placed order.");
        // The backend already emptied the cart; drop the local copies
        dispatch(setLastOrder(orders));
        dispatch(clearCart());
        dispatch(removeManualDiscount());
        dispatch(removeCoupon());
        dispatch(resetMultiAddress());
        dispatch(resetShippingRates());
        dispatch(setIsMultiAddress(false));
        window.location.replace(
          `/checkout/order-information/${encodeURIComponent(orderNumber)}`,
        );
      })
      .catch((err: any) => {
        const message =
          err?.response?.data?.message ||
          err?.message ||
          "We couldn't confirm your order.";
        setError(`${message} Reference: ${sessionId}`);
      });
  }, [sessionId, dispatch]);

  return (
    <div className="mx-auto max-w-xl px-4 py-16 text-center">
      {error ? (
        <>
          <h1 className="text-xl font-semibold text-text-secondary">
            We couldn&apos;t finish your order
          </h1>
          <p className="mt-3 text-sm text-text-primary">{error}</p>
          <p className="mt-3 text-sm text-text-primary">
            If you were charged, please contact us with the reference above
            instead of paying again.
          </p>
          <Link
            href="/checkout"
            className="mt-6 inline-block font-semibold text-text-secondary underline"
          >
            Back to checkout
          </Link>
        </>
      ) : (
        <div role="status" className="space-y-3">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-border-muted border-t-text-secondary" />
          <p className="text-sm text-text-primary">
            Confirming your payment and placing your order…
          </p>
        </div>
      )}
    </div>
  );
};

export default CheckoutComplete;
