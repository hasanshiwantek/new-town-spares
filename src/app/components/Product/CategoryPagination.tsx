"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

interface Props {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}

// Live (Cornerstone) pagination: window of current ±5 pages, clamped to
// [1, totalPages], no ellipsis. "Previous" only when page > 1, "Next" only
// when page < totalPages. Plain 14px #333 text, 20px chevrons, no boxes.
export default function CategoryPagination({
  currentPage,
  totalPages,
  onPageChange,
}: Props) {
  if (totalPages <= 1) return null;

  const start = Math.max(1, currentPage - 5);
  const end = Math.min(totalPages, currentPage + 5);
  const pages: number[] = [];
  for (let p = start; p <= end; p++) pages.push(p);

  return (
    <ul className="flex flex-wrap items-center justify-center gap-[7px] my-[21px] text-[14px] leading-none text-text-secondary">
      {currentPage > 1 && (
        <li>
          <button
            type="button"
            onClick={() => onPageChange(currentPage - 1)}
            className="underline flex items-center px-[7px] pointer-coarse:h-[44px] hover:text-confirmation"
          >
            <ChevronLeft size={20} strokeWidth={1.5} />
            Previous
          </button>
        </li>
      )}
      {pages.map((p) =>
        p === currentPage ? (
          <li key={p}>
            <span className="cursor-pointer hover:text-confirmation border rounded-sm px-[7px]">{p}</span>
          </li>
        ) : (
          <li key={p}>
            <button
              type="button"
              onClick={() => onPageChange(p)}
              className="px-[7px] pointer-coarse:min-w-[44px] pointer-coarse:h-[44px] hover:text-confirmation"
            >
              {p}
            </button>
          </li>
        ),
      )}
      {currentPage < totalPages && (
        <li>
          <button
            type="button"
            onClick={() => onPageChange(currentPage + 1)}
            className="underline flex items-center px-[7px] pointer-coarse:h-[44px] hover:text-confirmation"
          >
            Next
            <ChevronRight size={20} strokeWidth={1.5} />
          </button>
        </li>
      )}
    </ul>
  );
}
