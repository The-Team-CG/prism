"use client";

import * as React from "react";
import { Check } from "lucide-react";
import { cn } from "../../utils";
import { Input } from "./input";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

const DEFAULT_SWATCHES = [
  "#C01867", "#E4572E", "#F2A541", "#F4D35E", "#2A9D8F", "#1B998B",
  "#3A86FF", "#3D5A80", "#6A4C93", "#8338EC", "#111827", "#F9FAFB",
];

const HEX_COLOR = /^#[0-9A-F]{6}$/;

function normalizeHex(text: string) {
  const hex = text.trim().toUpperCase();
  return hex.startsWith("#") ? hex : `#${hex}`;
}

function ColorPicker({
  id,
  value,
  onValueChange,
  swatches = DEFAULT_SWATCHES,
  disabled,
  className,
  "aria-label": ariaLabel,
}: {
  id?: string;
  value: string;
  onValueChange: (value: string) => void;
  swatches?: string[];
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
}) {
  const [draft, setDraft] = React.useState(value);
  React.useEffect(() => setDraft(value), [value]);
  const draftHex = normalizeHex(draft);
  const draftValid = HEX_COLOR.test(draftHex);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          disabled={disabled}
          aria-label={ariaLabel ? `${ariaLabel}: ${value}` : value}
          data-slot="color-picker-trigger"
          className={cn(
            "flex h-10 w-full items-center gap-2 rounded-md border border-input bg-input-background px-2 text-left text-sm tabular-nums outline-none transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50",
            className,
          )}
        >
          <span aria-hidden className="size-6 shrink-0 rounded border border-border" style={{ backgroundColor: value }} />
          <span className="truncate">{value}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-60 space-y-3 p-3">
        <div role="group" aria-label="Colors" className="grid grid-cols-6 gap-2">
          {swatches.map((swatch) => (
            <button
              key={swatch}
              type="button"
              aria-label={swatch}
              aria-pressed={swatch === value}
              onClick={() => onValueChange(swatch)}
              className="grid size-7 place-items-center rounded-md border border-border outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
              style={{ backgroundColor: swatch }}
            >
              {swatch === value ? <Check aria-hidden className="size-4 text-white mix-blend-difference" /> : null}
            </button>
          ))}
        </div>
        <div className="grid gap-1 text-xs font-medium text-muted-foreground">
          Hex code
          <Input
            aria-label="Hex code"
            value={draft}
            maxLength={7}
            spellCheck={false}
            aria-invalid={!draftValid}
            onChange={(event) => {
              setDraft(event.target.value);
              const hex = normalizeHex(event.target.value);
              if (HEX_COLOR.test(hex)) onValueChange(hex);
            }}
            onBlur={() => setDraft(value)}
            className="h-9 font-mono uppercase"
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}

export { ColorPicker };
