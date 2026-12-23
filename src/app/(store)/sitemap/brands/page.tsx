import { fetchBrands } from "@/lib/api/brand";
import { pathHref } from "@/utils/href";
import Link from "next/link";

export default async function SitemapPage() {
  const brands = await fetchBrands({ cache: "no-store" }).catch(() => []);

  return (
    <main className="w-full max-w-[1170px] font-roboto mx-auto mt-8 lg:px-6 xl:px-4">
      <h1 className="text-[28px] text-text-primary mb-6">Sitemap</h1>

      {/* Brands */}
      <section className="mb-8">
        <h2 className="text-[22px] text-text-secondary mb-2">• Brands</h2>
        <ul className="list-disc list-inside ml-4 space-y-1">
          {brands?.map((brand: any, index: number) => (
            <li
              key={brand?.brand?.id ?? brand?.brand?.slug ?? index}
              style={{ listStyleType: "circle" }}
            >
              <Link
                href={pathHref("/brand/", brand?.brand?.slug)}
                className="text-text-secondary text-[14px] underline"
              >
                {brand?.brand?.name}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
