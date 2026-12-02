"use client";

import type { ReactNode } from "react";
import { PrismDither } from "../dither";
import { cn } from "../utils";
import { LandingBrand, LandingPill, type LandingLink } from "./landing-chrome";
import { LandingHalo } from "./landing-sections";

const COLUMN = "mx-auto w-[min(760px,calc(100%-32px))]";

/** The landing's floating bar on a page of its own: the brand and one quiet action, scrolling away with the page. */
function LandingBar({ action }: { action?: LandingLink }) {
  return (
    <div className="absolute inset-x-0 top-2.5 z-30 flex justify-center px-4 md:top-[18px]">
      <div className="flex h-14 w-full max-w-[760px] items-center justify-between rounded-[18px] bg-white/80 pl-[18px] pr-2 shadow-[0_10px_30px_-14px_rgba(23,18,22,.3)] backdrop-blur-md">
        <LandingBrand />
        {action ? <LandingPill quiet href={action.href} className="h-10 px-4 text-[13.5px]">{action.label}</LandingPill> : null}
      </div>
    </div>
  );
}

/** The serif headline of a public page: the second line is set in italics in the portal's colour. */
function SerifTitle({ title, stacked = false, className }: { title: [string, string]; stacked?: boolean; className?: string }) {
  return (
    <h1 className={cn("font-serif text-[clamp(44px,6vw,84px)] font-normal leading-[0.95] tracking-[-0.015em]", className)}>
      {title[0]} <em className={cn("text-[var(--landing-accent)]", stacked && "block")}>{title[1]}</em>
    </h1>
  );
}

/**
 * A public form in the landing's voice: the headline on the paper dither and the form as a white card rising out of
 * it, with `after` under the card. Used for the client's inquiry and its edit link.
 */
export function LandingFormPage({ title, lede, action, children, after }: {
  title: [string, string];
  lede: ReactNode;
  action?: LandingLink;
  children: ReactNode;
  after?: ReactNode;
}) {
  return (
    <div className="relative">
      <LandingBar action={action} />
      <section className="relative h-[360px] overflow-hidden md:h-[420px]">
        <PrismDither tone="paper" fade="top" cell={4} className="absolute inset-0" />
        <div className="relative isolate z-[2] px-[18px] pt-[100px] text-center md:pt-[118px]">
          <LandingHalo className="inset-x-[-10%] -bottom-10 top-0" />
          <SerifTitle title={title} />
          <p className="mx-auto mt-3.5 max-w-[34em] text-ink/80">{lede}</p>
        </div>
      </section>
      <div className={cn(COLUMN, "relative z-[3] -mt-[90px] rounded-[26px] bg-white px-[18px] py-6 shadow-[0_1px_0_rgba(23,18,22,.05),0_40px_90px_-40px_rgba(23,18,22,.45)] md:-mt-[110px] md:rounded-[32px] md:px-10 md:pb-[30px] md:pt-[34px]")}>
        {children}
      </div>
      <div className={cn(COLUMN, "mb-12 mt-14 md:mb-20")}>{after}</div>
    </div>
  );
}

/** A full-screen message on the paper dither: a done or closed state of a public form, with its next actions. */
export function LandingMessagePage({ title, lede, icon, action, actions, children }: {
  title: [string, string];
  lede: ReactNode;
  icon?: ReactNode;
  action?: LandingLink;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="relative min-h-svh overflow-hidden">
      <PrismDither tone="paper" fade="top" cell={4} className="absolute inset-0" />
      <LandingBar action={action} />
      <div className="relative isolate z-[2] px-[18px] pb-16 pt-[120px] text-center md:pt-[150px]">
        <LandingHalo className="inset-x-[-10%] bottom-1/3 top-10" />
        {icon ? <div className="mb-[22px] flex justify-center">{icon}</div> : null}
        <SerifTitle title={title} stacked />
        <div className="mx-auto mt-3.5 max-w-[34em] text-ink/80">{lede}</div>
        {actions ? <div className="mt-6 flex flex-wrap justify-center gap-2.5">{actions}</div> : null}
        {children}
      </div>
    </section>
  );
}

/** Stages in a row with the first `reached` lit: where the visitor stands in PMCM's process. */
export function LandingStages({ steps, reached = 1, className }: { steps: [string, string][]; reached?: number; className?: string }) {
  return (
    <ol className={cn("relative mx-auto grid w-[min(980px,100%)] grid-cols-2 gap-x-3 gap-y-[22px] text-left md:grid-cols-6 md:gap-y-0", className)}>
      <span aria-hidden className="absolute left-[15px] right-[calc(100%/6-15px)] top-[15px] hidden h-0.5 bg-ink/15 md:block" />
      {steps.map(([label, detail], index) => (
        <li key={label} className="relative pr-3">
          <i aria-hidden className={cn("mb-[18px] block size-8 rounded-full", index < reached ? "bg-[var(--landing-accent)] shadow-[0_0_0_6px_var(--landing-accent-soft)]" : "bg-background shadow-[inset_0_0_0_2px_#d9d5cf]")} />
          <b className="block font-serif text-[26px] font-normal leading-none">{label}</b>
          <span className="text-[13px] text-muted-foreground">{detail}</span>
        </li>
      ))}
    </ol>
  );
}
