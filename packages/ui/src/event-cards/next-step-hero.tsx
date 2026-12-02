"use client";

import type { ReactNode } from "react";
import { PrismHero } from "../page-blocks";
import { daysUntil, manilaCalendarKey } from "../format-date";

export function dueFigure(dueAt: string | null | undefined, todayKey: string): { value: string; label: string } | undefined {
  if (!dueAt) return undefined;
  const days = daysUntil(manilaCalendarKey(dueAt), todayKey);
  if (days === null) return undefined;
  if (days < 0) return { value: String(-days), label: days === -1 ? "day overdue" : "days overdue" };
  if (days === 0) return { value: "Today", label: "Due today" };
  return { value: String(days), label: days === 1 ? "day left" : "days left" };
}

export function NextStepHero({ when, title, event, detail, figure, cover, action }: {
  when?: string;
  title: ReactNode;
  event: ReactNode;
  detail?: ReactNode;
  figure?: { value: string; label: string };
  cover?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <PrismHero label={when ? `Your next step · ${when}` : "Your next step"} title={title} meta={event} figure={figure} backdrop={cover}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
        {detail ? <p className="min-w-0 flex-1 basis-64 text-sm text-ink-foreground/70">{detail}</p> : <span />}
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
    </PrismHero>
  );
}
