"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

interface Props {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  // The page's own URL: real links, which can be crawled and opened in a new tab
  pageHref?: (page: number) => string;
}

// Live (Cornerstone) pagination: window of current ±5 pages, clamped to
// [1, totalPages], no ellipsis. "Previous" only when page > 1, "Next" only
// when page < totalPages. Plain 14px #333 text, 20px chevrons, no boxes.
export default function CategoryPagination({
  currentPage,
  totalPages,
  onPageChange,
  pageHref,
}: Props) {
  if (totalPages <= 1) return null;

  const pageLink = (
    page: number,
    className: string,
    children: React.ReactNode,
  ) =>
    pageHref ? (
      <a
        href={pageHref(page)}
        onClick={(e) => {
          // New tab / new window / download: leave it to the browser
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          e.preventDefault();
          onPageChange(page);
        }}
        className={className}
      >
        {children}
      </a>
    ) : (
      <button
        type="button"
        onClick={() => onPageChange(page)}
        className={className}
      >
        {children}
      </button>
    );

  const start = Math.max(1, currentPage - 5);
  const end = Math.min(totalPages, currentPage + 5);
  const pages: number[] = [];
  for (let p = start; p <= end; p++) pages.push(p);

  return (
    <ul className="flex flex-wrap items-center justify-center gap-[7px] my-[21px] text-[14px] leading-none text-text-secondary">
      {currentPage > 1 && (
        <li>
          {pageLink(
            currentPage - 1,
            "underline flex items-center px-[7px] pointer-coarse:h-[44px] hover:text-confirmation",
            <>
              <ChevronLeft size={20} strokeWidth={1.5} />
              Previous
            </>,
          )}
        </li>
      )}
      {pages.map((p) =>
        p === currentPage ? (
          <li key={p}>
            <span className="cursor-pointer hover:text-confirmation border rounded-sm px-[7px]">{p}</span>
          </li>
        ) : (
          <li key={p}>
            {pageLink(
              p,
              "inline-flex items-center justify-center px-[7px] pointer-coarse:min-w-[44px] pointer-coarse:h-[44px] hover:text-confirmation",
              p,
            )}
          </li>
        ),
      )}
      {currentPage < totalPages && (
        <li>
          {pageLink(
            currentPage + 1,
            "underline flex items-center px-[7px] pointer-coarse:h-[44px] hover:text-confirmation",
            <>
              Next
              <ChevronRight size={20} strokeWidth={1.5} />
            </>,
          )}
        </li>
      )}
    </ul>
  );
}
