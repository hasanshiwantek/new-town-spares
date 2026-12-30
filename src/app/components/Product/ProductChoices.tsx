"use client";
import {
  isListType,
  type ChoiceValue,
  type ProductChoice,
  type ProductSelection,
  type Selection,
} from "@/hooks/useProductSelection";
import { cn } from "@/lib/utils";
import { errorMessage } from "@/utils/message";
import { useState } from "react";

const fieldClass =
  "w-full border border-line bg-card-bg px-3 py-2 text-[14px] text-text-secondary focus:border-confirmation focus:outline-none";

type FieldProps = {
  choice: ProductChoice;
  selection?: Selection;
  onPick: (selection: Selection | null) => void;
};

const Swatch = ({ value }: { value: ChoiceValue }) => {
  const colors = value.swatchColors ?? [];
  // The merchant's own colours, so they can't come from globals.css
  const background = value.swatchImageUrl
    ? `center / cover url("${encodeURI(value.swatchImageUrl)}")`
    : colors.length > 1
      ? `linear-gradient(90deg, ${colors
          .map(
            (color, i) =>
              `${color} ${(i * 100) / colors.length}% ${((i + 1) * 100) / colors.length}%`,
          )
          .join(", ")})`
      : colors[0];
  return <span className="block size-7" style={{ background }} />;
};

const ListField = ({ choice, selection, onPick }: FieldProps) => {
  const values = (choice.values ?? []).filter((value) => !value.isHidden);
  const chosen =
    selection && "valueId" in selection ? selection.valueId : undefined;
  const pick = (valueId: number) => onPick({ optionId: choice.id, valueId });

  if (choice.type === "dropdown") {
    return (
      <select
        value={chosen ?? ""}
        onChange={(e) =>
          e.target.value ? pick(Number(e.target.value)) : onPick(null)
        }
        aria-label={choice.displayName}
        className={fieldClass}
      >
        <option value="">Choose an option</option>
        {values.map((value) => (
          <option
            key={value.id}
            value={value.id}
            disabled={value.isMarkedOutOfStock}
          >
            {value.label}
            {value.isMarkedOutOfStock && " (Out of stock)"}
          </option>
        ))}
      </select>
    );
  }

  const isBox = choice.type === "swatch" || choice.type === "rectangleList";
  return (
    <div className={cn("flex flex-wrap gap-2", !isBox && "flex-col")}>
      {values.map((value) => (
        <label
          key={value.id}
          title={value.isMarkedOutOfStock ? `${value.label} (Out of stock)` : value.label}
          className={cn(
            "cursor-pointer text-[14px] text-text-secondary",
            isBox
              ? "border border-line p-1 has-focus-visible:outline-2"
              : "flex items-center gap-2",
            choice.type === "rectangleList" && "min-w-10 px-3 py-2 text-center",
            isBox && chosen === value.id && "border-confirmation",
            value.isMarkedOutOfStock &&
              "cursor-not-allowed text-text-disabled line-through opacity-50",
          )}
        >
          <input
            type="radio"
            name={`choice-${choice.id}`}
            checked={chosen === value.id}
            disabled={value.isMarkedOutOfStock}
            onChange={() => pick(value.id)}
            className={cn("accent-confirmation", isBox && "sr-only")}
          />
          {choice.type === "swatch" ? (
            <>
              <Swatch value={value} />
              <span className="sr-only">{value.label}</span>
            </>
          ) : (
            value.label
          )}
        </label>
      ))}
      {/* An optional choice can be taken back */}
      {!choice.isRequired && chosen !== undefined && (
        <button
          type="button"
          onClick={() => onPick(null)}
          className="self-center text-left text-[13px] text-text-subtle underline"
        >
          Clear
        </button>
      )}
    </div>
  );
};

const FileField = ({
  choice,
  selection,
  onPick,
  uploadFile,
}: FieldProps & Pick<ProductSelection, "uploadFile">) => {
  const [uploading, setUploading] = useState(false);
  const handleFile = async (file?: File) => {
    onPick(null);
    if (!file) return;
    setUploading(true);
    try {
      await uploadFile(choice.id, file);
    } catch (err) {
      errorMessage((err as Error).message);
    } finally {
      setUploading(false);
    }
  };
  return (
    <>
      <input
        type="file"
        aria-label={choice.displayName}
        disabled={uploading}
        onChange={(e) => handleFile(e.target.files?.[0])}
        className={fieldClass}
      />
      <p aria-live="polite" className="text-[12px] text-text-subtle">
        {uploading ? "Uploading..." : selection ? "File uploaded" : ""}
      </p>
    </>
  );
};

// Keeps the text as typed: "1.0" as a number is 1, which would rewrite the
// field on the way to 1.05
const NumberField = ({ choice, selection, onPick }: FieldProps) => {
  const [text, setText] = useState(
    selection && "value" in selection ? String(selection.value) : "",
  );
  return (
    <input
      type="number"
      step="any"
      value={text}
      aria-label={choice.displayName}
      onChange={(e) => {
        const typed = e.target.value;
        setText(typed);
        onPick(
          typed === "" ? null : { optionId: choice.id, value: Number(typed) },
        );
      }}
      className={fieldClass}
    />
  );
};

const ValueField = ({ choice, selection, onPick }: FieldProps) => {
  const value = selection && "value" in selection ? selection.value : undefined;
  const { id, type, displayName, values } = choice;

  if (type === "checkbox") {
    return (
      <label className="flex cursor-pointer items-center gap-2 text-[14px] text-text-secondary">
        <input
          type="checkbox"
          checked={value === true}
          onChange={(e) =>
            onPick(e.target.checked ? { optionId: id, value: true } : null)
          }
          className="size-4 accent-confirmation"
        />
        {values?.[0]?.label || "Yes"}
      </label>
    );
  }

  const change = (text: string) =>
    onPick(text.trim() === "" ? null : { optionId: id, value: text });
  const shared = {
    value: String(value ?? ""),
    "aria-label": displayName,
    className: fieldClass,
  };
  return type === "multiLineTextField" ? (
    <textarea {...shared} rows={3} onChange={(e) => change(e.target.value)} />
  ) : (
    <input
      {...shared}
      type={type === "dateField" ? "date" : "text"}
      onChange={(e) => change(e.target.value)}
    />
  );
};

// The product's options and modifiers, in the order set in the dashboard
const ProductChoices = ({
  selection: { choices, picked, pick, uploadFile },
}: {
  selection: Pick<
    ProductSelection,
    "choices" | "picked" | "pick" | "uploadFile"
  >;
}) => {
  if (!choices.length) return null;
  return (
    <div className="mt-4 space-y-4">
      {choices.map((choice) => {
        const props = {
          choice,
          selection: picked[choice.id],
          onPick: (selection: Selection | null) => pick(choice.id, selection),
        };
        return (
          <div key={choice.id}>
            <p className="mb-1.5 text-[14px] text-text-secondary">
              {choice.displayName}:{" "}
              {choice.isRequired && (
                <span className="text-[12px] text-text-subtle">(Required)</span>
              )}
            </p>
            {isListType(choice.type) ? (
              <ListField {...props} />
            ) : choice.type === "fileUpload" ? (
              <FileField {...props} uploadFile={uploadFile} />
            ) : choice.type === "numbersOnlyTextField" ? (
              <NumberField {...props} />
            ) : (
              <ValueField {...props} />
            )}
          </div>
        );
      })}
    </div>
  );
};

export default ProductChoices;
