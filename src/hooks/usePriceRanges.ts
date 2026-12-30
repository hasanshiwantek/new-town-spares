import { useMoney } from "@/hooks/useFormatPrice";
import { fetchFilteredProducts } from "@/lib/api/products";
import { convertExact, formatExact } from "@/lib/money";
import { useEffect, useMemo, useState } from "react";

// `min` and `max` in the store default currency, as the API filters
export type PriceRange = { min: string; max: string; label: string };

const MAX_RANGES = 8;

// Round limits (..., 50, 100, 250, 500, 1000, ...) from the lowest to the
// highest price. They grow with the price, so one expensive product doesn't
// put all the others in the first range.
const limitsBetween = (lowest: number, highest: number) => {
  const limits: number[] = [];
  let power = Math.ceil(Math.log10(highest));
  while (limits.length <= MAX_RANGES) {
    for (const step of [10, 5, 2.5]) {
      const limit = Number((step * 10 ** (power - 1)).toPrecision(3));
      // The first one kept is the smallest limit that covers the highest price
      if (limit >= highest) limits[0] = limit;
      else limits.push(limit);
      if (limit <= lowest) return limits.reverse();
      if (limits.length === MAX_RANGES) return [0, ...limits.reverse()];
    }
    power -= 1;
  }
  return limits.reverse();
};

// The "Shop By Price" ranges of a listing, in the shopper's currency. Empty
// until its prices are known, or when one range would hold every product.
export function usePriceRanges(categoryIds: number[], brandId?: any) {
  const { display, baseCurrency, rateOf } = useMoney();
  const [prices, setPrices] = useState<[lowest: number, highest: number]>();

  useEffect(() => {
    let current = true;
    setPrices(undefined);
    const firstPrice = async (sortBy: string) => {
      const res = await fetchFilteredProducts({
        page: 1,
        pageSize: 1,
        categoryIds,
        brandId,
        sortBy,
        basic: true,
      });
      return Number(res.products[0]?.price) || 0;
    };
    Promise.all([firstPrice("price ascending"), firstPrice("price descending")])
      .then((found) => current && setPrices(found))
      // Only the list of ranges is missing then
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [categoryIds, brandId]);

  return useMemo<PriceRange[]>(() => {
    if (!prices) return [];
    const [lowest, highest] = prices.map(
      (price) =>
        convertExact(price, baseCurrency, display, rateOf)?.amount ?? price,
    );
    if (!(highest > lowest)) return [];
    const limits = limitsBetween(lowest, highest);
    if (limits.length < 3) return [];
    const toBase = (amount: number) =>
      String(
        Number(
          (
            convertExact(amount, display, baseCurrency, rateOf)?.amount ??
            amount
          ).toFixed(6),
        ),
      );
    const text = (amount: number) =>
      formatExact({ amount, currency: display });
    return limits.slice(1).map((max, i) => ({
      min: toBase(limits[i]),
      max: toBase(max),
      label: `${text(limits[i])} - ${text(max)}`,
    }));
  }, [prices, display, baseCurrency, rateOf]);
}
