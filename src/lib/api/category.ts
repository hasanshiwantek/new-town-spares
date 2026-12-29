// // lib/api/categories.ts
import { apiFetch, type ApiFetchOptions } from "@/lib/apiFetch";

// `options` lets a caller pick its own caching, e.g. { cache: "no-store" }.
// In the browser the header menu, the nav bar and the footer each asked for
// the categories on load (3 identical requests). Without options, browser
// callers share one request; a failed one is dropped so the next call retries.
let browserCategories: Promise<any[]> | null = null;

export const fetchCategories = (options?: ApiFetchOptions) => {
  if (typeof window === "undefined" || options) return loadCategories(options);
  if (!browserCategories) {
    browserCategories = loadCategories().catch((error) => {
      browserCategories = null;
      throw error;
    });
  }
  return browserCategories;
};

const loadCategories = async (options?: ApiFetchOptions) => {
  const res = await apiFetch("web/categories/get-categories", options);

  if (!res.ok) throw new Error("Failed to fetch categories");

  const data = await res.json();

  return data?.data || [];
};

export const fetchCategoryById = async (id: number | string) => {
  const res = await apiFetch(`web/categories/categories/${id}`, {
    // ✅ ISR: cache once, refresh every 5 min
    next: { revalidate: 300 },
  });

  if (!res.ok) throw new Error(`Failed to fetch category with id ${id}`);

  const data = await res.json();
  return data || null;
};
