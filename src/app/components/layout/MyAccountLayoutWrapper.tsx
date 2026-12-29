// app/my-account/MyAccountTabs.tsx
"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAppDispatch, useAppSelector } from "@/hooks/useReduxHooks";
import { useStoreCredit } from "@/hooks/useStoreCredit";
import { fetchCustomerMessages } from "@/redux/slices/OrderMessage";
import { RootState } from "@/redux/store";

const MyAccountTabs = () => {
  const pathname = usePathname();
  const dispatch = useAppDispatch();
  const storeCredit = useStoreCredit();

  // Live shows the message count on the Messages tab (e.g. "Messages (2)").
  const { messages, pagination } = useAppSelector(
    (state: RootState) => state.customerMessage,
  );
  const messagesCount = pagination?.total ?? messages?.length ?? 0;

  useEffect(() => {
    dispatch(fetchCustomerMessages({ page: 1, pageSize: 100 }));
  }, [dispatch]);

  const tabs = [
    { name: "Orders", href: "/my-account/orders" },
    { name: "Returns", href: "/my-account/returns" },
    { name: "Messages", href: "/my-account/messages" },
    { name: "Addresses", href: "/my-account/addresses" },
    { name: "Recently Viewed", href: "/my-account/recently-viewed" },
    { name: "Account Settings", href: "/my-account/account-settings" },
  ];

  const getActiveTab = () => {
    const currentTab = tabs.find((tab) => pathname.startsWith(tab.href));
    return currentTab?.name || "Your Account";
  };

  // On an order detail route (/my-account/orders/<id>) live shows the order
  // number as the page heading instead of the "Orders" tab name.
  const orderDetailMatch = pathname.match(/^\/my-account\/orders\/([^/]+)/);
  // Same for a return's detail (/my-account/returns/<id>)
  const returnDetailMatch = pathname.match(/^\/my-account\/returns\/([^/]+)/);
  const pageHeading = orderDetailMatch
    ? `Order #${decodeURIComponent(orderDetailMatch[1])}`
    : returnDetailMatch
      ? `Return #${decodeURIComponent(returnDetailMatch[1])}`
      : getActiveTab();

  return (
    <div>
      {/* Breadcrumb */}
      <nav
        aria-label="breadcrumb"
        className="hidden min-[551px]:block text-[13px] leading-[19.5px] text-text-secondary mb-[21px]"
      >
        <Link href="/" className="underline">Home</Link>
        <span className="mx-[7px] text-text-secondary" aria-hidden="true">/{" "}</span>
        <Link href="/my-account/orders" className="underline">Your Account</Link>
        <span className="mx-[7px] text-text-secondary" aria-hidden="true">/{" "}</span>
        <span>{getActiveTab()}</span>
      </nav>

      {/* Heading */}
      <h1 className="text-[28px] leading-[33.6px] font-normal text-text-secondary text-center my-[26.25px]">
        {pageHeading}
      </h1>

      {storeCredit && (
        <p className="max-w-[800px] mx-auto mb-[26.25px] border border-line bg-card-bg px-[21px] py-[11px] text-center text-[14px] leading-[21px] text-text-secondary">
          You have <strong>{storeCredit.amount}</strong> in store credit
        </p>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-x-[21px] gap-y-[8px] mb-[42px] justify-center">
        {tabs.map((tab) => {
          const isActive = pathname.startsWith(tab.href);
          return (
            <Link
              key={tab.name}
              href={tab.href}
              className={`text-[14px] font-semibold underline transition-colors duration-200
        ${isActive ? "text-text-muted-dark" : "text-confirmation"}`}
            >
              {tab.name === "Messages"
                ? `Messages (${messagesCount})`
                : tab.name}
            </Link>
          );
        })}
      </div>
    </div>
  );
};

export default MyAccountTabs;
