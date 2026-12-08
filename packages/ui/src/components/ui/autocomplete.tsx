"use client";

import * as React from "react";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "../../utils";
import { Input } from "./input";

type AutocompleteProps = Omit<React.ComponentProps<typeof Input>, "value" | "onChange" | "role" | "list"> & {
  id: string;
  value: string;
  onValueChange: (value: string) => void;
  suggestions: readonly string[];
  suggestionsLabel: string;
  toggleLabel?: string;
  listClassName?: string;
  optionClassName?: string;
};

function nextIndex(key: string, index: number, count: number, expanded: boolean) {
  if (!expanded || index < 0) return key === "ArrowDown" ? 0 : count - 1;
  return Math.max(0, Math.min(count - 1, index + (key === "ArrowDown" ? 1 : -1)));
}

function Autocomplete({
  id,
  value,
  onValueChange,
  suggestions,
  suggestionsLabel,
  toggleLabel = `Show ${suggestionsLabel.toLowerCase()}`,
  className,
  listClassName,
  optionClassName,
  onKeyDown,
  ...inputProps
}: AutocompleteProps) {
  const [open, setOpen] = React.useState(false);
  const [activeIndex, setActiveIndex] = React.useState(-1);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const activeOptionRef = React.useRef<HTMLButtonElement>(null);
  const listId = `${id}-suggestions`;
  const expanded = open && suggestions.length > 0;
  const active = expanded ? suggestions[activeIndex] : undefined;

  React.useEffect(() => {
    activeOptionRef.current?.scrollIntoView({ block: "nearest" });
  }, [active]);

  function close() {
    setOpen(false);
    setActiveIndex(-1);
  }

  function choose(suggestion: string) {
    onValueChange(suggestion);
    inputRef.current?.focus();
    close();
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    onKeyDown?.(event);
    if (event.defaultPrevented || event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((index) => nextIndex(event.key, index, suggestions.length, expanded));
    } else if (event.key === "Enter" && active) {
      event.preventDefault();
      choose(active);
    } else if (event.key === "Escape" && expanded) {
      event.preventDefault();
      close();
    } else if (event.key === "Tab") {
      close();
    }
  }

  return (
    <div
      className="relative"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) close();
      }}
    >
      <Input
        {...inputProps}
        ref={inputRef}
        id={id}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={expanded}
        aria-controls={expanded ? listId : undefined}
        aria-activedescendant={active ? `${id}-option-${activeIndex}` : undefined}
        autoComplete="off"
        value={value}
        onFocus={(event) => {
          setOpen(true);
          inputProps.onFocus?.(event);
        }}
        onClick={(event) => {
          setOpen(true);
          inputProps.onClick?.(event);
        }}
        onChange={(event) => {
          onValueChange(event.target.value);
          setActiveIndex(-1);
          setOpen(true);
        }}
        onKeyDown={handleKeyDown}
        className={cn("pr-10", className)}
      />
      <button
        type="button"
        tabIndex={-1}
        aria-label={toggleLabel}
        aria-expanded={expanded}
        disabled={inputProps.disabled}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          inputRef.current?.focus();
          setOpen(!open);
          setActiveIndex(-1);
        }}
        className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-md text-muted-foreground hover:text-foreground disabled:opacity-50"
      >
        <ChevronDown aria-hidden="true" className="size-4" />
      </button>
      {expanded ? (
        <ul
          id={listId}
          role="listbox"
          aria-label={suggestionsLabel}
          className={cn("absolute left-0 top-full z-50 mt-1 max-h-60 w-full min-w-48 overflow-y-auto overscroll-contain rounded-lg border border-border-strong bg-popover p-1 text-sm text-popover-foreground shadow-md", listClassName)}
        >
          {suggestions.map((suggestion, index) => (
            <li key={suggestion} role="none">
              <button
                ref={index === activeIndex ? activeOptionRef : undefined}
                id={`${id}-option-${index}`}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={suggestion === value}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(suggestion)}
                className={cn(
                  "flex min-h-9 w-full items-center justify-between gap-2 rounded-md px-3 py-1.5 text-left hover:bg-primary-soft focus-visible:bg-primary-soft focus-visible:outline-none",
                  index === activeIndex && "bg-primary-soft",
                  optionClassName,
                )}
              >
                {suggestion}
                {suggestion === value ? <Check aria-hidden="true" className="size-4 shrink-0 text-primary" /> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export { Autocomplete };
