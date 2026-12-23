import { fetchCategories } from "@/lib/api/category";
import { pathHref } from "@/utils/href";
import Link from "next/link";
import React from "react";

// Recursive function to render categories as nested list
const CategoryList: React.FC<{ categories: any[] }> = ({ categories }) => {
  if (!categories || categories.length === 0) return null;

  return (
    <ul className="list-disc list-inside ml-4 space-y-1">
      {categories.map((cat) => (
        <li key={cat.slug}>
          <Link
            href={pathHref("/", cat?.slug)}
            className="text-text-secondary text-[14px] underline"
          >
            {cat.name}
          </Link>
          {cat.subcategories && cat.subcategories.length > 0 && (
            <CategoryList categories={cat.subcategories} />
          )}
        </li>
      ))}
    </ul>
  );
};

export default async function SitemapPage() {
  const categories = await fetchCategories({ cache: "no-store" }).catch(
    () => [],
  );
  return (
    <main className="w-full max-w-[1170px] font-roboto mx-auto mt-8 lg:px-6 xl:px-4">
      <h1 className="text-[28px] text-text-secondary mb-6">Sitemap</h1>
      {/* Categories */}
      {categories?.length > 0 && (
        <section className="mb-8">
          <h2 className="text-[22px] text-text-secondary mb-2">• Categories</h2>
          <CategoryList categories={categories} />
        </section>
      )}
    </main>
  );
}
