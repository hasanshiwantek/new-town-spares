"use client";
import { useInventorySettings } from "@/hooks/useInventorySettings";
import { cn } from "@/lib/utils";
import type { StockPosition } from "@/utils/stock";

interface StockPositionLinesProps {
  // Missing on a draft's custom items: nothing is shown
  stockPosition?: StockPosition | null;
  // The line's quantity
  quantity: number;
  // false: only a stock problem is shown (checkout's "Backorder details" off)
  showDetails?: boolean;
  // Checkout's summary: green / orange lines with a dot
  colored?: boolean;
  className?: string;
}

// How a cart line is filled: ready to ship, backordered, or no longer
// available. Shared by every cart view and checkout's summary.
const StockPositionLines = ({
  stockPosition,
  quantity,
  showDetails = true,
  colored = false,
  className,
}: StockPositionLinesProps) => {
  const settings = useInventorySettings();
  if (!stockPosition) return null;

  const onHand = Number(stockPosition.quantityOnHand) || 0;
  const backordered = Number(stockPosition.quantityBackordered) || 0;
  const outOfStock = Number(stockPosition.quantityOutOfStock) || 0;
  const available = Math.max(0, (Number(quantity) || 0) - outOfStock);

  const details = showDetails && backordered > 0;
  const ready = details && !!settings?.showQuantityOnHand && onHand > 0;
  const onBackorder = details && !!settings?.showQuantityOnBackorder;
  const message =
    details && settings?.showBackorderMessage
      ? stockPosition.backorderMessage?.trim()
      : null;
  if (!ready && !onBackorder && !message && outOfStock <= 0) return null;

  const dot = (color: string) =>
    colored && (
      <span
        aria-hidden="true"
        className={cn("mr-1.5 inline-block size-2 rounded-full", color)}
      />
    );

  return (
    <div
      className={cn(
        "mt-1 text-[12px] leading-[18px] text-text-subtle wrap-break-word",
        className,
      )}
    >
      {ready && (
        <p className={cn(colored && "text-success-alt")}>
          {dot("bg-success-alt")}
          {onHand} ready to ship
        </p>
      )}
      {onBackorder && (
        <p className={cn(colored && "text-backorder")}>
          {dot("bg-backorder")}
          {backordered} will be backordered
        </p>
      )}
      {message && (
        <p className={cn(colored && "pl-3.5 text-backorder")}>{message}</p>
      )}
      {/* Stock changed after it was added: always shown */}
      {outOfStock > 0 && (
        <p className="text-confirmation">
          {available > 0
            ? `Only ${available} available. Please lower the quantity.`
            : "No longer available. Please remove this item."}
        </p>
      )}
    </div>
  );
};

export default StockPositionLines;
