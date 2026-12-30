import { getMaxQty, getMinQty, isAvailableForSale } from "@/lib/utils";
import { pathHref } from "@/utils/href";
import { isSellable, type ProductStock } from "@/utils/stock";

type ProductImage = {
  path?: string | null;
  isPrimary?: number | null;
  altText?: string | null;
};

// Bulk pricing: the price each from minQuantity up (no maxQuantity: no end)
export type PriceTier = {
  minQuantity: number;
  maxQuantity?: number | null;
  unitPrice: number | string;
};

// A choice the customer made, on a cart or order line
export type ProductOption = {
  name: string;
  value?: string | number | boolean | null;
  // Uploaded file: works for one hour
  fileUrl?: string | null;
};

// Alt text entered in the dashboard, else the product name
export const imageAltOf = (
  image: ProductImage | null | undefined,
  name?: string | null,
) => image?.altText?.trim() || name || "Product";

export type ProductInfoSource = ProductStock & {
  id?: number | string | null;
  // The variant chosen on the product page
  variantId?: number | string | null;
  name?: string | null;
  sku?: string | null;
  slug?: string | null;
  productUrl?: string | null;
  brand?: { name?: string | null; slug?: string | null } | null;
  // API products send an array; cart/wishlist items may send one image or a plain path
  image?: ProductImage[] | ProductImage | string | null;
  categories?:
    | { id?: number | string; name?: string; slug?: string | null }[]
    | null;
  price?: number | string | null;
  // What is charged (sale and price list included); `price` is the list price
  calculatedPrice?: number | string | null;
  isOnSale?: boolean | null;
  wasPrice?: number | string | null;
  priceTiers?: PriceTier[] | null;
  // Something has to be chosen on the product page first
  hasOptions?: boolean | null;
  priceRange?: { min?: number | string; max?: number | string } | null;
  releaseDate?: string | null;
  preOrderMessage?: string | null;
  msrp?: number | string | null;
  retailPrice?: number | string | null;
  costPrice?: number | string | null;
  callForPricingLabel?: string | null;
  callForPricingPhone?: string | null;
  purchasabilityStatus?: string | null;
  allowPurchase?: boolean | number | null;
  minPurchaseQuantity?: number | string | null;
  maxPurchaseQuantity?: number | string | null;
  quantity?: number | string | null;
};

export function getProductInfo(product?: ProductInfoSource | null) {
  // identity
  const id = product?.id ?? undefined;
  const productName = product?.name || "Unnamed Product";
  const sku = product?.sku || "";
  const skuUrl = `/${sku}`;
  const productUrl =
    product?.productUrl || (product?.slug ? `/${product.slug}` : "#");
  const categoryUrl = pathHref("/", product?.categories?.[0]?.slug);

  // brand
  const hasBrand = !!product?.brand?.name;
  const brandName = product?.brand?.name || "Unknown Brand";
  const brandSlug = product?.brand?.slug || undefined;
  const brandUrl = brandSlug ? `/brand/${brandSlug}` : undefined;

  // media (primary image first, then the rest in API order)
  const rawImage = product?.image;
  const imageList: ProductImage[] = Array.isArray(rawImage)
    ? rawImage
    : typeof rawImage === "string"
      ? [{ path: rawImage }]
      : rawImage
        ? [rawImage]
        : [];
  const primaryImage = imageList.find((img) => img?.isPrimary === 1);
  const shownImages = (
    primaryImage
      ? [primaryImage, ...imageList.filter((img) => img !== primaryImage)]
      : imageList
  ).filter((img) => !!img?.path);
  const images = shownImages.map((img) => img.path as string);
  const imageSrc = images[0] || "/default-product-image.svg";
  const imageAlt = imageAltOf(shownImages[0], productName);

  // pricing
  const hasOptions = !!product?.hasOptions;
  const range = hasOptions ? product?.priceRange : null;
  const price =
    Number(range?.min ?? product?.calculatedPrice ?? product?.price) || 0;
  // Above `price` only while the choices have different prices
  const maxPrice = Number(range?.max) || price;
  // The old price and MSRP belong to one item, so they say nothing about a
  // range of choices: no "Was" or "You save" until one is chosen
  const hasRange = maxPrice > price;
  const wasPrice = hasRange ? 0 : Number(product?.wasPrice) || 0;
  const isOnSale = !!product?.isOnSale && (hasRange || wasPrice > price);
  const priceTiers = product?.priceTiers ?? [];
  const msrp = Number(product?.msrp) || 0;
  const hasMsrp = msrp > 0;
  const retailPrice = Number(product?.retailPrice) || 0;
  const costPrice = Number(product?.costPrice) || 0;
  // Compared with the MSRP, else with the price before the sale
  const savings =
    price > 0 && !hasRange
      ? Math.max(0, Math.max(msrp, isOnSale ? wasPrice : 0) - price)
      : 0;
  const callForPricingLabel =
    product?.callForPricingLabel?.trim() || "CALL FOR PRICE";
  const callForPricingPhone =
    product?.callForPricingPhone?.trim() || undefined;
  // Not set on the product: callers use the store's phone (useContactInfo)
  const callForPricingTel = callForPricingPhone && `tel:${callForPricingPhone}`;

  // availability
  const availabilityText = product?.availabilityText || undefined;
  const isPreOrder = !!product?.isPreOrder;
  const availableForSale = isAvailableForSale(
    isPreOrder ? "available" : (product?.purchasabilityStatus ?? ""),
    price,
  );
  const isOutOfStock = !isSellable(product);
  const isPurchaseBlocked = !product?.allowPurchase;
  const disabledAddToCart = isOutOfStock || isPurchaseBlocked;

  // purchase limits
  const minQty = getMinQty(product);
  const max = getMaxQty(product);
  const maxQty = Number.isFinite(max) ? max : undefined;

  return {
    id,
    productName,
    sku,
    skuUrl,
    productUrl,
    categoryUrl,
    hasBrand,
    brandName,
    brandSlug,
    brandUrl,
    images,
    imageSrc,
    imageAlt,
    price,
    maxPrice,
    hasOptions,
    msrp,
    hasMsrp,
    wasPrice,
    isOnSale,
    priceTiers,
    isPreOrder,
    retailPrice,
    costPrice,
    savings,
    callForPricingLabel,
    callForPricingPhone,
    callForPricingTel,
    availabilityText,
    availableForSale,
    isOutOfStock,
    isPurchaseBlocked,
    disabledAddToCart,
    minQty,
    maxQty,
  };
}
