"use client";
import { DateTimeFormat } from "@/const/appConstants";
import {
  apiErrorMessage,
  fetchMyReturns,
  ReturnRequest,
  returnImageSrc,
  ReturnsPage,
} from "@/lib/api/returns";
import { cn, formatDateTime } from "@/lib/utils";
import { pathHref } from "@/utils/href";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import AccountEmptyState from "./AccountEmptyState";

const PER_PAGE = 20;

export const returnTotal = (ret: ReturnRequest) =>
  (ret.items ?? []).reduce(
    (sum, item) => sum + (Number(item.unitPrice) || 0) * (item.quantity || 0),
    0,
  );

export const ReturnStatusBadge = ({ status }: { status: string }) => (
  <span className="inline-block shrink-0 bg-text-disabled text-text-on-brand text-[13px] leading-[15px] px-[7px] py-[3px]">
    {status || "Pending"}
  </span>
);

/** Returns tab: GET web/returns, newest first */
const ReturnOrder = () => {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ReturnsPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback((pageToLoad: number) => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchMyReturns(pageToLoad, PER_PAGE)
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(apiErrorMessage(err, "Failed to load return requests."));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => load(page), [load, page]);

  if (loading && !data) {
    return (
      <div className="flex flex-col gap-4 max-w-[800px] mx-auto">
        {[...Array(3)].map((_, idx) => (
          <div
            key={idx}
            className="mb-[5px] w-full border border-line bg-card-bg animate-pulse"
          >
            <div className="grid grid-cols-2 gap-[11px] border-b border-line p-[11px] min-[801px]:grid-cols-5">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="flex flex-col gap-[7px]">
                  <div className="h-3 w-3/4 rounded bg-skeleton"></div>
                  <div className="h-4 w-1/2 rounded bg-skeleton"></div>
                </div>
              ))}
            </div>
            <div className="flex items-center gap-[21px] p-[11px]">
              <div className="h-[54px] w-[54px] shrink-0 bg-skeleton"></div>
              <div className="h-4 w-1/2 rounded bg-skeleton"></div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-[800px] mx-auto">
        <div className="bg-confirmation-tint border border-confirmation rounded-lg p-6 text-center">
          <p className="text-confirmation text-lg font-medium">{error}</p>
          <button
            onClick={() => load(page)}
            className="mt-4 px-6 py-2 bg-confirmation text-text-on-brand rounded hover:bg-confirmation-hover-light transition"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const returns = data?.returns ?? [];
  const meta = data?.meta;

  if (returns.length === 0) {
    return (
      <AccountEmptyState message="You haven't requested any returns yet. When you do, they will appear on this page." />
    );
  }

  // Same card as the Orders tab: below 801 each detail is a full-width row
  // (label left, value right); from 801 they sit side by side, label on top.
  const cellClass =
    "flex items-baseline justify-between gap-[11px] border-b border-line p-[11px] min-[801px]:block min-[801px]:min-w-0 min-[801px]:border-b-0";
  const labelClass =
    "block shrink-0 text-[13px] leading-[15.6px] text-text-secondary min-[801px]:mb-[2px]";
  const valueClass =
    "block min-w-0 text-[14px] leading-[21px] text-text-secondary wrap-break-word";

  return (
    <div className={cn("max-w-[800px] mx-auto", loading && "opacity-60")}>
      <ul className="list-none p-0 m-0">
        {returns.map((ret) => (
          <li
            key={ret.id}
            className="mb-[21px] border border-line bg-card-bg text-text-secondary"
          >
            <div className="grid grid-cols-1 min-[801px]:grid-cols-5 min-[801px]:border-b min-[801px]:border-line">
              <div className={cellClass}>
                <span className={labelClass}>Return Requested</span>
                <span className={valueClass}>
                  {formatDateTime(
                    ret.createdAtIso || ret.createdAt,
                    DateTimeFormat.ORDINAL_DATE,
                  )}
                </span>
              </div>
              <div className={cellClass}>
                <span className={labelClass}>Return Reason</span>
                <span className={valueClass}>{ret.reason || "-"}</span>
              </div>
              <div className={cellClass}>
                <span className={labelClass}>Status</span>
                <ReturnStatusBadge status={ret.status} />
              </div>
              <div className={cellClass}>
                <span className={labelClass}>Return Action</span>
                <span className={valueClass}>{ret.returnAction || "-"}</span>
              </div>
              {/* First on phones, last (right-aligned) from 801 */}
              <div
                className={cn(
                  cellClass,
                  "order-first min-[801px]:order-none min-[801px]:text-right",
                )}
              >
                <Link
                  href={pathHref("/my-account/returns/", ret.id)}
                  className="text-[14px] leading-[21px] hover:text-confirmation hover:underline"
                >
                  Return #{ret.id}
                </Link>
              </div>
            </div>

            {(ret.items ?? []).map((item, index) => (
              <div
                key={item.orderItemId ?? index}
                className={cn(
                  "flex min-w-0 items-center",
                  index > 0 && "border-t border-line",
                )}
              >
                <div className="h-[75px] w-[75px] shrink-0 p-[5px]">
                  <div className="relative h-full w-full">
                    <Image
                      src={returnImageSrc(item.imageUrl)}
                      alt={item.name || "Product"}
                      fill
                      sizes="65px"
                      className="object-contain"
                    />
                  </div>
                </div>
                <p className="m-0 min-w-0 flex-1 px-[11px] py-[11px] text-[14px] leading-[21px] wrap-break-word">
                  Returning {item.quantity} ×{" "}
                  {/* The product's page, else this return's own page */}
                  <Link
                    href={
                      item.productUrl ||
                      pathHref("/my-account/returns/", ret.id)
                    }
                    className="underline hover:text-confirmation"
                  >
                    {item.name}
                  </Link>
                </p>
              </div>
            ))}

            {ret.comments && (
              <div className="border-t border-line p-[11px]">
                <span className="block text-[13px] leading-[15.6px]">
                  Your Comments
                </span>
                <p className="m-0 text-[14px] leading-[21px] whitespace-pre-line wrap-break-word">
                  {ret.comments}
                </p>
              </div>
            )}
          </li>
        ))}
      </ul>

      {meta && meta.lastPage > 1 && (
        <nav
          aria-label="Returns pages"
          className="flex items-center justify-center gap-[14px] text-[14px] text-text-secondary mt-[7px]"
        >
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={loading || meta.currentPage <= 1}
            className="underline disabled:no-underline disabled:text-text-disabled"
          >
            Previous
          </button>
          <span>
            Page {meta.currentPage} of {meta.lastPage}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(meta.lastPage, p + 1))}
            disabled={loading || meta.currentPage >= meta.lastPage}
            className="underline disabled:no-underline disabled:text-text-disabled"
          >
            Next
          </button>
        </nav>
      )}
    </div>
  );
};

export default ReturnOrder;
