// Category, brand and product lists keep the page and the "Show" size in the
// URL, so a page can be bookmarked, shared, crawled and reached with Back.

export const DEFAULT_PAGE_SIZE = 12; // one of PAGE_SIZES, like the API's default
export const PAGE_SIZES = [12, 24, 36, 48, 96];

export type ListingPaging = { page: number; pageSize: number };

// ?page=abc, ?page=-1 → 1
export const readPage = (value: unknown): number => {
  const page = Number(value);
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
};

export const readPaging = (params: {
  get: (name: string) => string | null;
}): ListingPaging => {
  const pageSize = Number(params.get("pageSize"));
  return {
    page: readPage(params.get("page")),
    pageSize: PAGE_SIZES.includes(pageSize) ? pageSize : DEFAULT_PAGE_SIZE,
  };
};

// Page 1 and the default size stay out of the URL; other params are kept
export const listingUrl = (
  pathname: string,
  search: string,
  { page, pageSize }: ListingPaging,
): string => {
  const params = new URLSearchParams(search);
  params.delete("page");
  params.delete("pageSize");
  if (page > 1) params.set("page", String(page));
  if (pageSize !== DEFAULT_PAGE_SIZE) params.set("pageSize", String(pageSize));
  // "grid-active", not "grid-active="
  const query = params.toString().replace(/=(?=&|$)/g, "");
  return query ? `${pathname}?${query}` : pathname;
};

// Each page is its own page for search engines, whatever its size or view
export const canonicalListingUrl = (url: string, page: unknown): string =>
  readPage(page) > 1 ? `${url}?page=${readPage(page)}` : url;
