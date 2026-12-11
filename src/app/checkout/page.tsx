"use client";
import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import CheckoutComponent from "../components/CheckoutComponent/CheckoutComponent";
import {
  PURCHASING_DISABLED_MESSAGE,
  useAllowPurchasing,
} from "@/hooks/useAllowPurchasing";
import { errorMessage } from "@/utils/message";

const page = () => {
  const router = useRouter();
  const { allowed, loaded } = useAllowPurchasing();

  // Store ne purchasing band ki hai (Settings > Miscellaneous) to checkout
  // nahi khulta: cart page par bhej do.
  useEffect(() => {
    if (loaded && !allowed) {
      errorMessage(`${PURCHASING_DISABLED_MESSAGE}.`);
      router.replace("/cart");
    }
  }, [loaded, allowed, router]);

  // Wait for the setting so checkout doesn't start its requests (rates,
  // order-calculate, Stripe) on a store that doesn't sell.
  if (!loaded || !allowed) return null;

  return (
    <div>
      <CheckoutComponent />
    </div>
  );
};

export default page;
