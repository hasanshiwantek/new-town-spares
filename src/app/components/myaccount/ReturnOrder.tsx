"use client";
import { cn } from "@/lib/utils";
import {
  apiErrorMessage,
  fetchMyReturns,
  formatOrderAmount,
  formatReturnDate,
  ReturnRequest,
  returnImageSrc,
  ReturnsPage,
} from "@/lib/api/returns";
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

export const returnItemCount = (ret: ReturnRequest) =>
  (ret.items ?? []).reduce((sum, item) => sum + (item.quantity || 0), 0);

export const ReturnStatusBadge = ({ status }: { status: string }) => (
  <span className="shrink-0 bg-status-badge text-text-on-brand font-bold text-[13px] leading-[15px] px-3 py-[6px] rounded">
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
            className="border border-line rounded-lg p-4 flex flex-col sm:flex-row gap-4 w-full bg-card-bg animate-pulse"
          >
            <div className="w-24 h-24 bg-skeleton rounded-md shrink-0 self-center sm:self-start"></div>
            <div className="flex-1 min-w-0">
              <div className="flex items-start justify-between gap-3">
                <div className="flex flex-col gap-2 flex-1">
                  <div className="h-5 bg-skeleton rounded w-1/3"></div>
                  <div className="h-4 bg-skeleton rounded w-1/2"></div>
                </div>
                <div className="h-7 w-20 bg-skeleton rounded shrink-0"></div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-4 gap-y-3 mt-3 pt-3 border-t border-line">
                {[...Array(3)].map((_, i) => (
                  <div key={i} className="flex flex-col gap-1">
                    <div className="h-3 bg-skeleton rounded w-1/2"></div>
                    <div className="h-4 bg-skeleton rounded w-3/4"></div>
                  </div>
                ))}
              </div>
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

  const labelClass = "text-[12px] leading-[16px] text-text-subtle";
  const valueClass = "text-[14px] leading-[21px] text-text-secondary break-words";

  return (
    <div
      className={cn(
        "flex flex-col gap-4 max-w-[800px] mx-auto",
        loading && "opacity-60",
      )}
    >
      {returns.map((ret) => {
        const count = returnItemCount(ret);
        const firstItem = ret.items?.[0];
        const refunded = (ret.refunds ?? []).reduce(
          (sum, refund) => sum + (Number(refund.totalAmount) || 0),
          0,
        );
        return (
          <div
            key={ret.id}
            className="border border-line rounded-lg p-4 flex flex-col sm:flex-row gap-4 w-full bg-card-bg"
          >
            <div className="w-24 h-24 relative shrink-0 self-center sm:self-start">
              <Image
                src={returnImageSrc(firstItem?.image)}
                alt={firstItem?.name || "Product Image"}
                fill
                sizes="96px"
                className="object-contain border border-line rounded-md"
              />
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[18px] leading-[24px] text-text-secondary">
                    <Link
                      href={pathHref("/my-account/returns/", ret.id)}
                      className="hover:text-confirmation"
                    >
                      Return #{ret.id}
                    </Link>
                    <span className="text-[14px] text-text-subtle">
                      {" "}
                      for{" "}
                      <Link
                        href={pathHref("/my-account/orders/", ret.orderNumber)}
                        className="underline text-confirmation"
                      >
                        Order #{ret.orderNumber}
                      </Link>
                    </span>
                  </p>
                  <p className="text-[14px] leading-[21px] text-text-secondary mt-1">
                    {count} item{count === 1 ? "" : "s"} totaling{" "}
                    {formatOrderAmount(
                      returnTotal(ret),
                      ret.currencyCode,
                      ret.currencySymbol,
                    )}
                  </p>
                </div>
                <ReturnStatusBadge status={ret.status} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-4 gap-y-3 mt-3 pt-3 border-t border-line">
                <div className="flex flex-col gap-1 min-w-0">
                  <span className={labelClass}>Return Requested</span>
                  <span className={valueClass}>
                    {formatReturnDate(ret.createdAtIso, ret.createdAt)}
                  </span>
                </div>
                <div className="flex flex-col gap-1 min-w-0">
                  <span className={labelClass}>Return Action</span>
                  <span className={valueClass}>{ret.returnAction || "-"}</span>
                </div>
                <div className="flex flex-col gap-1 min-w-0">
                  <span className={labelClass}>Return Reason</span>
                  <span className={valueClass}>{ret.reason || "-"}</span>
                </div>
                {refunded > 0 && (
                  <div className="flex flex-col gap-1 min-w-0">
                    <span className={labelClass}>Refunded</span>
                    <span className={valueClass}>
                      {formatOrderAmount(
                        refunded,
                        ret.currencyCode,
                        ret.currencySymbol,
                      )}
                    </span>
                  </div>
                )}
                <div className="flex flex-col gap-1 min-w-0 sm:col-span-3">
                  <span className={labelClass}>Your Comments</span>
                  <span className={valueClass}>
                    {ret.comments || "No comments"}
                  </span>
                </div>
              </div>

              <div className="mt-3 text-right">
                <Link
                  href={pathHref("/my-account/returns/", ret.id)}
                  className="text-[14px] underline hover:text-confirmation"
                >
                  View Return
                </Link>
              </div>
            </div>
          </div>
        );
      })}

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
