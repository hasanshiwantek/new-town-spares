import { errorMessage } from "@/utils/message";

// What addCart and updateCart reject with
export type CartError = {
  message: string;
  // axiosInstance already showed the response's field errors
  alreadyShown: boolean;
};

// axiosInstance shows a toast for each of `errors`' messages, and none for a
// response with only a `message` (e.g. too many units for the stock)
export const hasFieldErrors = (data: any): boolean =>
  !!data?.errors &&
  typeof data.errors === "object" &&
  Object.values(data.errors).some((e) => Array.isArray(e) && e.length > 0);

export const cartErrorOf = (err: any, fallback: string): CartError => ({
  message: err?.response?.data?.message || fallback,
  alreadyShown: hasFieldErrors(err?.response?.data),
});

// Shows a failed cart request's message once
export const showCartError = (
  err: Partial<CartError> | null | undefined,
  fallback: string,
) => {
  if (err?.alreadyShown) return;
  errorMessage(err?.message || fallback);
};
