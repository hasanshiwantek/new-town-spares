import { cn } from "@/lib/utils";
import type { ProductOption } from "@/utils/product";
import PreOrderNote from "../Product/PreOrderNote";

const valueText = (value: ProductOption["value"]) =>
  typeof value === "boolean" ? (value ? "Yes" : "No") : String(value ?? "");

// Under a product's name in the cart, checkout and orders: what the customer
// chose, and the pre-order message.
const LineDetails = ({
  item,
  className,
}: {
  item?: any;
  className?: string;
}) => {
  const options: ProductOption[] = Array.isArray(item?.productOptions)
    ? item.productOptions
    : [];
  if (!options.length && !item?.isPreOrder) return null;

  const text = "text-[12px] leading-[18px] text-text-subtle wrap-break-word";
  return (
    <div className={cn("mt-1", className)}>
      {options.map((option, index) => (
        <p key={`${option.name}-${index}`} className={text}>
          {option.name}:{" "}
          {option.fileUrl ? (
            <a
              href={option.fileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              {valueText(option.value) || "File"}
            </a>
          ) : (
            valueText(option.value)
          )}
        </p>
      ))}
      <PreOrderNote product={item} className={text} />
    </div>
  );
};

export default LineDetails;
