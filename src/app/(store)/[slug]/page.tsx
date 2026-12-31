import ProductCard from "@/app/components/Product/ProductCard";
import { ENV_CONFIG } from "@/config/envConfig";
import { REGEX } from "@/const/regex";
import { fetchCategories } from "@/lib/api/category";
import {
  fetchProductBySlugAndUrl,
  fetchRelatedProducts,
  fetchWebPage,
} from "@/lib/api/products";
import { toJsonLd } from "@/lib/jsonLd";
import { canonicalListingUrl } from "@/lib/listingUrl";
import { findCategoryBySlug, getCategorySlugFromPath } from "@/lib/utils";
import { pathHref } from "@/utils/href";
import type { Metadata } from "next";
import dynamic from "next/dynamic";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import Script from "next/script";
import { Suspense } from "react";
import ProductRecent from "@/app/components/Product/ProductRecent";
import ProductsPageContent from "@/app/components/Product/ProductsPageContent";

const DynamicWebPage = dynamic(
  () => import("@/app/components/Product/DynamicWebPage"),
);
const RestrictedWebPage = dynamic(
  () => import("@/app/components/Product/RestrictedWebPage"),
);
const ProductExtras = dynamic(
  () => import("@/app/components/Product/ProductExtras"),
);
const ProductOverview = dynamic(
  () => import("@/app/components/Product/ProductOverview"),
);
// Products saved before the dashboard offered Open Graph types
const PRODUCT_KINDS = ["physical", "digital"];
const openGraphTypeOf = (objectType?: string | null) => {
  const type = objectType?.trim().toLowerCase();
  return !type || PRODUCT_KINDS.includes(type) ? "product" : type;
};

// ✅ Dynamic metadata for SEO
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[] }>;
}): Promise<Metadata> {
  const { page } = await searchParams;
  const headersList = await headers();
  const pathname: any = headersList.get("x-pathname");

  const categorySlug = getCategorySlugFromPath(pathname);
  const categories = await fetchCategories();
  const category = findCategoryBySlug(categories, categorySlug);
  const formattedCategory = category?.name;

  const product = await fetchProductBySlugAndUrl(pathname);
  const webPage = await fetchWebPage(pathname).catch(() => null);
  const webPages = webPage?.page;
  const title =
    category?.seo?.page_title?.trim() ||
    `${formattedCategory} | New Town Spares`;
  const description =
    category?.seo?.meta_description?.trim() ||
    `Browse our collection of ${formattedCategory}. Genuine components, affordable prices, and fast shipping.`;
  if (!product && !webPages && !category) {
    notFound();
  }

  // The whole path: `slug` is only its first segment (/a/b/c is rewritten to
  // /a), which gave every category below /categories the same canonical
  const url = `${ENV_CONFIG.siteURL.replace(REGEX.TRAILING_SLASHES, "")}/${String(
    webPages?.slugWithUrl ||
      category?.slug ||
      product?.productUrl ||
      pathname,
  ).replace(REGEX.LEADING_SLASHES, "")}`;

  if (webPage?.requiresLogin) {
    return {
      title: { absolute: webPages.pageName },
      robots: { index: false, follow: true },
    };
  } else if (webPages) {
    return {
      title: {
        absolute: webPages.pageTitle || webPages.pageName, // ← changed
      },
      description:
        webPages.metaDescription?.substring(0, 160) || webPages.pageName,
      keywords:
        webPages.metaKeywords || webPages.searchKeywords || webPages.pageName,
      alternates: {
        canonical: url,
      },
      openGraph: {
        title: webPages.pageTitle || webPages.pageName,
        description: webPages.metaDescription || webPages.pageName,
        url,
        siteName: "New Town Spares",
        type: "website",
      },
      robots: {
        index: true,
        follow: true,
      },
    };
  } else if (category) {
    return {
      title: { absolute: title },
      description,
      keywords: category.seo?.meta_keywords?.trim() || undefined,
      alternates: {
        canonical: canonicalListingUrl(url, page),
      },
      openGraph: {
        title,
        description,
        url: canonicalListingUrl(url, page),
        siteName: "NewTown Spares",
        images: [
          {
            url: "https://newtownspares.com/images/products-og.jpg",
            width: 1200,
            height: 630,
            alt: `${formattedCategory} Products`,
          },
        ],
        locale: "en_US",
        type: "website",
      },
      robots: {
        index: true,
        follow: true,
        nocache: false,
        googleBot: {
          index: true,
          follow: true,
          "max-video-preview": -1,
          "max-image-preview": "large",
          "max-snippet": -1,
        },
      },
    };
  }

  return {
    title: {
      absolute: product.pageTitle || product.name, // ← changed
    },
    description: product.metaDescription?.substring(0, 160),
    keywords:
      product.searchKeywords ||
      `${product.name}, ${product.brand?.name}, New Town Spares`,
    alternates: {
      canonical: url,
    },
    openGraph: {
      title: product.pageTitle || product.name,
      description: product.metaDescription,
      url,
      siteName: "",
      images: [
        {
          url: product.image?.[0]?.path || "/default-product-image.svg",
          width: 1200,
          height: 630,
          alt: product.image?.[0]?.altText || product.name,
        },
      ],
    },
    // Next only knows some Open Graph types; "product" isn't one of them
    other: { "og:type": openGraphTypeOf(product.objectType) },
    twitter: {
      card: "summary_large_image",
      title: product.pageTitle || product.name,
      description: product.metaDescription,
      images: [product.image?.[0]?.path || "/default-product-image.svg"],
    },
    robots: {
      index: true,
      follow: true,
      nocache: false,
      googleBot: {
        index: true,
        follow: true,
        "max-video-preview": -1,
        "max-image-preview": "large",
        "max-snippet": -1,
      },
    },
  };
}

// ✅ Page component (server-side)
export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const headersList = await headers();
  //  Most reliable - Next.js sets this automatically
  const pathname: any = headersList.get("x-pathname");

  const categorySlug = getCategorySlugFromPath(pathname);
  const categories = await fetchCategories();

  const category = findCategoryBySlug(categories, categorySlug);
  //  Parallel data fetching
  const product = await fetchProductBySlugAndUrl(pathname);
  const webPage = await fetchWebPage(pathname).catch(() => null);
  const webPages = webPage?.page;
  const products = product ? await fetchRelatedProducts(product.id) : [];

  if (!product && !webPages && !category) {
    notFound();
  }
  const backendSchema = product?.schema;

  return (
    <>
      {/* ✅ Structured Data (SEO safe) */}
      {webPage?.requiresLogin ? (
        <RestrictedWebPage pathname={pathname} pageName={webPages.pageName} />
      ) : webPages ? (
        <DynamicWebPage webPages={webPages} />
      ) : category ? (
        <ProductsPageContent
          initialCategoryId={category.id}
          initialCategoryName={category.name}
          initialCategorydescription={category?.description}
        />
      ) : (
        <div>
          {backendSchema && (
            <Script
              id="product-jsonld"
              type="application/ld+json"
              dangerouslySetInnerHTML={{
                __html: toJsonLd(backendSchema),
              }}
              strategy="afterInteractive"
            />
          )}

          <main role="main">
            <article>
              {/* Breadcrumb */}
              <nav
                aria-label="breadcrumb"
                className="hidden min-[551px]:block mb-[42px] leading-[24px] text-[13px] text-text-secondary"
              >
                <Link href={"/"} className="underline">
                  <span className="text-text-secondary text-[13px]">Home</span>
                </Link>
                {product?.categoryHierarchy?.map((cat: any) => (
                  <span key={cat.id} className="whitespace-nowrap">
                    <span
                      className="mt-2 mx-3 text-gray-400 text-[13px]"
                      aria-hidden="true"
                    >
                      /
                    </span>
                    <Link
                      href={pathHref("/", cat?.slug)}
                      className="text-[13px] text-text-secondary underline"
                      itemProp="name"
                    >
                      {cat.name}
                    </Link>
                  </span>
                ))}
                {product?.name && (
                  <span>
                    <span
                      className="mt-2 mx-3 text-gray-400 text-[13px]"
                      aria-hidden="true"
                    >
                      /
                    </span>
                    <span className="text-[13px] text-text-secondary">
                      {product?.name}
                    </span>
                  </span>
                )}
                <hr className="mx-[-5%] w-[calc(100%+10%)] min-[801px]:mx-[-84px] min-[801px]:w-[calc(100%+168px)] mt-4" />
              </nav>
              <ProductCard product={product} />
              <ProductOverview product={product} />

              {/* Client-side component */}
              <Suspense
                fallback={
                  <div className="py-10 text-center text-sm text-gray-500">
                    Loading...
                  </div>
                }
              >
                <ProductExtras
                  products={products?.filter((p: any) => p.id !== product.id)}
                />
                <ProductRecent />
              </Suspense>
            </article>
          </main>
        </div>
      )}
    </>
  );
}
