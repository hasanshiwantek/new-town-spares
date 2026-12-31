import { DateTimeFormat } from "@/const/appConstants";
import { cn, formatDateTime } from "@/lib/utils";

// Release date and message of a pre-order product. The backend has already put
// the date in the message (%%DATE%%), so it's shown apart only without one.
const PreOrderNote = ({
  product,
  className,
}: {
  product?: {
    isPreOrder?: boolean | null;
    releaseDate?: string | null;
    preOrderMessage?: string | null;
  } | null;
  className?: string;
}) => {
  if (!product?.isPreOrder) return null;
  const message = product.preOrderMessage?.trim();
  if (!message && !product.releaseDate) return null;
  return (
    <p
      className={cn(
        "text-[14px] leading-[21px] text-text-secondary wrap-break-word",
        className,
      )}
    >
      {message ||
        `Pre-order. Expected release date: ${formatDateTime(product.releaseDate, DateTimeFormat.ORDINAL_DATE)}`}
    </p>
  );
};

export default PreOrderNote;
