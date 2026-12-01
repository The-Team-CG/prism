"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { Check, type LucideIcon } from "lucide-react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Button } from "../components/ui/button";
import { cn } from "../utils";
import { DiscardBar, OverlayError, OverlayHeader, OverlayScrim, centeredFrameClass, focusFirstField, footerButtonClass, footerClass, useDiscardGuard } from "./overlay-parts";
import type { OverlayTone } from "./overlay-visuals";

export type FormSuccess = { title: string; description?: ReactNode };

export type FormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The task: "Record payment". */
  title: string;
  /** At most one line of facts: which event, how much. */
  description?: ReactNode;
  /** Names what submitting does: "Send to PMCM". */
  submitLabel: string;
  busyLabel?: string;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  /** False keeps the action disabled until the form can be sent. */
  canSubmit?: boolean;
  busy?: boolean;
  error?: string | null;
  /** Closing with unsaved changes asks first. */
  dirty?: boolean;
  /** "md" is 560 px, "lg" 720 px. */
  size?: "md" | "lg";
  cancelLabel?: string;
  /** Quiet text at the left of the footer on wide screens. */
  footerHint?: ReactNode;
  /** A second action beside Cancel, such as Preview. */
  secondaryAction?: ReactNode;
  /** "danger" turns the submit button red, for a form that removes something. */
  tone?: "default" | "danger";
  /** The tinted icon tile in the header: what kind of task this is. */
  icon?: LucideIcon;
  iconTone?: OverlayTone;
  /** A band under the header for the thing the form is about, such as `AmountHero`. */
  hero?: ReactNode;
  /**
   * What to say once it went through. When the form closes after a successful send (not after Cancel), a check with
   * this line shows until the person presses Done.
   */
  success?: FormSuccess;
  /** Lets the form validate natively; off by default so the page's own rules and messages apply. */
  nativeValidation?: boolean;
  children: ReactNode;
};

/**
 * A few fields and done. Centered on wide screens and a bottom sheet on phones; the header and footer stay put while
 * the fields scroll. Ctrl/⌘ Enter sends, and closing with unsaved changes asks first.
 */
export function FormDialog({ open, onOpenChange, title, description, submitLabel, busyLabel, onSubmit, canSubmit = true, busy = false, error, dirty, size = "md", cancelLabel = "Cancel", footerHint, secondaryAction, tone = "default", icon, iconTone, hero, success, nativeValidation = false, children }: FormDialogProps) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const guard = useDiscardGuard(open, dirty);
  // A send in flight: if the form then closes, it closed because it went through.
  const sent = useRef<FormSuccess | null>(null);
  const [done, setDone] = useState<FormSuccess | null>(null);
  const wasOpen = useRef(open);
  useEffect(() => {
    if (wasOpen.current && !open && sent.current) setDone(sent.current);
    if (!open) sent.current = null;
    wasOpen.current = open;
  }, [open]);
  const close = () => {
    if (busy) return;
    if (guard.requestClose()) {
      sent.current = null;
      onOpenChange(false);
    }
  };
  const submitDisabled = busy || !canSubmit;
  // Only the footer's button (or Ctrl/⌘ Enter) sends the form: a button inside the fields that forgot type="button"
  // must not submit it.
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    if (submitter && !submitter.hasAttribute("data-overlay-submit")) {
      event.preventDefault();
      return;
    }
    sent.current = success ?? null;
    onSubmit(event);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    if (event.key !== "Enter" || !(event.metaKey || event.ctrlKey)) return;
    event.preventDefault();
    if (!submitDisabled) formRef.current?.requestSubmit();
  };
  return (
    <>
    <DialogPrimitive.Root open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogPrimitive.Portal>
        <OverlayScrim />
        <DialogPrimitive.Content
          className={cn(centeredFrameClass, size === "lg" ? "sm:max-w-[720px]" : "sm:max-w-[560px]")}
          onOpenAutoFocus={(event) => focusFirstField(event, bodyRef.current)}
        >
          <form ref={formRef} onSubmit={handleSubmit} onKeyDown={onKeyDown} noValidate={!nativeValidation} className="flex min-h-0 flex-1 flex-col">
            <OverlayHeader title={title} description={description} icon={icon} iconTone={iconTone} onClose={close} className={hero ? undefined : "border-b border-border"} />
            {hero}
            <div ref={bodyRef} className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 py-4 max-sm:px-4">{children}</div>
            <OverlayError error={error} />
            {guard.asking ? (
              <DiscardBar onKeep={guard.keepEditing} onDiscard={() => { sent.current = null; onOpenChange(false); }} className={cn(footerClass, "max-sm:flex-row max-sm:flex-wrap")} />
            ) : (
              <div className={footerClass}>
                {footerHint ? <div className="mr-auto text-xs text-muted-foreground max-sm:hidden">{footerHint}</div> : <span className="mr-auto max-sm:hidden" />}
                {secondaryAction}
                <Button type="button" variant="outline" disabled={busy} onClick={close} className={cn(footerButtonClass, "max-sm:hidden")}>{cancelLabel}</Button>
                <Button type="submit" data-overlay-submit variant={tone === "danger" ? "destructive" : "default"} disabled={submitDisabled} className={footerButtonClass}>{busy ? busyLabel ?? submitLabel : submitLabel}</Button>
              </div>
            )}
          </form>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
    <SuccessDialog success={done} onDone={() => setDone(null)} />
    </>
  );
}

/** The moment after a send: a check, one line, Done. */
function SuccessDialog({ success, onDone }: { success: FormSuccess | null; onDone: () => void }) {
  return (
    <DialogPrimitive.Root open={success !== null} onOpenChange={(next) => { if (!next) onDone(); }}>
      <DialogPrimitive.Portal>
        <OverlayScrim />
        <DialogPrimitive.Content className={cn(centeredFrameClass, "items-center px-6 pt-8 pb-6 text-center sm:max-w-[400px] max-sm:pb-[max(1.5rem,env(safe-area-inset-bottom))]")}>
          <span aria-hidden className="grid size-14 place-items-center rounded-full bg-success-soft text-success"><Check className="size-7" strokeWidth={2.5} /></span>
          <DialogPrimitive.Title className="mt-4 font-heading text-lg font-semibold text-foreground">{success?.title}</DialogPrimitive.Title>
          {success?.description
            ? <DialogPrimitive.Description asChild><div className="mt-1.5 text-sm leading-6 text-muted-foreground">{success.description}</div></DialogPrimitive.Description>
            : <DialogPrimitive.Description className="sr-only">{success?.title}</DialogPrimitive.Description>}
          <Button type="button" variant="outline" onClick={onDone} className="mt-6 h-11 w-full">Done</Button>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
