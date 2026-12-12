import { useAppSelector } from "@/hooks/useReduxHooks";

export const PURCHASING_DISABLED_MESSAGE = "Purchasing is currently disabled";

/**
 * Store setting Settings > Miscellaneous > allowPurchasing
 * (`web/store-setting/get-store-setting`, loaded in FooterBottom).
 * - `allowed`: false only once the setting has loaded as false; while loading
 *   buttons stay visible so normal stores don't flicker.
 * - `loaded`: the setting has come back (use before redirecting).
 */
export function useAllowPurchasing() {
  const value = useAppSelector((state) => state.storeFront?.allowPurchasing);
  return { allowed: value !== false, loaded: value !== null };
}
