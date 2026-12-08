"use client";

import * as React from "react";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { cn } from "../../utils";
import { buttonVariants } from "./button";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

const MONTHS = Array.from({ length: 12 }, (_, month) => ({
  short: new Intl.DateTimeFormat("en", { month: "short" }).format(new Date(2000, month, 1)),
  long: new Intl.DateTimeFormat("en", { month: "long" }).format(new Date(2000, month, 1)),
}));

function parseMonth(value: string): { year: number; month: number } | null {
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  if (!match) return null;
  const month = Number(match[2]) - 1;
  return month >= 0 && month < 12 ? { year: Number(match[1]), month } : null;
}

function monthValue(year: number, month: number) {
  return `${year}-${String(month + 1).padStart(2, "0")}`;
}

function MonthPicker({
  id,
  value,
  onValueChange,
  placeholder = "Any month",
  min,
  max,
  disabled,
  className,
  "aria-label": ariaLabel,
  "aria-describedby": describedBy,
}: {
  id?: string;
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  min?: string;
  max?: string;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
  "aria-describedby"?: string;
}) {
  const selected = parseMonth(value);
  const [open, setOpen] = React.useState(false);
  const [year, setYear] = React.useState(selected?.year ?? new Date().getFullYear());
  const outOfRange = (month: number) => {
    const candidate = monthValue(year, month);
    return Boolean((min && candidate < min) || (max && candidate > max));
  };
  const navClass = cn(buttonVariants({ variant: "ghost", size: "icon-sm" }), "text-primary hover:bg-primary-soft");

  function choose(next: string) {
    onValueChange(next);
    setOpen(false);
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) setYear(selected?.year ?? new Date().getFullYear());
        setOpen(next);
      }}
    >
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          disabled={disabled}
          aria-label={ariaLabel}
          aria-describedby={describedBy}
          data-slot="month-picker-trigger"
          className={cn(
            "flex h-10 w-full items-center justify-between gap-2 rounded-md border border-input bg-input-background px-3 py-2 text-left text-sm outline-none transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50",
            className,
          )}
        >
          <span className={cn("truncate", selected ? "" : "text-muted-foreground")}>
            {selected ? `${MONTHS[selected.month].long} ${selected.year}` : placeholder}
          </span>
          <CalendarDays aria-hidden className="size-4 shrink-0 text-primary" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-2">
        <div className="flex items-center justify-between pb-2">
          <button type="button" aria-label="Previous year" className={navClass} onClick={() => setYear(year - 1)}>
            <ChevronLeft aria-hidden className="size-4" />
          </button>
          <span aria-live="polite" className="text-sm font-semibold text-primary-deep">{year}</span>
          <button type="button" aria-label="Next year" className={navClass} onClick={() => setYear(year + 1)}>
            <ChevronRight aria-hidden className="size-4" />
          </button>
        </div>
        <div role="group" aria-label={`Months of ${year}`} className="grid grid-cols-3 gap-1">
          {MONTHS.map((month, index) => {
            const isSelected = selected?.year === year && selected.month === index;
            return (
              <button
                key={month.short}
                type="button"
                aria-label={`${month.long} ${year}`}
                aria-pressed={isSelected}
                disabled={outOfRange(index)}
                onClick={() => choose(monthValue(year, index))}
                className={cn(
                  "h-9 rounded-md text-sm transition-colors disabled:pointer-events-none disabled:opacity-35",
                  isSelected ? "bg-primary font-semibold text-primary-foreground" : "hover:bg-primary-soft",
                )}
              >
                {month.short}
              </button>
            );
          })}
        </div>
        {selected ? (
          <button
            type="button"
            onClick={() => choose("")}
            className="mt-2 flex w-full items-center justify-center gap-1 border-t border-border pt-2 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <X aria-hidden className="size-3" /> Clear
          </button>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

export { MonthPicker };
