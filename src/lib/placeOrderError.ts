// "Amount mismatch. Order cannot be placed.": the total changed since it was
// last calculated
const isAmountMismatch = (body: any) =>
  /amount mismatch/i.test(String(body?.message ?? ""));

// The message to show for a failed place-order. A declined charge answers
// `{ message: "Order creation failed", reason: "payment_declined",
//    error: "Your card was declined.", code, declineCode }`: the shopper needs
// the bank's reason (`error`), not the generic `message`. Anything else keeps
// `message`, then the thrown error's own message, then `fallback`.
export const placeOrderErrorMessage = (err: any, fallback: string): string => {
  const body = err?.response?.data;
  if (isAmountMismatch(body)) {
    return "Your order total has changed. Please check the new total and try again.";
  }
  if (
    body?.reason === "payment_declined" &&
    typeof body.error === "string" &&
    body.error.trim()
  ) {
    return body.error;
  }
  return body?.message || err?.message || fallback;
};

// place-order refused because the order must be priced again: the store credit
// balance changed, the total no longer matches, or store credit no longer
// covers the whole order. Nothing was charged or saved.
export const needsRecalculation = (err: any): boolean => {
  const body = err?.response?.data;
  return (
    body?.reason === "store_credit_changed" ||
    body?.reason === "payment_required" ||
    isAmountMismatch(body)
  );
};
