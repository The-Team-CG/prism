import type { ReactNode } from "react";
import { cn } from "../utils";

/** A titled group inside an overlay, divided from the one before by a line rather than boxed. */
export function OverlaySection({ title, description, action, children, className }: {
  title?: string;
  description?: ReactNode;
  /** A small control at the right of the title, such as "Add". */
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("flex flex-col gap-3 border-t border-border pt-4 first:border-t-0 first:pt-0", className)}>
      {title ? (
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-foreground">{title}</h3>
            {description ? <p className="mt-0.5 text-sm text-muted-foreground">{description}</p> : null}
          </div>
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}
