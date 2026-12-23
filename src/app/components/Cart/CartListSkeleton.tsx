"use client";

import { cn } from "@/lib/utils";

const CartListSkeleton = ({ length = 3 }) => {
  return (
    <div className="w-full animate-pulse">
      {/* Skeleton Cards */}
      {Array.from({ length }).map((_, index) => (
        <div
          key={index}
          className={cn(
            "py-4 min-[801px]:grid min-[801px]:grid-cols-[1fr_12%_15%_15%_15%] min-[801px]:items-center min-[801px]:pt-[11px] min-[801px]:pb-[21px]",
            index !== length - 1 && "border-b border-line",
          )}
        >
          {/* Product */}
          <div className="flex items-center gap-[21px] pr-[21px] min-w-0">
            <div className="size-[112px] min-[551px]:size-[167px] min-[801px]:size-[84px] shrink-0 rounded bg-gray-200" />

            <div className="flex-1 space-y-3">
              <div className="h-4 w-16 rounded bg-gray-200" />
              <div className="h-4 w-full max-w-[290px] rounded bg-gray-200" />
              <div className="h-4 w-[85%] max-w-[250px] rounded bg-gray-200" />
              <div className="h-4 w-[65%] max-w-[210px] rounded bg-gray-200" />
            </div>
          </div>

          {/* SKU */}
          <div className="hidden min-[801px]:block">
            <div className="h-4 w-16 rounded bg-gray-200" />
          </div>

          {/* Price */}
          <div className="hidden min-[801px]:flex justify-end pr-[11px]">
            <div className="h-4 w-16 rounded bg-gray-200" />
          </div>

          {/* Quantity */}
          <div className="hidden min-[801px]:flex justify-center">
            <div className="h-[55px] w-[69px] rounded border border-gray-200 bg-gray-100" />
          </div>

          {/* Total */}
          <div className="hidden min-[801px]:flex justify-end">
            <div className="h-4 w-20 rounded bg-gray-200" />
          </div>

          {/* Mobile details */}
          <div className="min-[801px]:hidden mt-4 space-y-4">
            <div className="h-4 w-40 rounded bg-gray-200" />
            <div className="h-4 w-32 rounded bg-gray-200" />
            <div className="h-4 w-36 rounded bg-gray-200" />
          </div>
        </div>
      ))}
    </div>
  );
};

export default CartListSkeleton;
