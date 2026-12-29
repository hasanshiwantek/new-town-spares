import { cn } from "@/lib/utils";

// The "Backorder details" switch of the order summaries (checkout and the
// order confirmation page)
const BackorderDetailsSwitch = ({
  checked,
  onChange,
  className,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  className?: string;
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className={cn(
      "ml-auto mt-3 flex items-center gap-2 px-[19.5px] text-[13px] text-text-secondary",
      className,
    )}
  >
    Backorder details
    <span
      aria-hidden="true"
      className={cn(
        "flex h-5 w-9 items-center rounded-full bg-icon-muted p-0.5 transition-colors",
        checked && "bg-surface-charcoal",
      )}
    >
      <span
        className={cn(
          "size-4 rounded-full bg-card-bg transition-transform",
          checked && "translate-x-4",
        )}
      />
    </span>
  </button>
);

export default BackorderDetailsSwitch;
