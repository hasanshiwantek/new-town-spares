"use client";
import { useInventorySettings } from "@/hooks/useInventorySettings";
import { listingStockLines, type ProductStock } from "@/utils/stock";

// A product card's availability, out-of-stock or backorder text
const ListingStockText = ({
  product,
  className,
}: {
  product: ProductStock;
  className?: string;
}) => {
  const lines = listingStockLines(product, useInventorySettings());
  return (
    <div className={className}>
      {/* An empty line keeps the cards of a row aligned */}
      {lines.length ? lines.map((line) => <p key={line}>{line}</p>) : "\u00A0"}
    </div>
  );
};

export default ListingStockText;
