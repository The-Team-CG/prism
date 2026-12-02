"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Check } from "lucide-react";
import { cn } from "../utils";

const PRISM_MARK_SRC = new URL("../../assets/images/prism-mark.svg", import.meta.url).toString();

/*
 * The parts the landing pages draw the portals with. A preview is a picture of a portal screen, not a working one:
 * it is hidden from assistive technology and nothing in it takes focus.
 */

/** A counter that steps every `ms`, frozen for people who prefer reduced motion: drives a preview's short loop. */
export function usePreviewTick(ms: number) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setTick((value) => value + 1), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return tick;
}

export function PreviewCard({ ink = false, className, children }: { ink?: boolean; className?: string; children: ReactNode }) {
  return (
    <div className={cn("w-full rounded-[22px] p-[18px] text-left text-[13px] leading-snug shadow-[0_1px_0_rgba(23,18,22,.06),0_24px_60px_-18px_rgba(23,18,22,.28)]", ink ? "bg-ink text-white" : "bg-white text-ink", className)}>
      {children}
    </div>
  );
}

export function PreviewTitle({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("font-heading text-[17px] font-semibold leading-tight tracking-tight", className)}>{children}</p>;
}

export function PreviewMuted({ children, ink = false, className }: { children: ReactNode; ink?: boolean; className?: string }) {
  return <span className={cn("block text-xs", ink ? "text-white/65" : "text-muted-foreground", className)}>{children}</span>;
}

export function PreviewDate({ month, day }: { month: string; day: number }) {
  return (
    <span className="w-[46px] shrink-0 overflow-hidden rounded-xl border border-border bg-white text-center text-ink">
      <span className="block bg-[var(--landing-accent)] py-0.5 text-3xs font-bold text-[var(--landing-accent-on)]">{month}</span>
      <span className="block py-1 font-heading text-lg font-semibold leading-tight">{day}</span>
    </span>
  );
}

/** A date tile beside two lines: the head of most previews. */
export function PreviewHead({ month, day, label, title, aside }: { month?: string; day?: number; label: string; title: string; aside?: ReactNode }) {
  return (
    <div className="mb-3.5 flex items-center gap-3">
      {month && day ? <PreviewDate month={month} day={day} /> : null}
      <div className="min-w-0 flex-1">
        <PreviewMuted>{label}</PreviewMuted>
        <PreviewTitle>{title}</PreviewTitle>
      </div>
      {aside}
    </div>
  );
}

export function PreviewRow({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("flex items-center justify-between gap-2.5 border-t border-border py-2.5 first:border-t-0", className)}>{children}</div>;
}

const DOT = { ok: "bg-success", warn: "bg-attention", danger: "bg-danger", accent: "bg-[var(--landing-accent)]", none: "bg-border" } as const;

export function PreviewDot({ tone = "none" }: { tone?: keyof typeof DOT }) {
  return <span className={cn("mr-1.5 inline-block size-[7px] rounded-full align-[1px]", DOT[tone])} />;
}

export function PreviewDone() {
  return <span className="grid size-[18px] shrink-0 place-items-center rounded-full bg-success text-white"><Check className="size-3" strokeWidth={3.5} /></span>;
}

export function PreviewPending() {
  return <span className="inline-block size-[18px] shrink-0 rounded-full border-[1.5px] border-dashed border-[#c9c4bd]" />;
}

export function PreviewBar({ value, ink = false }: { value: number; ink?: boolean }) {
  return (
    <span className={cn("mt-1.5 block h-[5px] overflow-hidden rounded-full", ink ? "bg-white/15" : "bg-border")}>
      <span className="block h-full rounded-full bg-[var(--landing-accent)]" style={{ width: `${value}%` }} />
    </span>
  );
}

/** Looks like the portal's filled button; it is a picture of one. */
export function PreviewAction({ children, quiet = false, className }: { children: ReactNode; quiet?: boolean; className?: string }) {
  return (
    <span className={cn("mt-3 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl text-[13px] font-semibold", quiet ? "bg-muted text-ink" : "bg-[var(--landing-accent)] text-[var(--landing-accent-on)]", className)}>
      {children}
    </span>
  );
}

export function PreviewTag({ children }: { children: ReactNode }) {
  return <span className="whitespace-nowrap text-2xs font-semibold text-muted-foreground">{children}</span>;
}

export function PreviewPhone({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto w-[300px] max-w-full rounded-[46px] bg-[#0f0c0f] p-2.5 shadow-[inset_0_0_0_1.5px_#3a3238,0_40px_80px_-24px_rgba(15,10,15,.55)]">
      <div className="relative min-h-[560px] overflow-hidden rounded-[37px] bg-background px-3.5 pb-[18px] pt-[46px]">
        <span className="absolute left-1/2 top-3 h-[26px] w-[92px] -translate-x-1/2 rounded-full bg-[#0f0c0f]" />
        <div className="grid gap-2.5 [&>div]:rounded-[20px] [&>div]:border [&>div]:border-[#ece9e4] [&>div]:p-3.5 [&>div]:shadow-none">{children}</div>
      </div>
    </div>
  );
}

export function PreviewWindow({ address, nav, active, children }: { address: string; nav: [LucideIcon, string][]; active: string; children: ReactNode }) {
  return (
    <div className="w-full overflow-hidden rounded-[18px] bg-white shadow-[0_1px_0_rgba(23,18,22,.08),0_40px_90px_-30px_rgba(23,18,22,.45)]">
      <div className="flex h-[34px] items-center gap-1.5 border-b border-[#eeebe6] bg-[#faf9f7] px-3.5">
        <i className="size-[9px] rounded-full bg-[#dcd7d0]" /><i className="size-[9px] rounded-full bg-[#dcd7d0]" /><i className="size-[9px] rounded-full bg-[#dcd7d0]" />
        <span className="ml-2.5 text-2xs font-medium text-[#8b847d]">{address}</span>
      </div>
      <div className="grid min-h-[380px] bg-background sm:grid-cols-[172px_1fr]">
        <div className="hidden content-start gap-0.5 border-r border-[#eeebe6] bg-white px-2.5 py-3.5 sm:grid">
          <span className="mx-1.5 mb-3 flex items-center gap-2 font-heading text-xs font-bold"><img src={PRISM_MARK_SRC} alt="" className="w-5" />P.R.I.S.M.</span>
          {nav.map(([Icon, label]) => (
            <span key={label} className={cn("flex items-center gap-2 rounded-[9px] px-2 py-[7px] text-xs font-semibold text-muted-foreground", label === active && "bg-[var(--landing-accent-soft)] text-[var(--landing-accent)]")}>
              <Icon className="size-[15px]" />{label}
            </span>
          ))}
        </div>
        <div className="grid content-start gap-3 p-3 sm:p-[18px] [&>div]:shadow-[0_1px_0_rgba(23,18,22,.05)] [&>div]:ring-1 [&>div]:ring-[#ece9e4]">{children}</div>
      </div>
    </div>
  );
}

/** Two small figures side by side. */
export function PreviewStats({ items }: { items: [string, ReactNode][] }) {
  return (
    <div className="mt-2.5 grid grid-cols-2 gap-2">
      {items.map(([label, value]) => (
        <div key={label} className="rounded-2xl bg-background px-3 py-2.5">
          <span className="mb-1 block text-2xs text-muted-foreground">{label}</span>
          <b>{value}</b>
        </div>
      ))}
    </div>
  );
}
