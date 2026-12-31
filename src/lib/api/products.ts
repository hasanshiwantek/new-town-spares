import type { ListingFilter } from "@/app/components/Filters/FilterPanel";
import { apiFetch } from "@/lib/apiFetch";
import { removeTrailingSlash } from "../utils";
import { webPagePath } from "./webPagePath";
import { HttpStatusEnum } from "@/const/httpStatus";
import { REGEX } from "@/const/regex";

export const fetchProducts = async () => {
  try {
    const res = await apiFetch("web/products/products", {
      next: { revalidate: 10 }, // ✅ revalidate every 10 seconds
    });

    if (!res.ok) throw new Error("Failed to fetch products");
    const data = await res.json();
    return data?.data || [];
  } catch (error) {
    throw new Error("Failed to load products");
  }
};

// The products picked in the dashboard, or automatic ones when none are
// picked by hand, in the order to show them
export const fetchRelatedProducts = async (productId: number | string) => {
  try {
    const res = await apiFetch(
      `web/products/related-products?productId=${productId}`,
      { next: { revalidate: 10 } },
    );

    if (!res.ok) return [];
    const data = await res.json();
    return data?.data || [];
  } catch (error) {
    return []; // related products are non-critical
  }
};

// Get single product by slug (always fresh)
export const fetchProductBySlugAndUrl = async (slug?: string) => {
  if (!slug) return;
  try {
    const removeTrailingPath = removeTrailingSlash(slug);
    const canonicalHtmlPath = removeTrailingPath.replace(
      REGEX.PATH_FILE_EXTENSION,
      ".html",
    );
    const paths = [removeTrailingPath];
    if (canonicalHtmlPath !== removeTrailingPath) {
      paths.push(canonicalHtmlPath);
    }

    for (const path of paths) {
      const res = await apiFetch(`web/products/get-product-by-url${path}`, {
        cache: "no-store",
      });

      if (!res?.ok) continue;

      const data = await res.json();
      if (data?.data) return data?.data;
    }

    return null;
  } catch (err) {
    return null; // always return null, not throw
  }
};
export const fetchProductBySlug = async (slug: string) => {
  try {
    const res = await apiFetch(`web/products/get-product/${slug}`, {
      cache: "no-store",
    });

    if (!res.ok) {
      return null;
    }

    const data = await res.json();
    if (!data?.data) {
      console.warn(`⚠️ No product found for slug: ${slug}`);
      return null;
    }

    return data.data;
  } catch (err) {
    return null; // always return null, not throw
  }
};

// The price range of the filter panel, as each endpoint names it
const PRICE_PARAMS: Record<string, { search: string; list: string }> = {
  "filters[price][min]": { search: "price_from", list: "minPrice" },
  "filters[price][max]": { search: "price_to", list: "maxPrice" },
};

// The products of a category, a brand or the whole store. `web/search` also
// returns sale prices, options and the dashboard's filters; the older endpoint
// is only for lookups that don't need them (`basic`), as it's faster.
export async function fetchFilteredProducts(filters: {
  page?: number;
  pageSize?: number;
  // With their subcategories: `web/search` leaves deeper ones out
  categoryIds?: number[];
  brandId?: number[];
  selected?: [name: string, value: string][];
  sortBy?: string;
  // Only the products' basic fields are needed
  basic?: boolean;
}) {
  const isSearch = !filters.basic;
  const params = new URLSearchParams();
  const set = (name: string, value?: { toString(): string }) =>
    value && params.set(name, value.toString());

  set("page", filters.page);
  set(isSearch ? "perPage" : "pageSize", filters.pageSize);
  set(
    isSearch ? "categories" : "categoryIds",
    filters.categoryIds?.join(","),
  );
  set(isSearch ? "brands" : "brandId", filters.brandId);
  set("sortBy", filters.sortBy);
  filters.selected?.forEach(([name, value]) => {
    // Ignored while filtering is off in the dashboard; the price's own
    // parameter always works
    if (isSearch) params.append(name, value);
    const price = PRICE_PARAMS[name];
    if (price) params.set(isSearch ? price.search : price.list, value);
  });

  const path = isSearch ? "web/search" : "web/categories/category-filter";
  const res = await apiFetch(`${path}?${params.toString()}`, {
    cache: "no-store", // or "no-cache" for fresh data
  });

  if (!res.ok) {
    throw new Error("Failed to fetch filtered products");
  }

  const { data, pagination } = await res.json();
  const products: any[] = (isSearch ? data?.products?.items : data) ?? [];
  return {
    products,
    pagination: (isSearch ? data?.products?.pagination : pagination) ?? null,
    // Set up in the dashboard (Products > Filtering); empty while it's off
    filters: ((isSearch && data?.filteringEnabled && data.filters) ||
      []) as ListingFilter[],
  };
}

// null: no such post
export const getBlogByIdServer = async (id: string) => {
  try {
    const res = await apiFetch(`web/blogs/blog-posts/${id}`, {
      next: { revalidate: 3600 }, // Example: revalidate every hour
    });

    if (res.status === HttpStatusEnum.NOT_FOUND) return null;
    if (!res.ok) {
      throw new Error("Failed to fetch blog with id");
    }

    const data = await res.json();
    return data?.data || [];
  } catch (error) {
    throw new Error("Failed to load blog post");
  }
};
// All web pages (first 100), always fresh.
export const fetchAllWebPages = async (): Promise<any[]> => {
  const res = await apiFetch("web/webpages/web-pages?page=1&perPage=100", {
    cache: "no-store",
  });

  if (!res.ok) throw new Error("Failed to fetch web pages");

  const data = await res.json();
  return data?.data || [];
};

export type WebPageResult = {
  // Only pageName and pageUrl when requiresLogin
  page: any;
  requiresLogin: boolean;
};

// One web page by its URL; null: hidden or no such page. `token` is the signed-in
// customer's, needed for "Restrict to customers only" pages.
export const fetchWebPage = async (
  pathname: string,
  token: string | null = null,
): Promise<WebPageResult | null> => {
  const res = await apiFetch(`web/${webPagePath(pathname)}`, {
    cache: "no-store",
    token,
  });
  if (res.status === HttpStatusEnum.NOT_FOUND) return null;

  const data = await res.json().catch(() => null);
  const requiresLogin =
    res.status === HttpStatusEnum.FORBIDDEN && !!data?.requiresLogin;
  if (!res.ok && !requiresLogin) throw new Error("Failed to fetch web page");

  return data?.data ? { page: data.data, requiresLogin } : null;
};
