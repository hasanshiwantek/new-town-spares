"use client";
import { fetchFilteredProducts } from "@/lib/api/products";
import {
  findCategoryBySlug,
  findCategoryPath,
  getCategorySlugFromPath,
} from "@/lib/utils";
import { ProductFilterPayload } from "@/types/types";
import { useParams, usePathname } from "next/navigation";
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
    page: 1,
    pageSize: 10,
    categoryIds: initialCategoryId ? [initialCategoryId] : [],
    brandId: initialBrandId || null,
    minPrice: undefined,
    maxPrice: undefined,
    sortBy: "",
  });

  // ✅ Sync filters when URL slug changes (for category pages)
  useEffect(() => {
    if (isCategoryPage && categorySlug && categories?.length > 0) {
      const matched = findCategoryBySlug(categories, categorySlug);
      if (matched) {
        setFilters((prev) => ({
          ...prev,
          categoryIds: [matched.id],
          page: 1,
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
          page: 1,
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
    const fetchData = async () => {
      try {
        setIsLoading(true);
        setError(null);

        const res = await fetchFilteredProducts(filters);
        setProducts(res.data || []);
        setPagination(res.pagination || null);
      } catch (err: any) {
        console.error("Error fetching products:", err);
        setError("Failed to load products");
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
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

      console.log({ categoryPath });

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

  console.log({
    breadcrumbItems,
    categories,
    initialCategoryId,
    initialCategoryName,
    initialBrandId,
    initialBrandName,
    initialCategorydescription,
    categorySlug,
    pathname,
    isBrandPage,
    isCategoryPage,
  });

  return (
    <>
      <div className="flex flex-col min-[801px]:flex-row gap-2 py-4 w-full">
        {/* Sidebar: Filters */}
        <aside className="min-w-[270px] bg-white rounded hidden min-[801px]:block">
          <Sidebar
            categories={categories}
            brands={brands}
            filters={filters}
            setFilters={setFilters}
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
            setFilters={setFilters}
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
