"use client";
import { useEffect } from "react";

// Full-screen loader while an order is being placed (Place order button, or
// Link / Google Pay / Apple Pay from the express buttons). Blocks the page so
// the shopper can't edit the form or pay twice. Stripe's 3D Secure window
// still opens above it.
const PlacingOrderOverlay = () => {
  // No scrolling the page behind the overlay
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[1000] flex flex-col items-center justify-center gap-4 bg-white/85 backdrop-blur-[2px]"
    >
      <span className="h-12 w-12 animate-spin rounded-full border-4 border-card-border border-t-confirmation" />
      <p className="text-lg font-semibold text-text-secondary">
        Placing your order...
      </p>
      <p className="text-sm text-text-muted-dark">
        Please don&apos;t refresh or close this page.
      </p>
    </div>
  );
};

export default PlacingOrderOverlay;
