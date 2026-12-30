"use client";

import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import { COMPARE_PATH, compareUrl } from "@/lib/compareUrl";
import { clearCompare } from "@/redux/slices/compareSlice";
import Link from "next/link";
import { usePathname } from "next/navigation";

// Appears at the bottom of the store pages once a product is ticked
export default function CompareBar() {
  const dispatch = useAppDispatch();
  const pathname = usePathname();
  const enabled = useAppSelector((state) => state.storeFront.compareEnabled);
  const ids = useAppSelector((state) => state.compare.ids);

  if (!enabled || !ids.length || pathname === COMPARE_PATH) return null;

  return (
    <div
      role="region"
      aria-label="Product comparison"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-4 whitespace-nowrap rounded-sm border border-line bg-white px-4 py-3 text-[14px] text-text-secondary shadow-lg"
    >
      {ids.length > 1 ? (
        <Link
          href={compareUrl(ids)}
          className="font-button relative tap-area bg-confirmation px-5 py-2 text-text-on-brand transition-colors hover:bg-confirmation-hover-light"
        >
          Compare ({ids.length})
        </Link>
      ) : (
        <span>Select one more product to compare</span>
      )}
      <button
        type="button"
        onClick={() => dispatch(clearCompare())}
        className="relative tap-area underline"
      >
        Clear
      </button>
    </div>
  );
}
