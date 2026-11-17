"use client";

import { useState, type InputHTMLAttributes } from "react";

/** "7,5" and "7.5" both mean 7.5. Empty is undefined; anything that is not a plain decimal number is ignored. */
export function parseDecimal(text: string): number | undefined | null {
  const normalized = text.trim().replace(",", ".");
  if (normalized === "") return undefined;
  if (!/^\d*\.?\d*$/.test(normalized) || normalized === ".") return null;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

/**
 * Text input with a decimal keypad that accepts a comma or a period as the decimal separator (iOS shows "," for
 * Swedish). While focused it keeps exactly what was typed ("37," or "37.") so the separator does not vanish; the
 * parsed number is reported on every valid change.
 */
export function DecimalInput({ value, onValue, onFocus, onBlur, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> & {
  value: number | undefined;
  onValue: (value: number | undefined) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? (typeof value === "number" && Number.isFinite(value) ? String(value) : "");
  return <input
    {...rest}
    type="text"
    inputMode="decimal"
    autoComplete="off"
    value={shown}
    onFocus={(event) => { setDraft(shown); onFocus?.(event); }}
    onBlur={(event) => { setDraft(null); onBlur?.(event); }}
    onChange={(event) => {
      const text = event.target.value;
      const parsed = parseDecimal(text);
      if (parsed === null) return;
      setDraft(text);
      onValue(parsed);
    }}
  />;
}
