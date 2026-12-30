import { useChargeCurrency } from "@/hooks/useFormatPrice";
import { useAppSelector } from "@/hooks/useReduxHooks";
import { formatAmount } from "@/lib/money";
import { RootState } from "@/redux/store";

// Store credit is always in the store's default currency, and works only when
// checkout charges in it: the default currency itself, or a display-only one.
// false in any other currency, for guests and until the currencies have loaded.
export function useStoreCreditUsable() {
  const isAuthenticated = useAppSelector(
    (state: RootState) => state.auth.isAuthenticated,
  );
  const { baseCurrency, status } = useAppSelector(
    (state: RootState) => state.currency,
  );
  const { currency: chargeCurrency } = useChargeCurrency();
  return (
    !!isAuthenticated &&
    status === "succeeded" &&
    chargeCurrency === baseCurrency
  );
}

// The signed-in customer's store credit, ready to show ("$20.00") with its
// currency. null when it can't be used (see above) and at 0.
export function useStoreCredit() {
  const usable = useStoreCreditUsable();
  const balance = useAppSelector(
    (state: RootState) => state.storeCredit.balance,
  );
  const currency = useAppSelector(
    (state: RootState) => state.currency?.baseCurrency,
  );
  if (!usable || !(balance > 0)) return null;
  return { amount: formatAmount(balance, currency), currency };
}
