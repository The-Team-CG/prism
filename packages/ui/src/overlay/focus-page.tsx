"use client";

import { useRef, useState, type ReactNode } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { XIcon, type LucideIcon } from "lucide-react";
import { cn } from "../utils";
import { DiscardBar, focusFirstField, useDiscardGuard } from "./overlay-parts";
import { OverlayIcon, type OverlayTone } from "./overlay-visuals";

export type FocusPageProps = {
  open: boolean;
  /** Called when the person closes the page (after the discard question when `dirty`). */
  onClose: () => void;
  /** The task: "Issue addendum". */
  title: string;
  /** The tinted icon tile beside the title. */
  icon?: LucideIcon;
  iconTone?: OverlayTone;
  /** Which record it is about, beside the title: "HIMAP Year End Party". */
  context?: ReactNode;
  /** The main action, usually a submit button tied to the page's form by `form=`; absent when the page's own form carries it. */
  primaryAction?: ReactNode;
  /** Quieter actions before it, such as Save draft. */
  secondaryActions?: ReactNode;
  /** What the other side receives, shown beside the editor on wide screens. */
  preview?: ReactNode;
  previewLabel?: string;
  /** The phone tab for the editor side: "Edit" by default, "Sign" for a document to sign. */
  editLabel?: string;
  dirty?: boolean;
  children: ReactNode;
};

/** The bar: close, the title and its context, then the actions; on phones the main action sits at the bottom. */
function FocusBar({ title, context, icon, iconTone, primaryAction, secondaryActions, onClose }: Pick<FocusPageProps, "title" | "context" | "icon" | "iconTone" | "primaryAction" | "secondaryActions"> & { onClose: () => void }) {
  return (
    <header className="flex min-h-14 shrink-0 items-center gap-3 border-b border-border bg-card px-5 pt-[env(safe-area-inset-top)] max-sm:px-3">
      <button type="button" onClick={onClose} className="grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
        <XIcon className="size-5" aria-hidden />
        <span className="sr-only">Close</span>
      </button>
      {icon ? <OverlayIcon icon={icon} tone={iconTone} className="size-8 rounded-lg max-sm:hidden [&_svg]:size-4" /> : null}
      <div className="flex min-w-0 flex-1 items-baseline gap-2">
        <DialogPrimitive.Title className="truncate font-heading text-base font-semibold text-foreground">{title}</DialogPrimitive.Title>
        {context ? <span className="truncate text-sm text-muted-foreground max-sm:hidden">· {context}</span> : null}
      </div>
      <DialogPrimitive.Description className="sr-only">{title}</DialogPrimitive.Description>
      {secondaryActions ? <div className="flex items-center gap-2 max-sm:hidden">{secondaryActions}</div> : null}
      {/* On phones the main action leaves the bar for the bottom of the screen, above the home bar. */}
      {primaryAction ? <div className="max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:z-10 max-sm:border-t max-sm:border-border max-sm:bg-card max-sm:px-4 max-sm:pt-3 max-sm:pb-[max(1rem,env(safe-area-inset-bottom))] max-sm:[&_button]:h-12 max-sm:[&_button]:w-full">{primaryAction}</div> : null}
    </header>
    );
  }
  
  /** On phones the editor and the preview take turns. */
  function PreviewTabs({ editLabel, previewLabel, showPreview, onShow }: { editLabel: string; previewLabel: string; showPreview: boolean; onShow: (preview: boolean) => void }) {
    return (
      <div role="tablist" aria-label="Edit or preview" className="flex gap-1 border-b border-border bg-card px-4 py-2 lg:hidden">
        {[[editLabel, false], [previewLabel, true]].map(([label, isPreview]) => (
          <button key={String(label)} type="button" role="tab" aria-selected={showPreview === isPreview} onClick={() => onShow(Boolean(isPreview))}
            className={cn("h-9 rounded-lg px-3 text-sm font-semibold", showPreview === isPreview ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")}>
            {label}
          </button>
        ))}
      </div>
    );
  }
  
  /**
   * Full screen for documents and long editors: a bar with ✕, the title and the actions; the editor, and beside it the
   * live document the other side will read. On phones the editor and preview take turns and the action sits at the
   * bottom.
   */
  export function FocusPage({ open, onClose, title, context, primaryAction, secondaryActions, preview, previewLabel = "Preview", editLabel = "Edit", icon, iconTone, dirty, children }: FocusPageProps) {
    const [showPreview, setShowPreview] = useState(false);
    const editorRef = useRef<HTMLDivElement>(null);
    const guard = useDiscardGuard(open, dirty);
    const close = () => { if (guard.requestClose()) onClose(); };
    return (
      <DialogPrimitive.Root open={open} onOpenChange={(next) => { if (!next) close(); }}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Content
            className="fixed inset-0 z-50 flex flex-col bg-background text-foreground outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0"
            onOpenAutoFocus={(event) => focusFirstField(event, editorRef.current)}
          >
            <FocusBar title={title} context={context} icon={icon} iconTone={iconTone} primaryAction={primaryAction} secondaryActions={secondaryActions} onClose={close} />
            {guard.asking ? <DiscardBar onKeep={guard.keepEditing} onDiscard={onClose} className="border-b border-border bg-card px-5 py-3 max-sm:px-4" /> : null}
            {preview ? <PreviewTabs editLabel={editLabel} previewLabel={previewLabel} showPreview={showPreview} onShow={setShowPreview} /> : null}
            <div className={cn("grid min-h-0 flex-1", preview ? "lg:grid-cols-2" : "")}>
              <div ref={editorRef} className={cn("min-h-0 overflow-y-auto max-sm:pb-28", preview && showPreview ? "max-lg:hidden" : "")}>
                <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-6 py-6 max-sm:px-4">{children}</div>
              </div>
              {preview ? (
                <aside aria-label={previewLabel} className={cn("min-h-0 overflow-y-auto bg-muted/60 max-sm:pb-28 lg:border-l lg:border-border", showPreview ? "" : "max-lg:hidden")}>
                  <div className="mx-auto w-full max-w-2xl px-6 py-6 max-sm:px-4">
                    <p className="mb-3 text-xs font-semibold text-muted-foreground max-lg:hidden">{previewLabel}</p>
                    {preview}
                  </div>
                </aside>
              ) : null}
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    );
  }
  