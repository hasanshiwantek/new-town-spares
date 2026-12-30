"use client";
import { cn, formatStoreDate } from "@/lib/utils";
import {
  apiErrorMessage,
  fetchReturn,
  formatOrderAmount,
  ReturnRequest,
  returnImageSrc,
} from "@/lib/api/returns";
import { pathHref } from "@/utils/href";
import Image from "next/image";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import RefundList from "./RefundList";
import { ReturnStatusBadge, returnTotal } from "./ReturnOrder";

/** A return's detail: GET web/returns/{id} */
const ReturnDetail = () => {
  const params = useParams();
  const id = params?.id as string;
  const [ret, setRet] = useState<ReturnRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchReturn(id)
      .then((data) => {
        if (!cancelled) setRet(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(apiErrorMessage(err, "Failed to load the return request."));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="py-6 max-w-full mx-auto flex items-center justify-center min-h-[300px]">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-4 border-b-confirmation border-skeleton mb-4"></div>
          <p className="text-text-subtle">Loading return...</p>
        </div>
      </div>
    );
  }

  if (error || !ret) {
    return (
      <div className="max-w-[800px] mx-auto">
        <div className="border border-line p-6 text-center text-confirmation">
          {error || "Return request not found."}
        </div>
        <p className="mt-[14px] text-center text-[14px]">
          <Link href="/my-account/returns" className="underline">
            Back to your returns
          </Link>
        </p>
      </div>
    );
  }

  const format = (amount: number) =>
    formatOrderAmount(amount, ret.currencyCode, ret.currencySymbol);
  const refunded = (ret.refunds ?? []).reduce(
    (sum, refund) => sum + (Number(refund.totalAmount) || 0),
    0,
  );
  const dtClass = "text-text-subtle";

  return (
    <div className="max-w-[800px] mx-auto text-text-secondary">
      {/* Summary */}
      <section className="bg-card-bg border border-line p-[21px] mb-[21px]">
        <div className="flex items-start justify-between gap-3 mb-[14px]">
          <h5 className="text-[15px] leading-[18px]">
            Return for{" "}
            <Link
              href={pathHref("/my-account/orders/", ret.orderNumber)}
              className="underline hover:text-confirmation"
            >
              Order #{ret.orderNumber}
            </Link>
          </h5>
          <ReturnStatusBadge status={ret.status} />
        </div>
        <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-[14px] gap-y-[5px] text-[14px] leading-[21px]">
          <dt className={dtClass}>Return requested</dt>
          <dd className="m-0">
            {formatStoreDate(
              ret.createdAtFormatted,
              ret.createdAtIso || ret.createdAt,
            )}
          </dd>
          <dt className={dtClass}>Return reason</dt>
          <dd className="m-0 break-words">{ret.reason || "-"}</dd>
          <dt className={dtClass}>Return action</dt>
          <dd className="m-0 break-words">{ret.returnAction || "-"}</dd>
          <dt className={dtClass}>Your comments</dt>
          <dd className="m-0 break-words whitespace-pre-line">
            {ret.comments || "No comments"}
          </dd>
          {refunded > 0 && (
            <>
              <dt className={dtClass}>Refunded</dt>
              <dd className="m-0 font-semibold">{format(refunded)}</dd>
            </>
          )}
        </dl>
      </section>

      {/* Items */}
      <section className="bg-card-bg border border-line mb-[21px]">
        <div className="p-[21px] border-b border-line flex justify-between gap-[11px] text-[15px] leading-[18px]">
          <h5>Items to return</h5>
          <span>{format(returnTotal(ret))}</span>
        </div>
        {(ret.items ?? []).map((item, index, list) => (
          <div
            key={item.orderItemId}
            className={cn(
              "flex items-center gap-[14px] p-[14px]",
              index !== list.length - 1 && "border-b border-line",
            )}
          >
            <div className="relative w-[75px] h-[63px] shrink-0">
              <Image
                src={returnImageSrc(item.imageUrl)}
                alt={item.name}
                fill
                sizes="75px"
                className="object-contain"
              />
            </div>
            <div className="flex-1 min-w-0 text-[14px] leading-[21px]">
              <p className="break-words">
                {item.quantity} × {item.sku ? `${item.sku} - ` : ""}
                {item.name}
              </p>
              <p className="text-[13px] text-text-subtle">
                {format(item.unitPrice)} each
                {item.refundedQuantity > 0 &&
                  ` · ${item.refundedQuantity} refunded`}
              </p>
            </div>
            <span className="text-[14px] text-confirmation shrink-0">
              {format(item.unitPrice * item.quantity)}
            </span>
          </div>
        ))}
      </section>

      {/* Refunds made for this return */}
      {ret.refunds?.length > 0 && (
        <section className="bg-card-bg border border-line mb-[21px]">
          <h5 className="p-[21px] border-b border-line text-[15px] leading-[18px]">
            Refunds
          </h5>
          <RefundList
            refunds={ret.refunds}
            currencyCode={ret.currencyCode}
            currencySymbol={ret.currencySymbol}
          />
        </section>
      )}

      <p className="text-center text-[14px]">
        <Link href="/my-account/returns" className="underline">
          Back to your returns
        </Link>
      </p>
    </div>
  );
};

export default ReturnDetail;
