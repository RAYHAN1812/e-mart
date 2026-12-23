"use client";
import { useState } from "react";
import { Input } from "@/components/ui/input";

/** A whole number that may be empty (automatic). A number outside the limits is brought back inside them on leaving. */
export function NumberBox({
  label,
  name,
  value,
  min,
  max,
  disabled,
  onChange,
}: {
  label: string;
  /** What a screen reader says, when the label alone is not clear. */
  name?: string;
  value: number | null;
  min: number;
  max: number;
  disabled: boolean;
  onChange: (n: number | null) => void;
}) {
  /** What is being typed; null while nobody is typing. */
  const [text, setText] = useState<string | null>(null);
  const read = (t: string) => {
    const n = Math.round(Number(t));
    return t.trim() === "" || Number.isNaN(n) ? null : Math.min(max, Math.max(min, n));
  };
  return (
    <label className="grid content-end gap-1 text-xs">
      {label}
      <Input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        className="h-9"
        placeholder="Auto"
        aria-label={name}
        value={text ?? value ?? ""}
        disabled={disabled}
        onChange={(e) => {
          setText(e.target.value);
          const n = Number(e.target.value);
          // Half-typed numbers don't jump around on the page.
          if (e.target.value === "" || (n >= min && n <= max)) onChange(read(e.target.value));
        }}
        onBlur={() => {
          if (text !== null) onChange(read(text));
          setText(null);
        }}
      />
    </label>
  );
}
