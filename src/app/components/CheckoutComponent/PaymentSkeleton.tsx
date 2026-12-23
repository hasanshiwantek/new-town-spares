"use client";

// Placeholder rows shaped like the payment step's method rows (bordered row,
// radio, icon, label) while the methods or Stripe's card form load
const PaymentSkeleton = ({
  rows = 2,
  label = "Loading payment methods",
}: {
  rows?: number;
  label?: string;
}) => (
  <div role="status" aria-label={label} className="space-y-3 animate-pulse">
    {Array.from({ length: rows }, (_, i) => (
      <div
        key={i}
        className="flex items-center gap-[18px] rounded-[10px] border border-border-muted bg-white px-[22px] py-5"
      >
        <div className="h-[26px] w-[26px] shrink-0 rounded-full bg-gray-200" />
        <div className="h-4 w-6 shrink-0 rounded bg-gray-200" />
        <div className={`h-4 rounded bg-gray-200 ${i % 2 ? "w-36" : "w-24"}`} />
      </div>
    ))}
  </div>
);

export default PaymentSkeleton;
