"use client";

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { XIcon, type LucideIcon } from "lucide-react";
import { Button } from "../components/ui/button";
import { InlineError } from "../components/ui/error-state";
import { cn } from "../utils";
import { OverlayIcon, type OverlayTone } from "./overlay-visuals";

const WIDE_QUERY = "(min-width: 640px)";

function subscribeWide(onChange: () => void) {
  const media = window.matchMedia(WIDE_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

export function useWideScreen() {
  return useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE_QUERY).matches, () => false);
}

export function useDiscardGuard(open: boolean, dirty: boolean | undefined) {
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!open) setAsking(false);
  }, [open]);
  return {
    asking,
    keepEditing: () => setAsking(false),
    requestClose: () => {
      if (dirty && !asking) {
        setAsking(true);
        return false;
      }
      return true;
    },
  };
}

export function DiscardBar({ onKeep, onDiscard, className }: { onKeep: () => void; onDiscard: () => void; className?: string }) {
  return (
    <div role="alert" className={cn("flex flex-wrap items-center gap-2", className)}>
      <p className="mr-auto text-sm font-medium text-foreground">Discard your changes?</p>
      <Button type="button" variant="outline" onClick={onKeep} className="max-sm:h-12 max-sm:flex-1">Keep editing</Button>
      <Button type="button" variant="destructive" onClick={onDiscard} className="max-sm:h-12 max-sm:flex-1">Discard</Button>
    </div>
  );
}

export function OverlayHeader({ title, description, status, action, icon, iconTone, onClose, className }: {
  title: string;
  icon?: LucideIcon;
  iconTone?: OverlayTone;
  description?: ReactNode;
  status?: ReactNode;
  action?: ReactNode;
  onClose?: () => void;
  className?: string;
}) {
  return (
    <div className={cn("flex items-start gap-3 px-5 pt-5 pb-4 max-sm:px-4", className)}>
      {icon ? <OverlayIcon icon={icon} tone={iconTone} className="mt-0.5" /> : null}
      <div className="min-w-0 flex-1">
        {status ? <div className="mb-1.5">{status}</div> : null}
        <DialogPrimitive.Title className="font-heading text-lg leading-snug font-semibold tracking-tight text-foreground text-balance">{title}</DialogPrimitive.Title>
        {description ? (
          <DialogPrimitive.Description asChild><div className="mt-1 text-sm leading-6 text-muted-foreground">{description}</div></DialogPrimitive.Description>
        ) : (
          <DialogPrimitive.Description className="sr-only">{title}</DialogPrimitive.Description>
        )}
      </div>
      {action ? <div className="-mt-1 flex shrink-0 items-center gap-1">{action}</div> : null}
      {onClose ? (
        <button type="button" onClick={onClose} className="-mt-1 -mr-1.5 grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
          <XIcon className="size-4" aria-hidden />
          <span className="sr-only">Close</span>
        </button>
      ) : null}
    </div>
  );
}

export function OverlayError({ error }: { error?: string | null }) {
  return <InlineError message={error} className="mx-5 mb-3 max-sm:mx-4" />;
}

export function OverlayScrim() {
  return <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-foreground/40 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />;
}

export const centeredFrameClass = cn(
  "fixed z-50 flex flex-col overflow-hidden bg-card text-foreground shadow-2xl outline-none duration-200",
  "max-sm:inset-x-0 max-sm:bottom-0 max-sm:max-h-[92dvh] max-sm:rounded-t-2xl",
  "max-sm:data-[state=open]:animate-in max-sm:data-[state=open]:slide-in-from-bottom max-sm:data-[state=closed]:animate-out max-sm:data-[state=closed]:slide-out-to-bottom",
  "sm:top-1/2 sm:left-1/2 sm:max-h-[min(86dvh,860px)] sm:w-[calc(100%-2rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl",
  "sm:data-[state=open]:animate-in sm:data-[state=open]:fade-in-0 sm:data-[state=open]:zoom-in-95 sm:data-[state=closed]:animate-out sm:data-[state=closed]:fade-out-0 sm:data-[state=closed]:zoom-out-95",
);

export const footerClass = "flex items-center gap-2 border-t border-border bg-card px-5 py-3.5 max-sm:flex-col-reverse max-sm:items-stretch max-sm:px-4 max-sm:pb-[max(1rem,env(safe-area-inset-bottom))]";

export const footerButtonClass = "max-sm:h-12 max-sm:w-full max-sm:text-base";

export function focusFirstField(event: Event, root: HTMLElement | null) {
  const target = root?.querySelector<HTMLElement>("[data-autofocus], input:not([type=hidden]):not([disabled]), textarea:not([disabled]), select:not([disabled]), [role=combobox]");
  if (!target) return;
  event.preventDefault();
  target.focus();
}
