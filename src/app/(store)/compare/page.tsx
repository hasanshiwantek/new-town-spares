import CompareProducts from "@/app/components/compare/CompareProducts";
import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Compare Products",
  // Every mix of products is its own URL: nothing for search engines here
  robots: { index: false, follow: true },
};

export default function ComparePage() {
  return (
    <Suspense>
      <CompareProducts />
    </Suspense>
  );
}
