"use client";

import type { ReactNode } from "react";
import { Banknote, Circle, CircleCheck, CircleDot, type LucideIcon } from "lucide-react";
import { formatPortalDate } from "../format-date";
import { EventCover } from "../event-cards/event-cover";
import { OverlayIcon, type OverlayTone } from "../overlay/overlay-visuals";
import { formatPeso } from "../payment-track";
import { cn } from "../utils";

/**
 * The parts every portal's event page is built from, so an event looks the same to PMCM, the client and a supplier:
 * the header (cover, date tile, name, a line of facts, the countdown), the journey track, a card, a checklist row
 * and what is paid. Each portal decides what goes in them.
 */

export function EventPageHeader({ eventName, eventDate, eventType, coverUrl, facts, extra, figure }: {
  eventName: string;
  eventDate: string;
  eventType?: string | null;
  coverUrl?: string;
  /** Under the name, such as the date, venue and guests. */
  facts: ReactNode;
  /** A second, smaller line, such as what is new or the client portal's access. */
  extra?: ReactNode;
  /** The big figure at the right, such as "9 days / to go". */
  figure?: { value: string; label: string };
}) {
  const date = new Date(`${eventDate.slice(0, 10)}T00:00:00+08:00`);
  const valid = !Number.isNaN(date.getTime());
  return (
    <header>
      <div className="h-28 overflow-hidden rounded-2xl max-sm:h-24"><EventCover eventType={eventType} imageUrl={coverUrl} className="h-full" /></div>
      <div className="flex items-start gap-4 px-5 max-sm:px-1">
        <span className="relative z-10 -mt-8 grid size-16 shrink-0 place-items-center rounded-2xl bg-card text-center shadow-md ring-1 ring-black/5 max-sm:size-14">
          <span className="leading-none">
            <span className="block text-[11px] font-bold text-primary">{valid ? date.toLocaleString("en-US", { month: "short", timeZone: "Asia/Manila" }).toUpperCase() : "TBC"}</span>
            <span className="mt-0.5 block font-heading text-2xl font-bold text-foreground">{valid ? date.toLocaleString("en-US", { day: "numeric", timeZone: "Asia/Manila" }) : "–"}</span>
          </span>
        </span>
        <div className="min-w-0 flex-1 pt-3">
          <h1 className="truncate font-heading text-2xl font-bold tracking-tight text-foreground max-sm:text-xl">{eventName}</h1>
          <div className="mt-1 text-sm text-muted-foreground">{facts}</div>
          {extra ? <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">{extra}</div> : null}
        </div>
        {figure ? (
          <div className="shrink-0 pt-3 text-right max-sm:hidden">
            <p className="font-heading text-2xl font-bold leading-none text-foreground">{figure.value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{figure.label}</p>
          </div>
        ) : null}
      </div>
    </header>
  );
}

export type JourneyStepState = "done" | "current" | "next";
export type JourneyTrackStep = {
  id: string;
  label: string;
  state: JourneyStepState;
  note?: string;
  /** How far the current step is, from 0 to 1; its bar fills that far. Unknown shows a small start. */
  progress?: number;
};

const STEP_ICON = { done: CircleCheck, current: CircleDot, next: Circle } as const;

/**
 * An event's steps as a row of bars: finished steps green with when, the current one in the brand colour filled as far
 * as it has got, later ones grey. Each step's name and note sit under its bar. Phones show the bars and the current
 * step. PMCM sees the six lifecycle stages; the client and supplier see their own steps in their words.
 */
export function JourneyTrack({ steps, label = "Where this event is", bare = false }: {
  steps: JourneyTrackStep[];
  label?: string;
  /** Inside a list row: the bars and names without their own card. */
  bare?: boolean;
}) {
  const currentIndex = steps.findIndex((step) => step.state === "current");
  // Every step done reads as the last one finished.
  const current = steps[currentIndex] ?? (steps.every((step) => step.state === "done") ? steps[steps.length - 1] : undefined);
  const next = currentIndex === -1 ? undefined : steps[currentIndex + 1];
  const fill = (step: JourneyTrackStep) => (step.state === "done" ? 100 : step.state === "current" ? Math.round(Math.min(1, Math.max(0.08, step.progress ?? 0)) * 100) : 0);
  return (
    <section aria-label={label} className={bare ? undefined : "rounded-2xl border border-border bg-card px-5 py-4 max-sm:px-4"}>
      <ol className="grid gap-3 max-sm:hidden" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
        {steps.map((step) => {
          const Icon = STEP_ICON[step.state];
          return (
            <li key={step.id} aria-current={step.state === "current" ? "step" : undefined} className="grid min-w-0 content-start gap-2">
              <span aria-hidden className="h-1.5 overflow-hidden rounded-full bg-muted">
                <span className={cn("block h-full rounded-full", step.state === "current" ? "bg-primary" : "bg-success")} style={{ width: `${fill(step)}%` }} />
              </span>
              <span className="grid gap-0.5">
                <span className={cn("flex min-w-0 items-center gap-1.5 text-xs font-semibold", step.state === "current" ? "text-primary" : step.state === "next" ? "text-muted-foreground" : "text-foreground")}>
                  <Icon aria-hidden className={cn("size-3.5 shrink-0", step.state === "done" ? "text-success" : step.state === "current" ? "text-primary" : "text-muted-foreground")} />
                  <span className="truncate">{step.label}</span>
                </span>
                <span className="truncate pl-5 text-[11px] text-muted-foreground">{step.note ?? " "}</span>
              </span>
            </li>
          );
        })}
      </ol>
      <div className="sm:hidden">
        <div aria-hidden className="flex gap-1">
          {steps.map((step) => (
            <span key={step.id} className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
              <span className={cn("block h-full rounded-full", step.state === "current" ? "bg-primary" : "bg-success")} style={{ width: `${fill(step)}%` }} />
            </span>
          ))}
        </div>
        <p className="mt-2 flex justify-between gap-3 text-xs"><span className={cn("font-semibold", current?.state === "done" ? "text-success" : "text-primary")}>{current?.label}{current?.note ? ` · ${current.note}` : ""}</span>{next ? <span className="truncate text-muted-foreground">Next: {next.label}{next.note ? ` · ${next.note}` : ""}</span> : null}</p>
      </div>
    </section>
  );
}

/** A titled card on an event page: an optional icon tile, the title, a count or note, and a link at the right. */
export function EventPageCard({ id, title, icon, iconTone = "neutral", aside, action, footer, children, className }: {
  id: string;
  title: string;
  icon?: LucideIcon;
  iconTone?: OverlayTone;
  aside?: ReactNode;
  action?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section aria-labelledby={id} className={cn("flex flex-col rounded-2xl border border-border bg-card", className)}>
      <div className="flex items-center gap-3 px-5 pt-4 max-sm:px-4">
        {icon ? <OverlayIcon icon={icon} tone={iconTone} className="size-9 rounded-lg [&>svg]:size-4" /> : null}
        <h2 id={id} className="text-base font-semibold text-foreground">{title}</h2>
        {aside ? <span className="text-xs text-muted-foreground">{aside}</span> : null}
        {action ? <span className="ml-auto">{action}</span> : null}
      </div>
      <div className="px-5 pb-4 pt-2 max-sm:px-4">{children}</div>
      {footer ? <div className="mt-auto flex flex-wrap items-center gap-3 rounded-b-2xl border-t border-border bg-background/60 px-5 py-3 max-sm:px-4">{footer}</div> : null}
    </section>
  );
}

/** One line of a checklist: its tile coloured by where it stands, what it is, a detail line, and an action or a tick. */
export function ChecklistRow({ icon, tone, title, detail, detailTone, trailing, muted = false }: {
  icon: LucideIcon;
  tone: OverlayTone;
  title: string;
  detail?: ReactNode;
  /** "danger" for something late. */
  detailTone?: "danger";
  trailing?: ReactNode;
  muted?: boolean;
}) {
  return (
    <li className="flex items-center gap-3 border-b border-border py-3 last:border-b-0">
      <OverlayIcon icon={icon} tone={tone} className="size-9 rounded-lg [&>svg]:size-4" />
      <div className="min-w-0 flex-1">
        <p className={cn("truncate text-sm font-semibold", muted ? "text-muted-foreground" : "text-foreground")}>{title}</p>
        {detail ? <p className={cn("truncate text-xs", detailTone === "danger" ? "font-semibold text-danger" : "text-muted-foreground")}>{detail}</p> : null}
      </div>
      {trailing}
    </li>
  );
}

/** What is paid against the event's payments, as a bar, and what is due next. */
export function PaymentProgressCard({ paid, total, nextLine, action }: { paid: number; total: number; nextLine: ReactNode; action?: ReactNode }) {
  if (total <= 0) return null;
  return (
    <EventPageCard id="event-page-payments" title="Payments" icon={Banknote} iconTone="success" action={action}>
      <p className="font-heading text-2xl font-bold tabular-nums text-foreground">{formatPeso(paid)} <span className="text-sm font-normal text-muted-foreground">of {formatPeso(total)} paid</span></p>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-success" style={{ width: `${Math.min(100, (paid / total) * 100)}%` }} /></div>
      <p className="mt-2 text-xs text-muted-foreground">{nextLine}</p>
    </EventPageCard>
  );
}

/** "Balance ₱604,800 due Dec 4, 2026", or "Paid in full". */
export function nextPaymentLine(next: { label: string; remainingBalance: number; dueDate: string } | undefined): string {
  return next ? `${next.label} ${formatPeso(next.remainingBalance)} due ${formatPortalDate(next.dueDate)}` : "Paid in full";
}
