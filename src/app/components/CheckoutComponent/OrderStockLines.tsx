import { cn } from "@/lib/utils";

// A placed order's product (web/orders/order-detail). The quantities are fixed
// when the order is placed or edited, so today's settings don't hide them.
const OrderStockLines = ({
  product,
  className,
}: {
  product: any;
  className?: string;
}) => {
  const backordered = Number(product?.quantityBackordered) || 0;
  if (backordered <= 0) return null;
  const ready = Number(product?.quantityReadyToShip) || 0;
  const refunded = Number(product?.quantityBackorderedRefunded) || 0;
  const message = product?.backorderMessage?.trim();

  return (
    <div
      className={cn(
        "text-[12px] leading-[18px] text-text-subtle wrap-break-word",
        className,
      )}
    >
      {ready > 0 && <p>{ready} ready to ship</p>}
      <p>
        {backordered} backordered
        {refunded > 0 && ` (${refunded} refunded)`}
      </p>
      {message && <p>{message}</p>}
    </div>
  );
};

export default OrderStockLines;
