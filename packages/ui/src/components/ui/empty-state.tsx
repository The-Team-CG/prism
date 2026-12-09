import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "../../utils";
import { StateArt } from "./state-art";

interface EmptyStateProps {
  icon?: LucideIcon;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  framed?: boolean;
  className?: string;
}

export function EmptyState({ icon, title, description, action, framed = false, className }: EmptyStateProps) {
  return (
    <div
      data-slot="empty-state"
      className={cn(
        "flex min-w-0 flex-col items-center justify-center gap-4 px-6 py-10 text-center text-balance",
        framed && "rounded-xl border border-border bg-card",
        className,
      )}
    >
      <StateArt icon={icon} />
      <div className="grid max-w-md gap-1.5">
        <p className="font-heading text-base font-semibold tracking-[-0.01em] text-foreground">{title}</p>
        {description ? <p className="text-sm leading-6 text-muted-foreground">{description}</p> : null}
      </div>
      {action ? <div className="flex flex-wrap items-center justify-center gap-2">{action}</div> : null}
    </div>
  );
}
