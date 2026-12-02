"use client";

import { useRef, type ReactNode } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import type { LucideIcon } from "lucide-react";
import { Button } from "../components/ui/button";
import { cn } from "../utils";
import { OverlayError, OverlayHeader, OverlayScrim, centeredFrameClass, footerButtonClass, footerClass } from "./overlay-parts";
import type { OverlayTone } from "./overlay-visuals";

export type ConfirmDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The question, e.g. "Archive HIMAP Word Scramble?". */
  title: string;
  /** One sentence on what happens. */
  description?: ReactNode;
  /** Names the action: "Archive game", never "Confirm". */
  actionLabel: string;
  cancelLabel?: string;
  /** "danger" when something is lost: the action turns red and focus starts on Cancel. */
  tone?: "default" | "danger";
  busy?: boolean;
  busyLabel?: string;
  error?: string | null;
  onAction: () => void;
  /** Holds the action until the content is complete, such as a reason that must be written. */
  actionDisabled?: boolean;
  /** The tinted icon tile that says the stakes before a word is read; red with `tone="danger"`. */
  icon?: LucideIcon;
  /** Overrides the tile's colour, such as "warning" for a double booking. */
  iconTone?: OverlayTone;
  /** Rare extra content between the sentence and the buttons, such as alternatives to choose instead. */
  children?: ReactNode;
};

/** A yes-or-no before something that matters. Centered on wide screens, a bottom sheet on phones. */
export function ConfirmDialog({ open, onOpenChange, title, description, actionLabel, cancelLabel = "Cancel", tone = "default", busy = false, busyLabel, error, onAction, actionDisabled = false, icon, iconTone, children }: ConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const actionRef = useRef<HTMLButtonElement>(null);
  return (
    <DialogPrimitive.Root open={open} onOpenChange={(next) => { if (!busy) onOpenChange(next); }}>
      <DialogPrimitive.Portal>
        <OverlayScrim />
        <DialogPrimitive.Content
          className={cn(centeredFrameClass, "sm:max-w-[420px]")}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            (tone === "danger" ? cancelRef : actionRef).current?.focus();
          }}
        >
          <OverlayHeader title={title} description={description} icon={icon} iconTone={iconTone ?? (tone === "danger" ? "danger" : "primary")} className={icon ? "pt-6" : undefined} />
          {children ? <div className="overflow-y-auto px-5 pb-4 max-sm:px-4">{children}</div> : null}
          <OverlayError error={error} />
          <div className={cn(footerClass, "justify-end border-t-0 pt-1")}>
            <Button ref={cancelRef} type="button" variant="outline" disabled={busy} onClick={() => onOpenChange(false)} className={footerButtonClass}>{cancelLabel}</Button>
            <Button ref={actionRef} type="button" variant={tone === "danger" ? "destructive" : "default"} disabled={busy || actionDisabled} onClick={onAction} className={footerButtonClass}>
              {busy ? busyLabel ?? actionLabel : actionLabel}
            </Button>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
