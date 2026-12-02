import { cn } from "../../utils";
import { Skeleton } from "./skeleton";

interface LoadingStateProps {
  label: string;
  lines?: number;
  className?: string;
}

export function LoadingState({ label, lines = 3, className }: LoadingStateProps) {
  return (
    <div role="status" aria-live="polite" className={cn("grid gap-2", className)}>
      <span className="sr-only">{label}</span>
      {Array.from({ length: lines }, (_, index) => (
        <Skeleton key={index} aria-hidden="true" className={cn("h-4", index === lines - 1 ? "w-2/3" : "w-full")} />
      ))}
    </div>
  );
}
