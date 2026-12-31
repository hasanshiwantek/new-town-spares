"use client";
import { useAppDispatch } from "@/hooks/useReduxHooks";
import type { useListingParams } from "@/hooks/useListingParams";
import { readSearchFilters } from "@/lib/searchUrl";
import { advancedSearch } from "@/redux/slices/advanceSearchSlice";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import ProductList from "./ProductList";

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
    const { search_subcategories, ...search } = readSearchFilters(searchParams);
    Object.entries(search).forEach(([name, value]) => {
      if (value) params.set(name, value);
    });
    // Means something only with categories picked
    if (search.categories)
      params.set("search_subcategories", String(search_subcategories));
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
