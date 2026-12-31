"use client";
import { fetchFilteredProducts } from "@/lib/api/products";
import { listingUrl, readPaging } from "@/lib/listingUrl";
import {
  findCategoryBySlug,
  findCategoryPath,
  getCategorySlugFromPath,
} from "@/lib/utils";
import { ProductFilterPayload } from "@/types/types";
import { useParams, usePathname, useSearchParams } from "next/navigation";
import React, { useEffect, useState } from "react";
import Sidebar from "../Filters/Sidebar";
import Breadcrumb from "./Breadcrumb";
import ProductList from "./ProductList";
import ProductRecent from "./ProductRecent";

export default function ProductsClientWrapper({
  categories,
  brands,
  initialCategoryId,
  initialCategoryName,
  initialBrandId,
  initialBrandName,
  initialCategorydescription,
}: any) {
  const params = useParams(); // get slug param
  const pathname = usePathname(); // get current path
  const searchParams = useSearchParams();
  const categorySlug = getCategorySlugFromPath(pathname);
  const [products, setProducts] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Detect if we're on brand or category page
  const isBrandPage = pathname?.startsWith("/brand/");
  // Category pages live at /<slug> ([slug]/page.tsx), which passes the category id
  const isCategoryPage = !isBrandPage && !!initialCategoryId;

  const [filters, setFilters] = useState<ProductFilterPayload>({
    ...readPaging(searchParams),
    categoryIds: initialCategoryId ? [initialCategoryId] : [],
    brandId: initialBrandId || null,
    minPrice: undefined,
    maxPrice: undefined,
    sortBy: "",
  });

  // For the controls: also puts the page and the page size in the URL
  const updateFilters = (
    update: (prev: ProductFilterPayload) => ProductFilterPayload,
  ) => {
    const next = update(filters);
    setFilters(next);

    const { pathname: path, search } = window.location;
    const url = listingUrl(path, search, {
      page: next.page ?? 1,
      pageSize: next.pageSize ?? filters.pageSize!,
    });
    if (url === listingUrl(path, search, readPaging(searchParams))) return;
    // Back returns to the previous page of the list, but not to a page number
    // from before a filter or sort change
    const onlyPaging = (Object.keys(next) as (keyof ProductFilterPayload)[])
      .filter((key) => key !== "page" && key !== "pageSize")
      .every((key) => next[key] === filters[key]);
    window.history[onlyPaging ? "pushState" : "replaceState"](null, "", url);
  };

  // Back / Forward, or a link to this list with another page
  useEffect(() => {
    // The address bar: searchParams can be a step behind after quick clicks
    const paging = readPaging(new URLSearchParams(window.location.search));
    setFilters((prev) =>
      prev.page === paging.page && prev.pageSize === paging.pageSize
        ? prev
        : { ...prev, ...paging },
    );
  }, [searchParams]);

  // ✅ Sync filters when URL slug changes (for category pages)
  useEffect(() => {
    if (isCategoryPage && categorySlug && categories?.length > 0) {
      const matched = findCategoryBySlug(categories, categorySlug);
      if (matched) {
        setFilters((prev) => ({
          ...prev,
          categoryIds: [matched.id],
        }));
        setFilterMeta((prev) => ({
          ...prev,
          categoryName: matched.name,
        }));
      }
    }
  }, [categorySlug, categories, isCategoryPage]);

  // ✅ Sync filters when URL slug changes (for brand pages)
  useEffect(() => {
    if (isBrandPage && params?.slug && brands?.length > 0) {
      const matched = brands.find((b: any) => b.brand?.slug === params.slug);
      if (matched) {
        setFilters((prev) => ({
          ...prev,
          brandId: matched.brand?.id,
        }));
        setFilterMeta((prev) => ({
          ...prev,
          brandName: matched.brand?.name,
        }));
      }
    }
  }, [params?.slug, brands, isBrandPage]);

  // 👇 Separate state for UI display (not sent to API)
  const [filterMeta, setFilterMeta] = useState({
    brandName: initialBrandName || undefined,
    categoryName: initialCategoryName || undefined,
  });

  useEffect(() => {
    // An answer that comes back after a newer request must not replace it
    let cancelled = false;
    const fetchData = async () => {
      try {
        setIsLoading(true);
        setError(null);

        const res = await fetchFilteredProducts(filters);
        if (cancelled) return;
        setProducts(res.data || []);
        setPagination(res.pagination || null);
      } catch (err: any) {
        if (cancelled) return;
        console.error("Error fetching products:", err);
        setError("Failed to load products");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    fetchData();
    return () => {
      cancelled = true;
    };
  }, [filters]);
  // Generate breadcrumb items based on page type

  const breadcrumbItems = React.useMemo(() => {
    const items: { name: string; href: string }[] = [
      { name: "Home", href: "/" },
    ];

    if (isCategoryPage && initialCategoryId) {
      const categoryPath = findCategoryPath(
        categories,
        Number(filters.categoryIds?.[0] ?? initialCategoryId),
      );

      if (categoryPath?.length) {
        categoryPath.forEach((cat, index) => {
          items.push({
            name: cat.name,
            href: `/${cat.slug}`,
          });
        });
      } else if (filterMeta.categoryName) {
        // Fallback if the category tree doesn't contain the category
        items.push({
          name: filterMeta.categoryName,
          href: `/${params?.slug || ""}`,
        });
      }
    } else if (isBrandPage && filterMeta.brandName) {
      items.push({
        name: filterMeta.brandName,
        href: `/brand/${params?.slug || ""}`,
      });
    }

    return items;
  }, [
    categories,
    filters.categoryIds,
    initialCategoryId,
    isCategoryPage,
    isBrandPage,
    filterMeta.categoryName,
    filterMeta.brandName,
    params?.slug,
  ]);

  return (
    <>
      <div className="flex flex-col min-[801px]:flex-row gap-2 py-4 w-full">
        {/* Sidebar: Filters */}
        <aside className="min-w-[270px] bg-white rounded hidden min-[801px]:block">
          <Sidebar
            categories={categories}
            brands={brands}
            filters={filters}
            setFilters={updateFilters}
            products={products}
            filterMeta={filterMeta}
            setFilterMeta={setFilterMeta}
            isBrandPage={isBrandPage}
            isCategoryPage={isCategoryPage}
          />
        </aside>

        {/* Product Listing */}
        <main className="w-full min-w-0">
          {(isCategoryPage || isBrandPage) && (
            <div className="mb-4 px-4 md:px-0">
              <Breadcrumb items={breadcrumbItems} />
            </div>
          )}
          <ProductList
            filters={filters}
            setFilters={updateFilters}
            products={products}
            pagination={pagination}
            isLoading={isLoading}
            error={error}
            filterMeta={filterMeta}
            initialCategorydescription={initialCategorydescription}
          />
        </main>
      </div>
      <ProductRecent headingClassName="text-[25px] leading-[30px] font-normal text-text-secondary text-center sm:text-start w-full my-[26px]" />
    </>
  );
}
