// The message to show for a failed place-order. A declined charge answers
// `{ message: "Order creation failed", reason: "payment_declined",
//    error: "Your card was declined.", code, declineCode }`: the shopper needs
// the bank's reason (`error`), not the generic `message`. Anything else keeps
// `message`, then the thrown error's own message, then `fallback`.
export const placeOrderErrorMessage = (err: any, fallback: string): string => {
  const body = err?.response?.data;
  if (
    body?.reason === "payment_declined" &&
    typeof body.error === "string" &&
    body.error.trim()
  ) {
    return body.error;
  }
  return body?.message || err?.message || fallback;
};
