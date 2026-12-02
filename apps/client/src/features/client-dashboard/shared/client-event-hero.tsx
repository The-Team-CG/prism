"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { PRISM_LIFECYCLE_STAGES, PRISM_LIFECYCLE_STAGE_LABELS, derivePrismLifecycleStage, isPrismEventDateConfirmed, type PrismEvent } from "@prism/types";
import { daysUntil, manilaCalendarKey } from "@prism/ui/format-date";
import { StageTrack } from "@prism/ui/event-cards";
import { PrismHero } from "@prism/ui/page-blocks";
import { clientEventDateLabel } from "../workspace/model/client-dashboard-view-rules";

export function clientEventStage(event: PrismEvent) {
  const index = Math.max(0, PRISM_LIFECYCLE_STAGES.indexOf(derivePrismLifecycleStage(event)));
  const stage = PRISM_LIFECYCLE_STAGES[index];
  return {
    number: index + 1,
    total: PRISM_LIFECYCLE_STAGES.length,
    label: stage ? PRISM_LIFECYCLE_STAGE_LABELS[stage] : "",
    percent: Math.round(((index + 0.5) / PRISM_LIFECYCLE_STAGES.length) * 100),
  };
}

export function clientEventDaysToGo(event: Pick<PrismEvent, "eventDate" | "status">, todayKey: string): number | null {
  return event.eventDate && isPrismEventDateConfirmed(event) ? daysUntil(manilaCalendarKey(event.eventDate), todayKey) : null;
}

function countdownFigure(daysToGo: number | null): { value: string; label: string } | undefined {
  if (daysToGo === null || daysToGo < 0) return undefined;
  if (daysToGo === 0) return { value: "Today", label: "Event day" };
  return { value: String(daysToGo), label: daysToGo === 1 ? "day to go" : "days to go" };
}

export function ClientEventHero({
  event,
  daysToGo,
  label,
  eventHref,
  onOpen,
  backdrop,
  extra,
  children,
}: {
  event: PrismEvent;
  daysToGo: number | null;
  label: string;
  eventHref?: string;
  onOpen?: () => void;
  backdrop?: ReactNode;
  extra?: ReactNode;
  children: ReactNode;
}) {
  return (
    <PrismHero
      label={label}
      title={eventHref ? <Link href={eventHref} onClick={onOpen} className="outline-none hover:underline focus-visible:underline">{event.eventName}</Link> : event.eventName}
      meta={
        <>
          <p>{[clientEventDateLabel(event), event.venue || "Venue to be confirmed"].join(" · ")}</p>
          <div className="mt-4 max-w-sm"><StageTrack stage={derivePrismLifecycleStage(event)} onInk /></div>
          {extra ? <div className="mt-4">{extra}</div> : null}
        </>
      }
      figure={countdownFigure(daysToGo)}
      backdrop={backdrop}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">{children}</div>
    </PrismHero>
  );
}

export function ClientEventHeroStep({ label = "Your next step", title, description }: { label?: string; title: string; description?: string }) {
  return (
    <div className="min-w-0 flex-1 basis-64">
      <p className="text-sm text-ink-foreground/70">{label}</p>
      <p className="mt-0.5 text-base font-semibold">{title}</p>
      {description ? <p className="mt-0.5 text-sm text-ink-foreground/70">{description}</p> : null}
    </div>
  );
}
