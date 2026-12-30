import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";

export const PAGE_SIZES = [12, 24, 36, 48, 96];

// One chosen filter value, as it's sent to the API and kept in the URL:
// ["filters[option-6][]", "Red"] or ["filters[price][min]", "10"]
export type FilterParam = [name: string, value: string];

type Listing = {
  page: number;
  pageSize: number;
  // The API's value, e.g. "price ascending" (?sort=price-ascending)
  sortBy: string;
  // Narrows a brand page to one category (?category=12)
  categoryId?: number;
};

const FILTER_PREFIX = "filters[";

// Page, page size, sort and filters of a product list. The URL holds them, so
// a list can be refreshed, shared and walked through with Back.
export function useListingParams(defaultPageSize: number) {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const search = searchParams.toString();

  const { listing, selected } = useMemo(() => {
    const params = new URLSearchParams(search);
    const limit = Number(params.get("limit"));
    return {
      listing: {
        page: Math.max(1, Math.floor(Number(params.get("page"))) || 1),
        pageSize: PAGE_SIZES.includes(limit) ? limit : defaultPageSize,
        sortBy: (params.get("sort") ?? "").replace(/-/g, " "),
        categoryId: Number(params.get("category")) || undefined,
      },
      selected: [...params.entries()].filter(([name]) =>
        name.startsWith(FILTER_PREFIX),
      ),
    };
  }, [search, defaultPageSize]);

  // Not router.push: the server would load the whole page again, while only
  // the list changes. Next keeps useSearchParams in step with pushState.
  const push = useCallback(
    (params: URLSearchParams) => {
      const query = params.toString();
      if (query === search) return;
      window.history.pushState(null, "", query ? `${pathname}?${query}` : pathname);
    },
    [pathname, search],
  );

  const setListing = useCallback(
    (update: (previous: Listing) => Listing) => {
      const next = update(listing);
      const params = new URLSearchParams(search);
      const set = (name: string, value: string, isDefault: boolean) =>
        isDefault ? params.delete(name) : params.set(name, value);
      set("sort", next.sortBy.replace(/ /g, "-"), !next.sortBy);
      set("limit", String(next.pageSize), next.pageSize === defaultPageSize);
      set("category", String(next.categoryId), !next.categoryId);
      set("page", String(next.page), next.page <= 1);
      push(params);
    },
    [listing, search, defaultPageSize, push],
  );

  // Another selection is another list: back to its first page
  const setSelected = useCallback(
    (next: FilterParam[]) => {
      const params = new URLSearchParams(search);
      for (const name of [...params.keys()])
        if (name.startsWith(FILTER_PREFIX)) params.delete(name);
      params.delete("page");
      next.forEach(([name, value]) => params.append(name, value));
      push(params);
    },
    [search, push],
  );

  return { listing, setListing, selected, setSelected };
}
