import { apiFetch } from "@/lib/apiFetch";
import type { ProductInfoSource } from "@/utils/product";
import { useCallback, useEffect, useMemo, useState } from "react";

export type ChoiceValue = {
  id: number;
  label: string;
  isDefault?: boolean;
  swatchColors?: string[] | null;
  swatchImageUrl?: string | null;
  isHidden?: boolean;
  isMarkedOutOfStock?: boolean;
};

// An option (makes a variant) or a modifier (engraving, gift wrap...)
export type ProductChoice = {
  id: number;
  displayName: string;
  type: string;
  isRequired?: boolean;
  values?: ChoiceValue[] | null;
};

export type ChoiceSource = ProductInfoSource & {
  options?: ProductChoice[] | null;
  modifiers?: ProductChoice[] | null;
};

// Lists send valueId; checkbox, text, number, date and file send value
export type Selection =
  | { optionId: number; valueId: number }
  | { optionId: number; value: string | number | boolean };

const LIST_TYPES = [
  "swatch",
  "radioButtons",
  "rectangleList",
  "dropdown",
  "productPickList",
];
export const isListType = (type: string) => LIST_TYPES.includes(type);

const DEBOUNCE_MS = 300;

// What the customer picks on the product page, and the product as it then is:
// the API prices each choice (`selection`) and gives its SKU, photo and stock.
export function useProductSelection<T extends ChoiceSource>(product: T) {
  // Options always need a choice; modifiers only when marked required
  const choices = useMemo<ProductChoice[]>(
    () => [
      ...(product.options ?? []).map((o) => ({ ...o, isRequired: true })),
      ...(product.modifiers ?? []),
    ],
    [product.options, product.modifiers],
  );

  const [picked, setPicked] = useState<Record<number, Selection>>({});
  const [result, setResult] = useState<Partial<ProductInfoSource> | null>(null);
  const [updating, setUpdating] = useState(false);
  // Files on their way to the server: not in `picked` until they are there
  const [uploads, setUploads] = useState(0);

  // Start from the values marked as default in the dashboard
  useEffect(() => {
    const defaults: Record<number, Selection> = {};
    choices.forEach(({ id, type, values }) => {
      const value = values?.find(
        (v) => v.isDefault && !v.isHidden && !v.isMarkedOutOfStock,
      );
      if (!value) return;
      if (isListType(type)) defaults[id] = { optionId: id, valueId: value.id };
      else if (type === "checkbox") defaults[id] = { optionId: id, value: true };
    });
    setPicked(defaults);
  }, [choices]);

  const pick = useCallback((optionId: number, selection: Selection | null) => {
    setPicked((previous) => {
      const next = { ...previous };
      if (selection) next[optionId] = selection;
      else delete next[optionId];
      return next;
    });
  }, []);

  const uploadFile = useCallback(
    async (optionId: number, file: File) => {
      setUploads((count) => count + 1);
      try {
        const value = await uploadOptionFile(product.id ?? "", optionId, file);
        pick(optionId, { optionId, value });
      } finally {
        setUploads((count) => count - 1);
      }
    },
    [product.id, pick],
  );

  const selections = useMemo(() => Object.values(picked), [picked]);
  const missing = choices.filter((c) => c.isRequired && !picked[c.id]);
  const complete = missing.length === 0;

  useEffect(() => {
    if (!selections.length) {
      setResult(null);
      setUpdating(false);
      return;
    }
    // A newer choice replaces this one: its late answer must not win
    const controller = new AbortController();
    setUpdating(true);
    const timer = setTimeout(async () => {
      try {
        // Not axiosInstance: it shows an error for each choice still missing
        const res = await apiFetch(`web/products/${product.id}/selection`, {
          method: "POST",
          json: { selections },
          headers: { Accept: "application/json" },
          signal: controller.signal,
        });
        const data = res.ok ? (await res.json())?.data : null;
        if (!controller.signal.aborted) setResult(data ?? null);
      } catch {
        if (!controller.signal.aborted) setResult(null);
      } finally {
        if (!controller.signal.aborted) setUpdating(false);
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [product.id, selections]);

  const shown = useMemo<T>(() => {
    if (!result) return product;
    const { imageUrl, isPurchasable, ...fields } = result as any;
    return {
      ...product,
      ...fields,
      // One price once everything is chosen; until then the range stays, and
      // the button too, so it can say what is missing
      priceRange: complete ? null : product.priceRange,
      allowPurchase:
        !!product.allowPurchase && (!complete || isPurchasable !== false),
      image: imageUrl ? [{ path: imageUrl, isPrimary: 1 }] : product.image,
    };
  }, [product, result, complete]);

  return {
    choices,
    picked,
    pick,
    uploadFile,
    selections,
    missing,
    shown,
    updating: updating || uploads > 0,
  };
}

export type ProductSelection = ReturnType<typeof useProductSelection>;

// Uploads a file for a fileUpload modifier; its token is the choice's value
const uploadOptionFile = async (
  productId: number | string,
  optionId: number,
  file: File,
): Promise<string> => {
  const body = new FormData();
  body.append("optionId", String(optionId));
  body.append("file", file);
  const res = await apiFetch(`web/products/${productId}/option-files`, {
    method: "POST",
    headers: { Accept: "application/json" },
    body,
  });
  const json = await res.json().catch(() => null);
  const token = json?.data?.fileToken ?? json?.fileToken;
  if (!res.ok || !token)
    throw new Error(json?.message || "Could not upload the file.");
  return token;
};
