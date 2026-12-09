import { AlertCircle, AlertTriangle, RotateCw } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "../../utils";
import { Button } from "./button";
import { StateArt } from "./state-art";

interface ErrorStateProps {
  title?: ReactNode;
  description?: ReactNode;
  onRetry?: () => void;
  retryLabel?: string;
  action?: ReactNode;
  framed?: boolean;
  className?: string;
}

export function ErrorState({ title = "Couldn't load this", description, onRetry, retryLabel = "Try again", action, framed = false, className }: ErrorStateProps) {
  return (
    <div
      role="alert"
      data-slot="error-state"
      className={cn(
        "flex min-w-0 flex-col items-center justify-center gap-4 px-6 py-10 text-center text-balance",
        framed && "rounded-xl border border-border bg-card",
        className,
      )}
    >
      <StateArt icon={AlertTriangle} tone="danger" />
      <div className="grid max-w-md gap-1.5">
        <p className="font-heading text-base font-semibold tracking-[-0.01em] text-foreground">{title}</p>
        {description ? <p className="text-sm leading-6 text-muted-foreground">{description}</p> : null}
      </div>
      {onRetry || action ? (
        <div className="flex flex-wrap items-center justify-center gap-2">
          {onRetry ? (
            <Button type="button" variant="outline" size="sm" onClick={onRetry}>
              <RotateCw aria-hidden="true" />
              {retryLabel}
            </Button>
          ) : null}
          {action}
        </div>
      ) : null}
    </div>
  );
}

export function InlineError({ message, className }: { message: ReactNode; className?: string }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      data-slot="inline-error"
      className={cn(
        "flex items-start gap-2 rounded-lg border border-danger/15 bg-danger-soft px-3 py-2 text-sm leading-5 text-danger",
        className,
      )}
    >
      <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <span className="min-w-0">{message}</span>
    </p>
  );
}
