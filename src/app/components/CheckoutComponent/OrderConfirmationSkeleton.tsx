"use client";
import { cn } from "@/lib/utils";

// The order just placed, as far as checkout already knows it
export interface PlacedOrder {
  orderNumber: string | number;
  name?: string;
}

// Shown until the order's details have loaded. Right after checkout the order
// number is already known (`placedOrder`), so it's confirmed straight away and
// only the rest is a placeholder.
const OrderConfirmationSkeleton = ({
  placedOrder,
}: {
  placedOrder?: PlacedOrder | null;
}) => {
  return (
    <div className={cn("w-full", !placedOrder && "animate-pulse")}>
      {/* Main Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-10 items-start">
        {/* Left: Order Confirmation */}
        <div className="min-w-0 lg:col-span-2">
          {placedOrder ? (
            <div role="status" className="mt-[18px] roboto-font">
              <h2 className="text-4xl font-normal text-text-primary mb-8">
                Thank You{placedOrder.name ? ` ${placedOrder.name}` : ""}!
              </h2>
              <h6 className="text-lg font-medium mb-6 text-text-primary">
                Your order number is{" "}
                <span className="font-bold">#{placedOrder.orderNumber}</span>
              </h6>
            </div>
          ) : (
            <>
              {/* Thank You Heading */}
              <div className="h-9 w-[380px] max-w-full rounded bg-line mb-9" />

              {/* Order Number */}
              <div className="h-4 w-[220px] rounded bg-line mb-8" />
            </>
          )}

          {/* Confirmation Message */}
          <div className="space-y-3">
            <div className="h-4 w-full rounded bg-line" />
            <div className="h-4 w-[95%] rounded bg-line" />
            <div className="h-4 w-[55%] rounded bg-line" />
          </div>

          {/* Divider */}
          <div className="border-t border-line my-9" />

          {/* Continue Shopping Button */}
          <div className="h-[59px] w-[224px] rounded-md bg-line" />
        </div>

        {/* Right: Order Summary */}
        <div className="w-full border border-line rounded-md overflow-hidden">
          {/* Summary Header */}
          <div className="px-6 py-7 border-b border-line">
            <div className="h-5 w-40 rounded bg-line" />
          </div>

          {/* Items */}
          <div className="p-6 border-b border-line">
            <div className="h-4 w-16 rounded bg-line mb-6" />

            {[1, 2].map((item) => (
              <div
                key={item}
                className="flex gap-4 mb-6 last:mb-0"
              >
                {/* Product Image */}
                <div className="w-12 h-[68px] shrink-0 rounded bg-line" />

                {/* Product Name */}
                <div className="flex-1 space-y-3 pt-1">
                  <div className="h-4 w-full rounded bg-line" />
                  <div className="h-4 w-[75%] rounded bg-line" />
                </div>

                {/* Price */}
                <div className="h-4 w-14 shrink-0 rounded bg-line" />
              </div>
            ))}
          </div>

          {/* Subtotal, Shipping & Tax */}
          <div className="px-6 py-5 space-y-5 border-b border-line">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="flex justify-between items-center"
              >
                <div className="h-4 w-20 rounded bg-line" />
                <div className="h-4 w-16 rounded bg-line" />
              </div>
            ))}
          </div>

          {/* Total */}
          <div className="px-6 py-6 flex justify-between items-center">
            <div className="h-5 w-16 rounded bg-line" />
            <div className="h-5 w-20 rounded bg-line" />
          </div>
        </div>
      </div>
    </div>
  );
};

export default OrderConfirmationSkeleton;