// The search results page keeps the whole search in its URL, so it can be
// bookmarked, shared and reached with Back/Forward.

export const SEARCH_PATH = "/advanced-search";

export type SearchFilters = {
  q: string;
  categories: string; // ids, comma separated
  brands: string;
  price_from: string;
  price_to: string;
  featured: string;
  free_shipping: string;
  search_subcategories: boolean; // on unless the URL says false
};

const TEXT_FILTERS = [
  "categories",
  "brands",
  "price_from",
  "price_to",
  "featured",
  "free_shipping",
] as const;

// e.g. /advanced-search?search_query=processor&brands=12
export const searchUrl = (filters: Partial<SearchFilters>) => {
  const params = new URLSearchParams();
  const q = filters.q?.trim();
  if (q) params.set("search_query", q);
  TEXT_FILTERS.forEach((name) => {
    if (filters[name]) params.set(name, filters[name]);
  });
  if (filters.search_subcategories === false)
    params.set("search_subcategories", "false");
  const query = params.toString();
  return query ? `${SEARCH_PATH}?${query}` : SEARCH_PATH;
};

export const readSearchFilters = (params: {
  get: (name: string) => string | null;
}): SearchFilters => {
  const text = (name: string) => params.get(name)?.trim() ?? "";
  return {
    // `q`: the name older links used
    q: text("search_query") || text("q"),
    categories: text("categories"),
    brands: text("brands"),
    price_from: text("price_from"),
    price_to: text("price_to"),
    featured: text("featured"),
    free_shipping: text("free_shipping"),
    search_subcategories: params.get("search_subcategories") !== "false",
  };
};
