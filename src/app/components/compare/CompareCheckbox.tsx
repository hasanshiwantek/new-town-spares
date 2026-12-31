"use client";

import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import { toggleCompare } from "@/redux/slices/compareSlice";

// Shown only when Settings > Display > Enable Product Comparisons is on
export default function CompareCheckbox({
  productId,
  productName,
  className = "",
}: {
  productId?: number | string;
  productName: string;
  className?: string;
}) {
  const dispatch = useAppDispatch();
  const enabled = useAppSelector((state) => state.storeFront.compareEnabled);
  const id = Number(productId);
  const checked = useAppSelector((state) => state.compare.ids.includes(id));

  if (!enabled || !id) return null;

  return (
    <label
      className={`inline-flex w-fit items-center gap-2 pointer-coarse:min-h-[44px] text-[14px] text-text-secondary cursor-pointer ${className}`}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={() => dispatch(toggleCompare(id))}
        aria-label={`Compare ${productName}`}
        className="w-4 h-4 accent-confirmation cursor-pointer"
      />
      Compare
    </label>
  );
}
