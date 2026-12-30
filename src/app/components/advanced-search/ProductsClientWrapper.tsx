"use client";
import { useAppDispatch } from "@/hooks/useReduxHooks";
import type { useListingParams } from "@/hooks/useListingParams";
import { advancedSearch } from "@/redux/slices/advanceSearchSlice";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import ProductList from "./ProductList";

// What the search form and the header search put in the URL (/search?q=lamp),
// named as `web/search` expects it
export const SEARCH_FIELDS = [
  "q",
  "categories",
  "brands",
  "price_from",
  "price_to",
  "featured",
  "free_shipping",
  "search_subcategories",
];

export default function ProductsClientWrapper({
  listing,
  setListing,
  selected,
}: Pick<
  ReturnType<typeof useListingParams>,
  "listing" | "setListing" | "selected"
>) {
  const dispatch = useAppDispatch();
  const searchParams = useSearchParams();
  const [products, setProducts] = useState<any[]>([]);
  const [pagination, setPagination] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const request = useMemo(() => {
    const params = new URLSearchParams();
    for (const name of SEARCH_FIELDS) {
      const value = searchParams.get(name);
      if (value && value !== "false") params.set(name, value);
    }
    params.set("perPage", String(listing.pageSize));
    params.set("page", String(listing.page));
    if (listing.sortBy) params.set("sortBy", listing.sortBy);
    selected.forEach(([name, value]) => params.append(name, value));
    return params.toString();
  }, [searchParams, listing, selected]);

  useEffect(() => {
    // A newer search replaces this one: its late answer must not win
    let current = true;
    setIsLoading(true);
    setError(null);
    dispatch(advancedSearch(request))
      .unwrap()
      .then((res) => {
        if (!current) return;
        const found = res?.data?.products;
        setProducts(found?.items ?? []);
        setPagination(found?.pagination ?? null);
      })
      .catch(() => current && setError("Failed to load products"))
      .finally(() => current && setIsLoading(false));
    return () => {
      current = false;
    };
  }, [dispatch, request]);

  if (!isLoading && !error && !products.length) return null;

  return (
    <div className="w-full  mx-auto lg:px-6 xl:px-0">
      <div className="py-6">
        <ProductList
          filters={listing}
          setFilters={setListing}
          products={products}
          pagination={pagination}
          isLoading={isLoading}
          error={error}
          filterMeta={{}}
        />
      </div>
    </div>
  );
}
