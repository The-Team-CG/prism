"use client";

import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/app/components/ui/utils";

/**
 * Nothing here yet, as one card: an icon, what is missing and why, and the way forward under the text, so the button
 * lines up with the words rather than the icon.
 */
export function CoordinatorEmpty({ icon: Icon, title, children, action, className }: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex max-w-3xl lg:max-w-none gap-3 rounded-xl border border-border bg-card px-4 py-4 sm:px-5", className)}>
      <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground"><Icon className="size-4" /></span>
      <div className="grid min-w-0 gap-1">
        <p className="text-sm font-semibold text-foreground">{title}</p>
        {children ? <div className="text-sm text-muted-foreground">{children}</div> : null}
        {action ? <div className="mt-2">{action}</div> : null}
      </div>
    </div>
  );
}
