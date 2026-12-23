import { useChargeCurrency } from "@/hooks/useFormatPrice";
import { formatMoney, Money } from "@/lib/money";

// Display-only currency: prices are shown in the selected currency, but
// checkout charges the store default. Says so, with the exact amount charged
// when it is known.
const ChargeCurrencyNote = ({
  chargeTotal,
}: {
  chargeTotal?: Money | null;
}) => {
  const { currency, isDisplayOnly, selectedCurrency } = useChargeCurrency();

  if (!isDisplayOnly) return null;

  const amount =
    chargeTotal && chargeTotal.currency === currency
      ? `${formatMoney(chargeTotal)}`
      : "";

  return (
    <p className="mt-2 text-[12px] text-text-subtle text-right">
      *You will be charged and invoiced {amount} ({currency}) for this order.
    </p>
  );
};

export default ChargeCurrencyNote;
