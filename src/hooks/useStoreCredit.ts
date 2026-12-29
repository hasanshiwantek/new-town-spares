import { useAppSelector } from "@/hooks/useReduxHooks";
import { formatAmount } from "@/lib/money";
import { RootState } from "@/redux/store";

// Store credit works only in the customer's own currency (the profile's
// currencyCode): true while that is the currency selected on the site. false
// for guests and until the profile and the currencies have loaded.
export function useStoreCreditUsable() {
  const isAuthenticated = useAppSelector(
    (state: RootState) => state.auth.isAuthenticated,
  );
  const creditCurrency = useAppSelector(
    (state: RootState) => state.storeCredit.currency,
  );
  const { selectedCurrency, status } = useAppSelector(
    (state: RootState) => state.currency,
  );
  return (
    !!isAuthenticated &&
    status === "succeeded" &&
    !!creditCurrency &&
    creditCurrency === selectedCurrency.toUpperCase()
  );
}

// The signed-in customer's store credit, ready to show ("€20.00") with its
// currency. null when it can't be used (see above) and at 0.
export function useStoreCredit() {
  const usable = useStoreCreditUsable();
  const { balance, currency } = useAppSelector(
    (state: RootState) => state.storeCredit,
  );
  if (!usable || !currency || !(balance > 0)) return null;
  return { amount: formatAmount(balance, currency), currency };
}
