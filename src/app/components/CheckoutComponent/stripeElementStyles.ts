import type {
  Appearance,
  CssFontSource,
  PaymentWalletsOption,
} from "@stripe/stripe-js";
import type { StripePaymentOptions } from "@/hooks/useStorefrontPaymentMethods";

// Shared by both Stripe flows (Payment Element with a PaymentMethod, and
// Checkout Sessions), so the payment step looks the same either way.

// The site font, inside Stripe's iframe
export const stripeFonts: CssFontSource[] = [
  {
    cssSrc:
      "https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600&display=swap",
  },
];

export const stripeAppearance: Appearance = {
  theme: "stripe",
  variables: {
    fontFamily: "Poppins, system-ui, sans-serif",
    colorPrimary: "#333333",
    colorText: "#333333",
    colorTextSecondary: "#757575",
    borderRadius: "10px",
    fontSizeBase: "15px",
    spacingAccordionItem: "12px",
  },
  rules: {
    // Below 16px iOS Safari zooms the page into the focused field
    ".Input": {
      fontSize: "16px",
    },
    ".AccordionItem": {
      border: "1px solid #d9d9d9",
      boxShadow: "none",
      padding: "20px 22px",
      fontWeight: "600",
      color: "#333333",
    },
    ".AccordionItem--selected": {
      borderColor: "#333333",
      backgroundColor: "#f4f4f4",
    },
    ".RadioIcon": {
      width: "26px",
    },
    ".RadioIconOuter": {
      stroke: "#d9d9d9",
      strokeWidth: "2",
    },
    ".RadioIconOuter--checked": {
      stroke: "#333333",
    },
    ".RadioIconInner": {
      fill: "#333333",
    },
  },
};

// Each Stripe method is its own bordered row, nothing open until the
// customer picks one
export const paymentElementLayout = {
  type: "accordion" as const,
  defaultCollapsed: true,
  radios: "always" as const,
  spacedAccordionItems: true,
};

// Name and address come from the billing step (sent with confirm /
// createPaymentMethod), so the Payment Element doesn't ask for them again.
// With "never", every one of those fields must be sent: see
// billingContactOf in CheckoutComponent.
export const paymentElementFields = {
  billingDetails: { name: "never" as const, address: "never" as const },
};

// Apple Pay and Google Pay have their own rows on the payment step
// (PaymentWalletButton), so they're never listed twice. Link only when the
// store turned it on.
export const walletsFor = (
  options?: StripePaymentOptions | null,
): PaymentWalletsOption => ({
  applePay: "never",
  googlePay: "never",
  link: options?.link ? "auto" : "never",
});
