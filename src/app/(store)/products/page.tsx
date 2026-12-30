// app/products/page.tsx
import type { Metadata } from "next";
import ProductsPageContent from "@/app/components/Product/ProductsPageContent";

export const metadata: Metadata = {
  title: "All Products",
  description:
    "Browse all computer parts, processors, motherboards, memory and accessories at New Town Spares.",
  alternates: { canonical: "/products" },
};

export default function ProductsPage() {
  return <ProductsPageContent />;
}
