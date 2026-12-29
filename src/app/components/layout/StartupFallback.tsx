"use client";
import CheckoutLayout from "@/app/(checkout)/layout";
import { usePathname } from "next/navigation";
import OrderConfirmationSkeleton from "../CheckoutComponent/OrderConfirmationSkeleton";

// What shows until the saved state (redux-persist) is ready. It is also all
// the server sends, so without it the page is blank until the scripts have
// loaded. Only the order confirmation has one: checkout opens it with a full
// page load, and a blank page right after paying looks like a failed order.
const StartupFallback = () => {
  const pathname = usePathname();
  if (!pathname?.startsWith("/checkout/order-information/")) return null;

  return (
    <CheckoutLayout>
      <div className="min-h-screen py-10 w-full max-w-[1170px] mx-auto px-4 lg:px-0">
        <OrderConfirmationSkeleton />
      </div>
    </CheckoutLayout>
  );
};

export default StartupFallback;
