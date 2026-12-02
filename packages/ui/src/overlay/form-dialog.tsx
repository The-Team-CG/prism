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
  title: string;
  description?: ReactNode;
  submitLabel: string;
  busyLabel?: string;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  canSubmit?: boolean;
  busy?: boolean;
  error?: string | null;
  dirty?: boolean;
  size?: "md" | "lg";
  cancelLabel?: string;
  footerHint?: ReactNode;
  secondaryAction?: ReactNode;
  tone?: "default" | "danger";
  icon?: LucideIcon;
  iconTone?: OverlayTone;
  hero?: ReactNode;
  success?: FormSuccess;
  nativeValidation?: boolean;
  children: ReactNode;
};

export function FormDialog({ open, onOpenChange, title, description, submitLabel, busyLabel, onSubmit, canSubmit = true, busy = false, error, dirty, size = "md", cancelLabel = "Cancel", footerHint, secondaryAction, tone = "default", icon, iconTone, hero, success, nativeValidation = false, children }: FormDialogProps) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const guard = useDiscardGuard(open, dirty);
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
