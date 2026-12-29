"use client";
import { useStoreCredit } from "@/hooks/useStoreCredit";
import { cn } from "@/lib/utils";
import Link from "next/link";

const StoreCreditBalance = ({ className }: { className?: string }) => {
  const credit = useStoreCredit();
  if (!credit) return null;
  return (
    <Link
      href="/my-account/orders"
      className={cn(
        "whitespace-nowrap uppercase text-text-secondary hover:text-confirmation",
        className,
      )}
    >
      {credit.amount} {credit.currency} Store Credit
    </Link>
  );
};

export default StoreCreditBalance;
