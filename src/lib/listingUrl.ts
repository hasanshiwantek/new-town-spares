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

export const readPaging = (
  params: URLSearchParams,
  defaultPageSize = DEFAULT_PAGE_SIZE,
): ListingPaging => {
  const limit = Number(params.get("limit"));
  return {
    page: readPage(params.get("page")),
    pageSize: PAGE_SIZES.includes(limit) ? limit : defaultPageSize,
  };
};

// Page 1 and the default size stay out of the URL
export const setPaging = (
  params: URLSearchParams,
  { page, pageSize }: ListingPaging,
  defaultPageSize = DEFAULT_PAGE_SIZE,
) => {
  params.delete("page");
  params.delete("limit");
  if (pageSize !== defaultPageSize) params.set("limit", String(pageSize));
  if (page > 1) params.set("page", String(page));
};

export const withQuery = (pathname: string, params: URLSearchParams) => {
  // "grid-active", not "grid-active="
  const query = params.toString().replace(/=(?=&|$)/g, "");
  return query ? `${pathname}?${query}` : pathname;
};

// The same list on another page; other params (sort, filters) are kept
export const listingUrl = (
  pathname: string,
  search: string,
  paging: ListingPaging,
): string => {
  const params = new URLSearchParams(search);
  setPaging(params, paging);
  return withQuery(pathname, params);
};

// Each page is its own page for search engines, whatever its size or view
export const canonicalListingUrl = (url: string, page: unknown): string =>
  readPage(page) > 1 ? `${url}?page=${readPage(page)}` : url;
