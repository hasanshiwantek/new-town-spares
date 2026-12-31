import { ENV_CONFIG } from "@/config/envConfig";
import { HttpStatusEnum } from "@/const/httpStatus";
import { REGEX } from "@/const/regex";
import { webPagePath } from "@/lib/api/webPagePath";
import { getStoreHeaders } from "@/lib/apiFetch";
import {
  findCategoryBySlug,
  getCategorySlugFromPath,
  removeTrailingSlash,
} from "@/lib/utils";

// Edge-safe (used from middleware): plain fetch only.

const LOOKUP_TIMEOUT_MS = 3000;
// A new category or brand is found within this time
const LIST_CACHE_MS = 60_000;

const request = (path: string) =>
  fetch(
    `${ENV_CONFIG.baseURL.replace(REGEX.TRAILING_SLASHES, "")}/web/${path}`,
    {
      headers: getStoreHeaders(),
      cache: "no-store",
      signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
    },
  );

// Only the backend's own 404 means "no such record"
const recordExists = async (path: string) =>
  (await request(path)).status !== HttpStatusEnum.NOT_FOUND;

const lists: Record<string, { rows: any[]; at: number }> = {};
const fetchList = async (path: string): Promise<any[]> => {
  const cached = lists[path];
  if (cached && Date.now() - cached.at < LIST_CACHE_MS) return cached.rows;
  const res = await request(path);
  if (!res.ok) throw new Error(`${path} answered ${res.status}`);
  const rows = (await res.json())?.data ?? [];
  lists[path] = { rows, at: Date.now() };
  return rows;
};

// Same lookups as [slug]/page.tsx: a product, web page or category
const slugPageExists = async (pathname: string) => {
  const path = removeTrailingSlash(pathname);
  const htmlPath = path.replace(REGEX.PATH_FILE_EXTENSION, ".html");
  const [product, categories, webPage] = await Promise.all([
    recordExists(`products/get-product-by-url${path}`),
    fetchList("categories/get-categories"),
    // A customers-only page answers 403 here, so it exists
    recordExists(webPagePath(path)),
  ]);
  return (
    product ||
    !!findCategoryBySlug(categories, getCategorySlugFromPath(path)) ||
    webPage ||
    (htmlPath !== path &&
      (await recordExists(`products/get-product-by-url${htmlPath}`)))
  );
};

// Whether a store URL (product, category, web page, brand or blog post) has a
// page. true when the backend can't say, so an outage never turns real pages
// into 404s.
export const pageExists = async (pathname: string): Promise<boolean> => {
  const [, section, id, ...rest] = removeTrailingSlash(pathname).split("/");
  try {
    if (section === "blogs" || section === "brand") {
      if (!id || rest.length) return true; // routing answers these
      return section === "blogs"
        ? await recordExists(`blogs/blog-posts/${id}`)
        : (await fetchList("brands/brands")).some(
            (row) => row?.brand?.slug === decodeURIComponent(id),
          );
    }
    if (section === "products" && !id) return true; // the product list
    return await slugPageExists(pathname);
  } catch {
    return true;
  }
};
