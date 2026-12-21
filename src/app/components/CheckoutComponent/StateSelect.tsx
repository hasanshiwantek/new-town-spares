"use client";

import { cn } from "@/lib/utils";
import React from "react";

interface StateSelectProps {
  id?: string;
  name?: string;
  value: string | undefined | null;
  onChange: (code: string) => void;
  onBlur?: () => void;
  states: Array<{ name: string; code: string }>;
  disabled?: boolean;
  hasError?: boolean;
  className?: string;
}

// State/Province picker for checkout. A native <select>: typing "Tex" jumps
// to Texas and Enter keeps it, and the list doesn't scroll back while open.
// The custom dropdown it replaces could save a different state from the one
// picked (QA: Texas picked, Arkansas saved; "Texas" + Enter gave Alabama).
const StateSelect = React.forwardRef<HTMLSelectElement, StateSelectProps>(
  (
    {
      id,
      name,
      value,
      onChange,
      onBlur,
      states,
      disabled,
      hasError,
      className,
    },
    ref,
  ) => (
    <select
      ref={ref}
      id={id}
      name={name}
      value={value ?? ""}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onBlur}
      aria-invalid={hasError || undefined}
      className={cn(
        "w-full h-[45px] px-3 text-[13px] bg-card-bg text-text-secondary rounded-[4px] border border-line focus:outline-none focus:border-text-secondary disabled:opacity-50",
        className,
        hasError && "border-confirmation!",
      )}
    >
      <option value="" disabled>
        Select state/province
      </option>
      {states.map((state) => (
        <option key={state.code} value={state.code}>
          {state.name}
        </option>
      ))}
    </select>
  ),
);
StateSelect.displayName = "StateSelect";

export default StateSelect;
