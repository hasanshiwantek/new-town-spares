"use client";
import { cn, formatStoreDate } from "@/lib/utils";
import {
  formatOrderAmount,
  Refund,
  refundItemLabel,
  refundMethodsLabel,
} from "@/lib/api/returns";

interface RefundListProps {
  refunds: Refund[];
  currencyCode: string;
  currencySymbol?: string | null;
}

/** Each refund: date, amount, method(s) and what was refunded */
const RefundList = ({
  refunds,
  currencyCode,
  currencySymbol,
}: RefundListProps) => {
  const format = (amount: number) =>
    formatOrderAmount(amount, currencyCode, currencySymbol);

  return (
    <ul className="list-none p-0 m-0">
      {refunds.map((refund, index) => {
        const declined = (refund.payments ?? []).filter((p) => p.isDeclined);
        return (
          <li
            key={refund.id}
            className={cn(
              "p-[21px] text-[14px] leading-[21px] text-text-secondary",
              index !== refunds.length - 1 && "border-b border-line",
            )}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-[21px] gap-y-[5px]">
              <span>
                {formatStoreDate(
                  refund.createdAtFormatted,
                  refund.createdAtIso || refund.createdAt,
                )}
              </span>
              <span className="font-semibold">
                {format(refund.totalAmount)}
              </span>
            </div>
            <dl className="mt-[7px] grid grid-cols-[max-content_minmax(0,1fr)] gap-x-[11px] gap-y-[3px] text-[13px] leading-[19.5px]">
              <dt className="text-text-subtle">Method</dt>
              <dd className="m-0 wrap-break-word">
                {refundMethodsLabel(refund)}
              </dd>
              {refund.items?.length > 0 && (
                <>
                  <dt className="text-text-subtle">Refunded</dt>
                  <dd className="m-0">
                    <ul className="list-none p-0 m-0">
                      {refund.items.map((item, i) => (
                        <li key={`${item.itemType}-${item.itemId ?? i}`}>
                          {refundItemLabel(item)}
                          {" – "}
                          {format(item.requestedAmount)}
                        </li>
                      ))}
                    </ul>
                  </dd>
                </>
              )}
              {refund.reason && (
                <>
                  <dt className="text-text-subtle">Reason</dt>
                  <dd className="m-0 wrap-break-word">{refund.reason}</dd>
                </>
              )}
            </dl>
            {declined.length > 0 && (
              <p className="mt-[7px] text-[13px] text-confirmation">
                {declined
                  .map(
                    (p) =>
                      `${p.providerDescription || p.providerId}: ${p.declinedMessage || "declined"}`,
                  )
                  .join(" ")}
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
};

export default RefundList;
