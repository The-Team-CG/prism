"use client";

import * as React from "react";
import { CheckIcon, ChevronDownIcon } from "lucide-react";
import { cn } from "../../utils";
import { comboboxMatchScore } from "./combobox-match";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "./command";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

type ComboboxOption = { value: string; label: string };
type ComboboxGroup = { label: string; keywords?: string[]; options: ComboboxOption[] };

function Combobox({
  id,
  value,
  onValueChange,
  groups,
  placeholder,
  searchPlaceholder = "Search",
  emptyText = "Nothing matches that.",
  disabled,
  className,
  "aria-describedby": describedBy,
}: {
  id?: string;
  value: string;
  onValueChange: (value: string) => void;
  groups: ComboboxGroup[];
  placeholder: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  className?: string;
  "aria-describedby"?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const listId = React.useId();
  const selected = groups.flatMap((group) => group.options).find((option) => option.value === value);
  const choose = (next: string) => {
    onValueChange(next);
    setOpen(false);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-describedby={describedBy}
          disabled={disabled}
          data-slot="combobox-trigger"
          className={cn(
            "flex h-10 w-full items-center justify-between gap-2 rounded-md border border-input bg-input-background px-3 py-2 text-left text-sm outline-none transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50",
            className,
          )}
        >
          <span className={cn("line-clamp-1", selected ? "" : "text-muted-foreground")}>{selected?.label ?? placeholder}</span>
          <ChevronDownIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--radix-popover-trigger-width) min-w-64 p-0">
        <Command filter={comboboxMatchScore}>
          <CommandInput placeholder={searchPlaceholder} className="max-sm:text-base" />
          <CommandList id={listId} className="max-h-80">
            <CommandEmpty>{emptyText}</CommandEmpty>
            {groups.map((group) => (
              <CommandGroup key={group.label} heading={group.label}>
                {group.options.map((option) => (
                  <CommandItem key={option.value} value={option.label} keywords={[group.label, ...(group.keywords ?? [])]} onSelect={() => choose(option.value)}>
                    <span className="flex-1">{option.label}</span>
                    {option.value === value ? <CheckIcon aria-hidden className="size-4 text-primary" /> : null}
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

export { Combobox };
export type { ComboboxGroup, ComboboxOption };
