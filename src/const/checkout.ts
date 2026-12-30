// localStorage key of the saved checkout form. Kept out of CheckoutComponent:
// the cart slice needs it on every page, and importing it from there shipped
// the whole checkout (Stripe, the world's city list) with every page.
export const CHECKOUT_STORAGE_KEY = "checkoutFormData";
