"use client";
import { useMoney } from "@/hooks/useFormatPrice";
import type { FilterParam } from "@/hooks/useListingParams";
import { cn } from "@/lib/utils";
import { convertExact } from "@/lib/money";
import { ChevronDown } from "lucide-react";
import { useEffect, useState } from "react";

// A filter as `web/search` sends it
export type ListingFilter = {
  key: string;
  type: string;
  displayName: string;
  itemsToShow?: number | null;
  showProductCount?: boolean;
  isCollapsed?: boolean;
  values?: { value: string | number; label: string; count?: number }[];
  // Price filter: a range instead of values, in the store default currency
  min?: number | string | null;
  max?: number | string | null;
};

type SelectionProps = {
  selected: FilterParam[];
  onChange: (next: FilterParam[]) => void;
};

const DEFAULT_ITEMS = 10;

const PriceRange = ({
  filter,
  selected,
  onChange,
}: SelectionProps & { filter: ListingFilter }) => {
  const { display, baseCurrency, rateOf, toDisplayExact } = useMoney();
  const names = {
    min: `filters[${filter.key}][min]`,
    max: `filters[${filter.key}][max]`,
  };
  const applied = (name: string) => selected.find(([n]) => n === name)?.[1];
  // Typed in the shopper's currency, sent in the store's
  const shown = (base?: number | string | null) =>
    base == null || base === ""
      ? ""
      : String(Number((toDisplayExact(base)?.amount ?? Number(base)).toFixed(2)));
  const appliedMin = shown(applied(names.min));
  const appliedMax = shown(applied(names.max));
  const [min, setMin] = useState(appliedMin);
  const [max, setMax] = useState(appliedMax);
  useEffect(() => {
    setMin(appliedMin);
    setMax(appliedMax);
  }, [appliedMin, appliedMax]);

  const others = selected.filter(
    ([name]) => name !== names.min && name !== names.max,
  );
  // Not rounded to the cent: that would move the limit the shopper typed
  const toBase = (value: string) =>
    Number(
      (
        convertExact(value, display, baseCurrency, rateOf)?.amount ??
        Number(value)
      ).toFixed(6),
    );
  const apply = (e: React.FormEvent) => {
    e.preventDefault();
    const param = (name: string, value: string): FilterParam[] =>
      value === "" || !(Number(value) >= 0)
        ? []
        : [[name, String(toBase(value))]];
    // Typed the wrong way round
    const swap = min !== "" && max !== "" && Number(min) > Number(max);
    const [from, to] = swap ? [max, min] : [min, max];
    setMin(from);
    setMax(to);
    onChange([...others, ...param(names.min, from), ...param(names.max, to)]);
  };

  const inputClass =
    "h-[36px] w-full min-w-0 border border-line bg-card-bg px-2 text-[13px] text-text-secondary focus:border-confirmation focus:outline-none";
  return (
    <form onSubmit={apply} className="space-y-2">
      <div className="flex items-center gap-2">
        <input
          type="number"
          min={0}
          step="any"
          value={min}
          onChange={(e) => setMin(e.target.value)}
          placeholder={shown(filter.min) || "Min"}
          aria-label={`Minimum price (${display})`}
          className={inputClass}
        />
        <span className="text-text-subtle">-</span>
        <input
          type="number"
          min={0}
          step="any"
          value={max}
          onChange={(e) => setMax(e.target.value)}
          placeholder={shown(filter.max) || "Max"}
          aria-label={`Maximum price (${display})`}
          className={inputClass}
        />
      </div>
      <button
        type="submit"
        className="h-[36px] w-full border border-line text-[13px] text-text-secondary hover:border-confirmation"
      >
        Apply
      </button>
    </form>
  );
};

const ValueList = ({
  filter,
  selected,
  onChange,
}: SelectionProps & { filter: ListingFilter }) => {
  const [showAll, setShowAll] = useState(false);
  const name = `filters[${filter.key}][]`;
  const values = filter.values ?? [];
  const limit = filter.itemsToShow || DEFAULT_ITEMS;
  const isChosen = (value: string) =>
    selected.some(([n, v]) => n === name && v === value);
  const toggle = (value: string) =>
    onChange(
      isChosen(value)
        ? selected.filter(([n, v]) => n !== name || v !== value)
        : [...selected, [name, value]],
    );

  return (
    <>
      <ul className="space-y-1.5">
        {(showAll ? values : values.slice(0, limit)).map((item) => {
          const value = String(item.value);
          return (
            <li key={value}>
              <label className="flex cursor-pointer items-center gap-2 text-[13px] text-text-secondary">
                <input
                  type="checkbox"
                  checked={isChosen(value)}
                  onChange={() => toggle(value)}
                  className="size-4 shrink-0 accent-confirmation"
                />
                <span className="min-w-0 wrap-break-word">
                  {item.label}
                  {filter.showProductCount && item.count != null && (
                    <span className="text-text-subtle"> ({item.count})</span>
                  )}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      {values.length > limit && (
        <button
          type="button"
          onClick={() => setShowAll((all) => !all)}
          className="mt-2 text-[13px] text-text-secondary underline"
        >
          {showAll ? "Show less" : "Show more"}
        </button>
      )}
    </>
  );
};

const FilterSection = ({
  filter,
  ...selection
}: SelectionProps & { filter: ListingFilter }) => {
  const [open, setOpen] = useState(!filter.isCollapsed);
  return (
    <div className="border-b border-line py-3">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((isOpen) => !isOpen)}
        className="flex w-full items-center justify-between text-left text-[15px] text-text-secondary"
      >
        {filter.displayName}
        <ChevronDown
          size={16}
          className={cn("transition-transform", open && "rotate-180")}
        />
      </button>
      {open && (
        <div className="mt-3">
          {filter.type === "price" ? (
            <PriceRange filter={filter} {...selection} />
          ) : (
            <ValueList filter={filter} {...selection} />
          )}
        </div>
      )}
    </div>
  );
};

// The filters set up in the dashboard (Products > Filtering), in its order
const FilterPanel = ({
  filters,
  selected,
  onChange,
  className,
}: SelectionProps & { filters: ListingFilter[]; className?: string }) => {
  const shown = filters.filter(
    (filter) => filter.type === "price" || filter.values?.length,
  );
  if (!shown.length && !selected.length) return null;
  return (
    <section aria-label="Filters" className={className}>
      <div className="flex items-baseline justify-between">
        <h2 className="text-xl text-text-secondary">Filter by</h2>
        {selected.length > 0 && (
          <button
            type="button"
            onClick={() => onChange([])}
            className="text-[13px] text-text-secondary underline"
          >
            Clear all
          </button>
        )}
      </div>
      {shown.map((filter) => (
        <FilterSection
          key={filter.key}
          filter={filter}
          selected={selected}
          onChange={onChange}
        />
      ))}
    </section>
  );
};

// Small screens have no sidebar: the same panel, folded above the list
export const MobileFilters = ({
  className,
  showPanel = true,
  children,
  ...props
}: SelectionProps & {
  filters: ListingFilter[];
  className?: string;
  showPanel?: boolean;
  // More filters, under the panel
  children?: React.ReactNode;
}) => {
  if (!props.filters.length && !props.selected.length && !children) return null;
  // A range's minimum and maximum are one filter
  const count = new Set(
    props.selected.map(([name, value]) =>
      name.endsWith("[]") ? name + value : name.replace(/\[(min|max)\]$/, ""),
    ),
  ).size;
  return (
    <details className={cn("mb-4 border border-line p-3", className)}>
      <summary className="cursor-pointer text-[15px] text-text-secondary">
        Filters{count > 0 && ` (${count})`}
      </summary>
      {showPanel && <FilterPanel {...props} className="mt-3" />}
      {children && <div className="mt-3">{children}</div>}
    </details>
  );
};

export default FilterPanel;
