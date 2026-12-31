"use client";
import type { FilterParam } from "@/hooks/useListingParams";
import type { PriceRange } from "@/hooks/usePriceRanges";
import { cn } from "@/lib/utils";

const MIN = "filters[price][min]";
const MAX = "filters[price][max]";
export const isPriceParam = ([name]: FilterParam) =>
  name === MIN || name === MAX;

// Price ranges to pick from; clicking the chosen one again takes it back
const ShopByPrice = ({
  ranges,
  selected,
  onChange,
}: {
  ranges: PriceRange[];
  selected: FilterParam[];
  onChange: (next: FilterParam[]) => void;
}) => {
  const others = selected.filter((param) => !isPriceParam(param));
  const hasPrice = others.length < selected.length;
  if (!ranges.length && !hasPrice) return null;
  const valueOf = (param: string) =>
    selected.find(([name]) => name === param)?.[1];

  return (
    <section aria-label="Shop By Price">
      <h2 className="mb-3 text-xl text-text-secondary">Shop By Price</h2>
      <ul className="space-y-2">
        {ranges.map(({ min, max, label }) => {
          const isChosen = valueOf(MIN) === min && valueOf(MAX) === max;
          return (
            <li key={label}>
              <button
                type="button"
                aria-pressed={isChosen}
                onClick={() =>
                  onChange(
                    isChosen ? others : [...others, [MIN, min], [MAX, max]],
                  )
                }
                className={cn(
                  "w-full text-left text-[13px] text-text-secondary hover:text-confirmation",
                  isChosen && "font-semibold",
                )}
              >
                {label}
              </button>
            </li>
          );
        })}
      </ul>
      {hasPrice && (
        <button
          type="button"
          onClick={() => onChange(others)}
          className="mt-3 text-[13px] text-text-secondary underline"
        >
          Reset
        </button>
      )}
    </section>
  );
};

export default ShopByPrice;
