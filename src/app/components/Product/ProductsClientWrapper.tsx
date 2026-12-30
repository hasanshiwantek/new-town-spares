"use client";
import { fetchFilteredProducts } from "@/lib/api/products";
import {
  findCategoryBySlug,
  findCategoryPath,
  getCategoryBranchIds,
  getCategorySlugFromPath,
} from "@/lib/utils";
import { ProductFilterPayload } from "@/types/types";
import { useParams, usePathname } from "next/navigation";
import React, { useEffect, useState } from "react";
import { useListingParams } from "@/hooks/useListingParams";
import { usePriceRanges } from "@/hooks/usePriceRanges";
import FilterPanel, {
  MobileFilters,
  type ListingFilter,
} from "../Filters/FilterPanel";
import ShopByPrice, { isPriceParam } from "../Filters/ShopByPrice";
import Sidebar from "../Filters/Sidebar";
import Breadcrumb from "./Breadcrumb";
import ProductList from "./ProductList";
import ProductRecent from "./ProductRecent";

const LISTING_PAGE_SIZE = 10;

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
  const [products, setProducts] = useState<any[]>([]);
  const [pagination, setPagination] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Detect if we're on brand or category page
  const isBrandPage = pathname?.startsWith("/brand/");
  // Category pages live at /<slug> ([slug]/page.tsx), which passes the category id
  const isCategoryPage = !isBrandPage && !!initialCategoryId;

  const { listing, setListing, selected, setSelected } =
    useListingParams(LISTING_PAGE_SIZE);
  const [apiFilters, setApiFilters] = useState<ListingFilter[]>([]);

  // The URL decides which category or brand is listed
  const category = isCategoryPage
    ? findCategoryBySlug(categories, categorySlug)
    : undefined;
  const brand = isBrandPage
    ? brands?.find((b: any) => b.brand?.slug === params?.slug)?.brand
    : undefined;
  const pageCategoryId: number | undefined = category?.id ?? initialCategoryId;
  const brandId = brand?.id ?? initialBrandId;

  // A category picked in the sidebar of a brand page narrows that brand
  const brandCategoryId = listing.categoryId;
  const categoryId = isBrandPage ? brandCategoryId : pageCategoryId;
  const categoryIds = React.useMemo(
    () => getCategoryBranchIds(categories, categoryId),
    [categories, categoryId],
  );

  // Our own price ranges, unless the dashboard's filters include a price one
  const priceRanges = usePriceRanges(categoryIds, brandId);
  const hasPriceFilter = apiFilters.some((filter) => filter.type === "price");
  const showPriceRanges =
    !hasPriceFilter && (priceRanges.length > 0 || selected.some(isPriceParam));
  const shopByPrice = showPriceRanges && (
    <ShopByPrice
      ranges={priceRanges}
      selected={selected}
      onChange={setSelected}
    />
  );
  const showPanel =
    apiFilters.length > 0 || selected.some((param) => !isPriceParam(param));

  const filterMeta = {
    brandName: brand?.name ?? initialBrandName,
    categoryName: isBrandPage
      ? findCategoryPath(categories, Number(brandCategoryId))?.at(-1)?.name
      : (category?.name ?? initialCategoryName),
  };

  const filters = React.useMemo<ProductFilterPayload>(
    () => ({
      ...listing,
      categoryIds,
      brandId,
      selected,
    }),
    [listing, categoryIds, brandId, selected],
  );

  useEffect(() => {
    // A newer request replaces this one: its late answer must not win
    let current = true;
    setIsLoading(true);
    setError(null);
    fetchFilteredProducts(filters)
      .then((res) => {
        if (!current) return;
        setProducts(res.products);
        setPagination(res.pagination);
        setApiFilters(res.filters);
      })
      .catch((err) => {
        if (!current) return;
        console.error("Error fetching products:", err);
        setError("Failed to load products");
      })
      .finally(() => current && setIsLoading(false));
    return () => {
      current = false;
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
            activeCategoryId={categoryId}
            onBrandCategory={(id) =>
              setListing((prev) => ({ ...prev, categoryId: id, page: 1 }))
            }
            isBrandPage={isBrandPage}
          >
            {showPanel && (
              <FilterPanel
                filters={apiFilters}
                selected={selected}
                onChange={setSelected}
                className="mb-6"
              />
            )}
            {shopByPrice}
          </Sidebar>
        </aside>

        {/* Product Listing */}
        <main className="w-full min-w-0">
          {(isCategoryPage || isBrandPage) && (
            <div className="mb-4 px-4 md:px-0">
              <Breadcrumb items={breadcrumbItems} />
            </div>
          )}
          <MobileFilters
            filters={apiFilters}
            selected={selected}
            onChange={setSelected}
            showPanel={showPanel}
            className="min-[801px]:hidden"
          >
            {shopByPrice}
          </MobileFilters>
          <ProductList
            filters={filters}
            setFilters={setListing}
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
