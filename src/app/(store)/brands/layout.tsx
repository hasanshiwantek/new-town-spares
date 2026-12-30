import type { Metadata } from "next";

// The page itself is a client component, which can't export metadata
export const metadata: Metadata = {
  title: "All Brands",
  description:
    "Shop computer parts and accessories by brand at New Town Spares.",
  alternates: { canonical: "/brands" },
};

export default function BrandsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
