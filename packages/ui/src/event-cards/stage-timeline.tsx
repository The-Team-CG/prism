import { Circle, CircleCheck, CircleDot } from "lucide-react";
import { PRISM_LIFECYCLE_STAGES, PRISM_LIFECYCLE_STAGE_LABELS, type PrismLifecycleStage } from "@prism/types";
import { cn } from "../utils";

/**
 * The event's six lifecycle stages as a track: finished stages solid with when they finished, the current one in the
 * brand colour filled to how much of it is done, later ones empty. A note under each says when, or how far along.
 * Phones show the bars and the current stage only.
 */
export function StageTimeline({ stage, notes, progress = 0, className }: {
  stage: PrismLifecycleStage;
  /** Under each stage, such as "Signed Oct 13" or "3 of 6 done". */
  notes?: Partial<Record<PrismLifecycleStage, string>>;
  /** How much of the current stage is done, 0 to 1. */
  progress?: number;
  className?: string;
}) {
  const current = PRISM_LIFECYCLE_STAGES.indexOf(stage);
  const next = PRISM_LIFECYCLE_STAGES[current + 1];
  return (
    <div className={cn("rounded-2xl border border-border bg-card px-5 py-4 max-sm:px-4", className)}>
      <ol aria-label={`Stage ${current + 1} of ${PRISM_LIFECYCLE_STAGES.length}: ${PRISM_LIFECYCLE_STAGE_LABELS[stage]}`} className="grid grid-cols-6 gap-2.5 max-sm:gap-1">
        {PRISM_LIFECYCLE_STAGES.map((step, index) => {
          const done = index < current;
          const now = index === current;
          const Icon = done ? CircleCheck : now ? CircleDot : Circle;
          const fill = done ? 100 : now ? Math.round(Math.max(0.08, Math.min(1, progress)) * 100) : 0;
          return (
            <li key={step} aria-current={now ? "step" : undefined} className="min-w-0">
              <span aria-hidden className="block h-1.5 overflow-hidden rounded-full bg-muted">
                <span className={cn("block h-full rounded-full", done ? "bg-foreground" : "bg-primary")} style={{ width: `${fill}%` }} />
              </span>
              <span className={cn("mt-2 flex items-center gap-1.5 text-xs font-semibold max-sm:hidden", now ? "text-primary" : done ? "text-foreground" : "text-muted-foreground")}>
                <Icon aria-hidden className={cn("size-3.5 shrink-0", done && "text-success")} />
                <span className="truncate">{PRISM_LIFECYCLE_STAGE_LABELS[step]}</span>
              </span>
              <span className="mt-0.5 block truncate text-xs text-muted-foreground max-sm:hidden">{notes?.[step] ?? " "}</span>
            </li>
          );
        })}
      </ol>
      <p className="mt-2 flex justify-between gap-3 text-xs sm:hidden">
        <span className="font-semibold text-primary">{PRISM_LIFECYCLE_STAGE_LABELS[stage]}</span>
        {next ? <span className="truncate text-muted-foreground">Next: {PRISM_LIFECYCLE_STAGE_LABELS[next]}{notes?.[next] ? ` · ${notes[next]}` : ""}</span> : null}
      </p>
    </div>
  );
}
