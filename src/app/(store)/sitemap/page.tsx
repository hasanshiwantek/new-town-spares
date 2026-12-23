import { fetchBrands } from "@/lib/api/brand";
import { fetchCategories } from "@/lib/api/category";
import { fetchAllWebPages } from "@/lib/api/products";
import { pathHref } from "@/utils/href";
import Link from "next/link";
import WebDynamicList from "@/app/components/sitemap/WebDynamicList";
const SHOW_BRANDS_LIMIT = 19;
const SHOW_CATEGORIES_LIMIT = 3;

const CategoryList: React.FC<{
  categories: any[];
  categoriesLength?: number;
}> = ({ categories, categoriesLength }) => {
  if (!categories || categories.length === 0) return null;
  const visibleCategories = categories.slice(0, SHOW_CATEGORIES_LIMIT);

  return (
    <ul className="list-disc list-inside ml-4 space-y-1">
      {visibleCategories?.map((cat) => (
        <li key={cat.slug}>
          <Link
            href={pathHref("/", cat?.slug)}
            className="text-text-secondary font-normal! text-[14px] underline"
          >
            {cat.name}
          </Link>
          {cat.subcategories && cat.subcategories.length > 0 && (
            <CategoryList categories={cat.subcategories} />
          )}
        </li>
      ))}
      {categoriesLength !== undefined &&
        categoriesLength > SHOW_CATEGORIES_LIMIT && (
          <li style={{ listStyleType: "circle" }}>
            <Link
              href="/sitemap/categories"
              className="text-text-secondary font-normal! text-[14px] underline"
            >
              Show All
            </Link>
          </li>
        )}
    </ul>
  );
};

function BrandsList({ brands }: { brands: any[] }) {
  const visibleBrands = brands.slice(0, SHOW_BRANDS_LIMIT);

  return (
    <ul className="list-disc list-inside ml-4 space-y-1">
      {visibleBrands.map((brand: any, index: number) => (
        <li
          key={brand?.brand?.id ?? brand?.brand?.slug ?? index}
          style={{ listStyleType: "circle" }}
        >
          <Link
            href={pathHref("/brand/", brand?.brand?.slug)}
            className="text-text-secondary text-[14px] font-normal! underline"
          >
            {brand?.brand?.name}
          </Link>
        </li>
      ))}
      {brands.length > SHOW_BRANDS_LIMIT && (
        <li style={{ listStyleType: "circle" }}>
          <Link
            href="/sitemap/brands"
            className="text-text-secondary font-normal! text-[14px] underline"
          >
            Show All
          </Link>
        </li>
      )}
    </ul>
  );
}

export default async function SitemapPage() {
  // A failed section is just left out of the page.
  const [categories, brands, webPages] = await Promise.all([
    fetchCategories({ cache: "no-store" }).catch(() => []),
    fetchBrands({ cache: "no-store" }).catch(() => []),
    fetchAllWebPages().catch(() => []),
  ]);

  return (
    <main className="w-full max-w-[1170px]  mx-auto mt-8 lg:px-6 xl:px-4">
      <h1 className="text-[28px] text-text-secondary font-normal! mb-6">Sitemap</h1>

      {webPages?.length > 0 && <WebDynamicList webPages={webPages} />}

      {categories?.length > 0 && (
        <section className="mb-8">
          <h2 className="text-[22px] text-text-secondary font-normal! mb-2">
            • Categories
          </h2>
          <CategoryList
            categories={categories}
            categoriesLength={categories.length}
          />
        </section>
      )}

      {brands?.length > 0 && (
        <section className="mb-8">
          <h2 className="text-[22px] text-text-secondary font-normal! mb-2">
            • Brands
          </h2>
          <BrandsList brands={brands} />
        </section>
      )}
    </main>
  );
}
