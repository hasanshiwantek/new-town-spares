import type { getProductInfo } from "@/utils/product";
import { cn } from "@/lib/utils";
import ProductPrice from "./ProductPrice";

type ProductInfo = ReturnType<typeof getProductInfo>;

export const SaleBadge = ({ className }: { className?: string }) => (
  <span
    className={cn(
      "bg-confirmation px-2 py-[2px] text-[12px] leading-[18px] font-medium text-text-on-brand",
      className,
    )}
  >
    SALE
  </span>
);

// The price lines of a card or the product page: MSRP, the price before the
// sale, the price charged and what is saved.
const PriceSummary = ({
  info,
  showSavings = true,
  className,
}: {
  info: Pick<
    ProductInfo,
    "price" | "msrp" | "hasMsrp" | "isOnSale" | "wasPrice" | "savings"
  > & { maxPrice?: number };
  showSavings?: boolean;
  className?: string;
}) => {
  const { price, maxPrice, msrp, hasMsrp, isOnSale, wasPrice, savings } = info;
  const line = "text-[15px] leading-[21px] text-text-secondary";
  const amount = "text-[15px]! text-text-secondary";

  return (
    <div className={cn("flex flex-col items-start", className)}>
      {hasMsrp && (
        <p className={line}>
          {isOnSale ? "MSRP" : "Price"}:{" "}
          <ProductPrice price={msrp} inline className={amount} />
        </p>
      )}
      {isOnSale && wasPrice > 0 && (
        <p className={line}>
          Was:{" "}
          <s>
            <ProductPrice price={wasPrice} inline className={amount} />
          </s>
        </p>
      )}
      {price > 0 && (
        <p className="text-[20px] leading-[24px] font-light text-confirmation">
          <ProductPrice
            price={price}
            inline
            className="text-[20px]! font-light text-confirmation"
          />
          {!!maxPrice && maxPrice > price && (
            <>
              {" - "}
              <ProductPrice
                price={maxPrice}
                inline
                className="text-[20px]! font-light text-confirmation"
              />
            </>
          )}
        </p>
      )}
      {showSavings && savings > 0 && (
        <p className="text-[15px] leading-[21px] text-danger-deep">
          You save{" "}
          <ProductPrice
            price={savings}
            inline
            className="text-[15px]! text-danger-deep"
          />
        </p>
      )}
    </div>
  );
};

export default PriceSummary;
