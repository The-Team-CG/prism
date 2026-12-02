"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { FileText, Upload, type LucideIcon } from "lucide-react";
import { cn } from "../utils";

/** What an overlay is about, said by colour before a word is read: money, a warning, losing something. */
export type OverlayTone = "primary" | "success" | "warning" | "danger" | "info" | "neutral";

const TONE: Record<OverlayTone, string> = {
  primary: "bg-primary-soft text-primary",
  success: "bg-success-soft text-success",
  warning: "bg-attention-soft text-attention",
  danger: "bg-danger-soft text-danger ring-[6px] ring-danger-soft/50",
  info: "bg-info-soft text-info",
  neutral: "bg-muted text-muted-foreground",
};

/** The tinted icon tile at the start of an overlay's header. */
export function OverlayIcon({ icon: Icon, tone = "primary", className }: { icon: LucideIcon; tone?: OverlayTone; className?: string }) {
  return (
    <span aria-hidden className={cn("grid size-10 shrink-0 place-items-center rounded-xl", TONE[tone], className)}>
      <Icon className="size-5" />
    </span>
  );
}

/**
 * The amount a money form is about, as its headline: the figure, what it is, and how much of the total is paid.
 * Sits in a band under the header.
 */
export function AmountHero({ amount, label, caption, progress }: {
  amount: string;
  /** Beside the figure, such as "due Dec 4". */
  label?: ReactNode;
  /** Under the bar, such as "₱604,800 of ₱1,209,600 paid". */
  caption?: ReactNode;
  /** Paid share of the total, 0 to 1. */
  progress?: number;
}) {
  return (
    <div className="flex flex-col gap-2 border-b border-border bg-background/70 px-5 py-4 max-sm:px-4">
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-heading text-[28px] leading-none font-bold tracking-tight text-foreground tabular-nums">{amount}</span>
        {label ? <span className="text-sm text-muted-foreground">{label}</span> : null}
      </div>
      {progress !== undefined ? (
        <div className="h-1.5 overflow-hidden rounded-full bg-muted" role="presentation">
          <div className="h-full rounded-full bg-success" style={{ width: `${Math.max(0, Math.min(1, progress)) * 100}%` }} />
        </div>
      ) : null}
      {caption ? <p className="text-xs text-muted-foreground">{caption}</p> : null}
    </div>
  );
}

export type ChoiceOption<Value extends string> = { value: Value; label: string; icon?: LucideIcon; description?: ReactNode; aside?: ReactNode };

/** A choice as cards to tap, each with its icon, instead of a dropdown. */
export function ChoiceCards<Value extends string>({ label, options, value, onChange, columns = 3, className }: {
  /** Names the group for screen readers; show a visible label beside it. */
  label: string;
  options: readonly ChoiceOption<Value>[];
  value: Value | null;
  onChange: (value: Value) => void;
  columns?: 2 | 3 | 4;
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("grid gap-2", columns === 2 ? "grid-cols-2" : columns === 4 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3", className)}>
      {options.map((option) => {
        const selected = value === option.value;
        const Icon = option.icon;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              "flex min-h-12 flex-col items-start gap-1.5 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              selected ? "border-primary bg-primary-soft shadow-[inset_0_0_0_1px_var(--primary)]" : "border-border bg-card hover:bg-muted/50",
            )}
          >
            <span className="flex w-full items-center justify-between gap-2">
              {Icon ? <Icon aria-hidden className={cn("size-[18px]", selected ? "text-primary" : "text-muted-foreground")} /> : null}
              {option.aside ? <span className="text-xs font-semibold tabular-nums text-foreground">{option.aside}</span> : null}
            </span>
            <span className="font-semibold text-foreground">{option.label}</span>
            {option.description ? <span className="text-xs text-muted-foreground">{option.description}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

const sizeLabel = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/** A picked file as you will send it: a thumbnail for an image, its type for anything else. */
function FileThumb({ file }: { file: File }) {
  const [url, setUrl] = useState<string | null>(null);
  const image = file.type.startsWith("image/");
  useEffect(() => {
    if (!image) return;
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file, image]);
  if (image && url) return <img src={url} alt="" className="size-12 shrink-0 rounded-lg object-cover ring-1 ring-border" />;
  const extension = file.name.split(".").pop()?.slice(0, 4).toUpperCase() || "FILE";
  return (
    <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-lg bg-info-soft text-info">
      {extension === "PDF" ? <FileText className="size-5" /> : <span className="text-[10px] font-bold">{extension}</span>}
    </span>
  );
}

/**
 * A file field as a drop zone: drag a file on, or choose one, and see what you picked. The native input stays labelled
 * for keyboards and screen readers.
 */
export function FileDrop({ label, file, accept, hint, onFile, required, id }: {
  label: string;
  file: File | null;
  accept?: string;
  hint?: ReactNode;
  onFile: (file: File | null) => void;
  required?: boolean;
  id?: string;
}) {
  const fallbackId = useId();
  const inputId = id ?? fallbackId;
  const [over, setOver] = useState(false);
  return (
    <div className="grid gap-1.5">
      <label htmlFor={inputId} className="text-sm font-medium text-foreground">{label}</label>
      <label
        htmlFor={inputId}
        onDragOver={(event) => { event.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setOver(false);
          const dropped = event.dataTransfer.files?.[0];
          if (dropped) onFile(dropped);
        }}
        className={cn(
          "flex min-h-16 cursor-pointer items-center gap-3 rounded-xl border-[1.5px] border-dashed px-3 py-3 text-sm transition-colors",
          over ? "border-primary bg-primary-soft" : "border-border bg-card hover:bg-muted/40",
        )}
      >
        {file ? <FileThumb file={file} /> : <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground"><Upload className="size-5" /></span>}
        <span className="min-w-0 flex-1">
          {file ? (
            <>
              <span className="block truncate font-semibold text-foreground">{file.name}</span>
              <span className="block text-xs text-muted-foreground">{sizeLabel(file.size)} · choose another to replace it</span>
            </>
          ) : (
            <>
              <span className="block font-semibold text-foreground">Drop a file here, or <span className="text-primary">choose one</span></span>
              {hint ? <span className="block text-xs text-muted-foreground">{hint}</span> : null}
            </>
          )}
        </span>
      </label>
      <input id={inputId} type="file" accept={accept} required={required} className="sr-only" onChange={(event) => onFile(event.target.files?.[0] ?? null)} />
    </div>
  );
}

const AVATAR_COLOURS = ["bg-[#5b8def]", "bg-[#e3826a]", "bg-[#8a6fd1]", "bg-[#3aa38a]", "bg-[#d4a23a]", "bg-[#c4517d]"];
const initialsOf = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "?";

/** A person as their initials on a colour that stays the same for the same name. */
export function Avatar({ name, className }: { name: string; className?: string }) {
  const colour = AVATAR_COLOURS[[...name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % AVATAR_COLOURS.length];
  return <span aria-hidden className={cn("grid size-9 shrink-0 place-items-center rounded-full text-xs font-bold text-white", colour, className)}>{initialsOf(name)}</span>;
}

export type Fact = { icon?: LucideIcon; label: string; value: ReactNode };

/** A record's key facts, two to a row, each with a small icon. */
export function FactGrid({ facts }: { facts: readonly Fact[] }) {
  if (!facts.length) return null;
  return (
    <dl className="grid gap-3 sm:grid-cols-2">
      {facts.map(({ icon: Icon, label, value }) => (
        <div key={label} className="flex min-w-0 items-center gap-3">
          {Icon ? <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground"><Icon className="size-4" /></span> : null}
          <div className="min-w-0">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="truncate text-sm font-semibold text-foreground">{value}</dd>
          </div>
        </div>
      ))}
    </dl>
  );
}

/** "NOV / 5" on a white tile, for a record's date over its cover. */
export function DateTile({ date }: { date: string }) {
  const value = new Date(date.length === 10 ? `${date}T00:00:00` : date);
  if (Number.isNaN(value.getTime())) return null;
  return (
    <span className="grid size-14 place-items-center rounded-2xl bg-card text-center shadow-md ring-1 ring-black/5">
      <span className="leading-none">
        <span className="block text-[10px] font-bold text-primary">{value.toLocaleString("en-US", { month: "short" }).toUpperCase()}</span>
        <span className="mt-0.5 block font-heading text-xl font-bold text-foreground">{value.getDate()}</span>
      </span>
    </span>
  );
}
