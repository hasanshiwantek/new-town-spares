import { DateTimeFormat } from "@/const/appConstants";
import { clsx, type ClassValue } from "clsx";
import dayjs from "dayjs";
import advancedFormat from "dayjs/plugin/advancedFormat";
import relativeTime from "dayjs/plugin/relativeTime";
import utc from "dayjs/plugin/utc";
import { twMerge } from "tailwind-merge";
// Extend dayjs with the advancedFormat plugin to support 'Do'
dayjs.extend(advancedFormat);
dayjs.extend(relativeTime);
dayjs.extend(utc);

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getMinQty(product: any): number {
  return Math.max(1, Number(product?.minPurchaseQuantity) || 1);
}

export function clampQty(value: unknown, product: any): number {
  const min = getMinQty(product);
  const max = Number(product?.maxPurchaseQuantity) || Infinity;
  const parsed = parseInt(String(value), 10);
  const qty = isNaN(parsed) ? min : Math.max(parsed, min);
  return Math.max(min, Math.min(qty, max));
}

export function getQtyError(value: unknown, product: any): string | null {
  const parsed = parseInt(String(value), 10);
  const min = getMinQty(product);
  const max = Number(product?.maxPurchaseQuantity) || Infinity;
  if (isNaN(parsed) || parsed < min) {
    return `Minimum purchase quantity for this product is ${min}.`;
  }
  if (parsed > max) {
    return `Maximum purchase quantity for this product is ${max}.`;
  }
  return null;
}

export function isAvailableForSale(status: string, price: string | number) {
  const availableForSale = status == "available" && Number(price) > 0;
  return availableForSale;
}

export const replaceNullWithPlaceholder = (
  value: any,
  fallback: string | number = "N/A",
) => {
  if (isEmpty(value)) {
    return fallback;
  }

  return value;
};

export function isEmpty(val: unknown): boolean {
  if (val == null || val === "") return true; // Handles null and undefined
  if (typeof val === "boolean" || typeof val === "number") return false;

  // Type narrowing for objects/collections
  if (typeof val === "object" || typeof val === "function") {
    // Check for Map, Set, or custom collections with .size
    if ("size" in val && typeof (val as { size: unknown }).size === "number") {
      return (val as { size: number }).size === 0;
    }
    // Check for Array, String, or array-likes with .length
    if (
      "length" in val &&
      typeof (val as { length: unknown }).length === "number"
    ) {
      return (val as { length: number }).length === 0;
    }
    // Plain objects
    return Object.keys(val).length === 0;
  }

  return false;
}

export function getCategorySlugFromPath(pathname: string): string {
  return pathname?.slice(1);
}

export function findCategoryBySlug(
  categories: any[] | null | undefined,
  slug: string,
): any | undefined {
  for (const category of categories ?? []) {
    if (removeTrailingSlash(category.slug) === removeTrailingSlash(slug))
      return category;

    const found = findCategoryBySlug(category.subcategories, slug);
    if (found) return found;
  }

  return undefined;
}

export const findCategoryPath = (
  categories: any[],
  targetId: number,
  path: any[] = [],
): any[] | null => {
  for (const cat of categories ?? []) {
    const currentPath = [
      ...path,
      {
        id: cat.id,
        name: cat.name,
        slug: cat.slug,
      },
    ];

    if (Number(cat.id) === Number(targetId)) {
      return currentPath;
    }

    if (cat.subcategories?.length) {
      const found = findCategoryPath(cat.subcategories, targetId, currentPath);

      if (found) return found;
    }
  }

  return null;
};

export function removeTrailingSlash(url: string): string {
  return url?.endsWith("/") ? url?.slice(0, -1) : url;
}

export const formatDateTime = (
  value?: string | number | Date | null,
  format: DateTimeFormat | string = DateTimeFormat.ORDINAL_DATE_TIME,
  fallback = "-",
  fromNow = false,
): string => {
  if (!value) return fallback;

  const date = dayjs(value);
  if (!date.isValid()) return fallback;
  if (fromNow) return date.fromNow();

  return date.format(format);
};
