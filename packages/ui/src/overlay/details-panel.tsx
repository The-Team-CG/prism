"use client";

import { useRef, type KeyboardEvent, type ReactNode } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { XIcon, type LucideIcon } from "lucide-react";
import { cn } from "../utils";
import { OverlayHeader, OverlayScrim, useWideScreen } from "./overlay-parts";
import type { OverlayTone } from "./overlay-visuals";

export type DetailsPanelProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** At most one line of facts under the title. */
  description?: ReactNode;
  /** State worth seeing first, such as "20 days late"; it sits above the title, inside the header. */
  status?: ReactNode;
  /** The record's actions; editing opens a Form rather than editing in the panel. */
  footer?: ReactNode;
  /** Wider records, such as an inquiry under review or a file preview. */
  size?: "md" | "lg";
  /** Small controls beside the title, such as previous and next. */
  headerAction?: ReactNode;
  /** The tinted icon tile in the header, for records without a cover. */
  icon?: LucideIcon;
  iconTone?: OverlayTone;
  /** The record's picture across the top, such as the event's cover; the close button sits on it. */
  cover?: ReactNode;
  /** Overlaps the cover's lower edge, such as a `DateTile`. */
  coverBadge?: ReactNode;
  /** Keys for the panel as a whole, such as arrows that step through a list. */
  onKeyDown?: (event: KeyboardEvent<HTMLDivElement>) => void;
  children: ReactNode;
};

/** The panel's width, and the matching room a page leaves for it, from one place. */
const PANEL_WIDTH = { md: "sm:max-w-[480px]", lg: "sm:max-w-[640px]" } as const;
const PANEL_ROOM = { md: "lg:pr-[480px]", lg: "lg:pr-[640px]" } as const;

/**
 * The page behind an open details panel. On desktop it keeps the panel's width free so the list stays readable beside
 * the record instead of under it; pass the same `size` as the panel.
 */
export function BesideDetailsPanel({ open, size = "md", className, children }: { open: boolean; size?: DetailsPanelProps["size"]; className?: string; children: ReactNode }) {
  return <div className={cn(className, open && PANEL_ROOM[size])}>{children}</div>;
}

/**
 * One record, looked at without leaving the list. On wide screens it sits at the right and the page stays usable, so
 * opening another record just swaps it; on phones it covers the screen.
 */
export function DetailsPanel({ open, onOpenChange, title, description, status, footer, size = "md", headerAction, onKeyDown, icon, iconTone, cover, coverBadge, children }: DetailsPanelProps) {
  const wide = useWideScreen();
  const bodyRef = useRef<HTMLDivElement>(null);
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange} modal={!wide}>
      <DialogPrimitive.Portal>
        {wide ? null : <OverlayScrim />}
        <DialogPrimitive.Content
          className={cn(
            "fixed z-50 flex flex-col bg-card text-foreground outline-none duration-200",
            "max-sm:inset-x-0 max-sm:bottom-0 max-sm:top-[max(0.75rem,env(safe-area-inset-top))] max-sm:rounded-t-2xl max-sm:shadow-2xl",
            "max-sm:data-[state=open]:animate-in max-sm:data-[state=open]:slide-in-from-bottom max-sm:data-[state=closed]:animate-out max-sm:data-[state=closed]:slide-out-to-bottom",
            "sm:inset-y-0 sm:right-0 sm:w-full sm:border-l sm:border-border sm:shadow-[-16px_0_48px_rgba(0,0,0,0.1)]",
            PANEL_WIDTH[size],
            "sm:data-[state=open]:animate-in sm:data-[state=open]:slide-in-from-right sm:data-[state=closed]:animate-out sm:data-[state=closed]:slide-out-to-right",
          )}
          // The panel takes focus so Esc and screen readers reach it, without jumping into its fields.
          onOpenAutoFocus={(event) => { event.preventDefault(); bodyRef.current?.focus(); }}
          // Clicking the page behind keeps the panel: picking another record replaces it, Esc or ✕ closes it.
          onInteractOutside={(event) => { if (wide) event.preventDefault(); }}
          onKeyDown={onKeyDown}
        >
          {cover ? (
            <div className="relative h-32 shrink-0 overflow-hidden max-sm:rounded-t-2xl [&>*:first-child]:h-full [&>*:first-child]:w-full">
              {cover}
              <button type="button" onClick={() => onOpenChange(false)} className="absolute top-3 right-3 grid size-9 place-items-center rounded-full bg-card/90 text-foreground shadow-sm backdrop-blur hover:bg-card focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                <XIcon className="size-4" aria-hidden />
                <span className="sr-only">Close</span>
              </button>
            </div>
          ) : null}
          {cover && coverBadge ? <div className="relative z-10 -mt-8 shrink-0 px-5 max-sm:px-4">{coverBadge}</div> : null}
          <OverlayHeader
            title={title}
            description={description}
            status={status}
            action={headerAction}
            icon={cover ? undefined : icon}
            iconTone={iconTone}
            onClose={cover ? undefined : () => onOpenChange(false)}
            className={cn("border-b border-border", cover && coverBadge ? "pt-3" : undefined)}
          />
          <div ref={bodyRef} tabIndex={-1} className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 py-4 outline-none max-sm:px-4">{children}</div>
          {footer ? (
            <div className="flex flex-wrap items-center gap-2 border-t border-border px-5 py-3.5 max-sm:px-4 max-sm:pb-[max(1rem,env(safe-area-inset-bottom))] max-sm:[&>*]:h-12 max-sm:[&>*]:flex-1">{footer}</div>
          ) : null}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
