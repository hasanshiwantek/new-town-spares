import { cn } from "@/lib/utils";

// A placed order's product (web/orders/order-detail). The quantities are fixed
// when the order is placed or edited, so today's settings don't hide them.
const OrderStockLines = ({
  product,
  colored = false,
  className,
}: {
  product: any;
  // Confirmation page summary: green / orange lines with a dot, as on checkout
  colored?: boolean;
  className?: string;
}) => {
  const backordered = Number(product?.quantityBackordered) || 0;
  if (backordered <= 0) return null;
  const ready = Number(product?.quantityReadyToShip) || 0;
  const refunded = Number(product?.quantityBackorderedRefunded) || 0;
  const message = product?.backorderMessage?.trim();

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
        "text-[12px] leading-[18px] text-text-subtle wrap-break-word",
        className,
      )}
    >
      {ready > 0 && (
        <p className={cn(colored && "text-success-alt")}>
          {dot("bg-success-alt")}
          {ready} ready to ship
        </p>
      )}
      <p className={cn(colored && "text-backorder")}>
        {dot("bg-backorder")}
        {backordered} {colored ? "will be backordered" : "backordered"}
        {refunded > 0 && ` (${refunded} refunded)`}
      </p>
      {message && (
        <p className={cn(colored && "pl-3.5 text-backorder")}>{message}</p>
      )}
    </div>
  );
};

export default OrderStockLines;
