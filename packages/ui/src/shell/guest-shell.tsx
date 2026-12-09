"use client";

import type * as React from "react";
import type { LucideIcon } from "lucide-react";
import { SpotifyMusicControl } from "../spotify-music";
import { PrismAssistantControl } from "../prism-assistant/prism-assistant";
import { PrismBrandLogo } from "../brand";
import { PrismDither } from "../dither";
import { cn } from "../utils";
import { useDocumentTitle } from "../document-title";
import { portalHref } from "../portal-path";
import type { ResolvedMobileBar } from "./nav-model";
import { PhoneTabBar } from "./phone-bar";

export interface PrismGuestTab {
  href: string;
  label: string;
  icon: LucideIcon;
  current?: boolean;
  badge?: string;
}

export type PrismGuestLayout = "column" | "wide" | "split" | "narrow" | "art";

export interface PrismGuestArt {
  marker?: React.ReactNode;
  title: React.ReactNode;
  detail?: React.ReactNode;
}

export interface PrismGuestShellProps {
  eventName: string;
  detail?: React.ReactNode;
  lead?: React.ReactNode;
  actions?: React.ReactNode;
  tabs?: readonly PrismGuestTab[];
  layout?: PrismGuestLayout;
  art?: PrismGuestArt;
  children: React.ReactNode;
  className?: string;
}

function guestPhoneBar(tabs: readonly PrismGuestTab[]): ResolvedMobileBar {
  return { tabs: tabs.map(({ href, label, icon, badge }) => ({ id: href, href, label, icon, badge })), header: [], more: [] };
}

function openGuestTab(href: string) {
  window.location.assign(portalHref(href));
}

function GuestHeaderTabs({ tabs }: { tabs: readonly PrismGuestTab[] }) {
  return (
    <nav aria-label="Guest pass" className="hidden md:block">
      <ul className="flex gap-1">
        {tabs.map((tab) => (
          <li key={tab.href}>
            <a
              href={portalHref(tab.href)}
              aria-current={tab.current ? "page" : undefined}
              className={cn(
                "relative flex min-h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                tab.current && "bg-primary/10 text-primary hover:bg-primary/10 hover:text-primary",
              )}
            >
              <tab.icon aria-hidden="true" className="size-4" />
              {tab.label}
              {tab.badge ? <span className="grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-3xs font-semibold leading-none text-white">{tab.badge}</span> : null}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

const MAIN_WIDTH: Record<PrismGuestLayout, string> = {
  column: "max-w-3xl",
  wide: "max-w-5xl",
  split: "max-w-5xl",
  narrow: "max-w-md",
  art: "max-w-md",
};

function GuestHeader({ eventName, tabs, actions }: Pick<PrismGuestShellProps, "eventName" | "tabs" | "actions">) {
  const hasTabs = Boolean(tabs?.length);
  const current = tabs?.find((tab) => tab.current);
  return (
    <header className="border-b border-border bg-card">
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-4 sm:px-6 md:h-16 md:gap-6">
        <PrismBrandLogo href="/" title="P.R.I.S.M." detail="Guest pass" className={cn(hasTabs && "max-md:hidden")} markClassName="size-8" />
        {hasTabs ? <p className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground md:hidden">{eventName || current?.label}</p> : null}
        {hasTabs ? <GuestHeaderTabs tabs={tabs!} /> : null}
        <div className={cn("ml-auto flex shrink-0 items-center gap-2", hasTabs && "max-md:-mr-2 max-md:gap-0")}><PrismAssistantControl /><SpotifyMusicControl />{actions}</div>
      </div>
    </header>
  );
}

function GuestArtHeadline({ art, className }: { art: PrismGuestArt; className?: string }) {
  return (
    <div className={cn("relative grid gap-3", className)}>
      {art.marker ? <div className="w-fit rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white">{art.marker}</div> : null}
      <h1 className="font-heading text-4xl font-semibold leading-[1.05] tracking-tight text-balance text-white lg:text-5xl">{art.title}</h1>
      {art.detail ? <p className="text-base font-medium text-white/80">{art.detail}</p> : null}
    </div>
  );
}

function GuestArtShell({ eventName, art, actions, tabs, children, className }: PrismGuestShellProps & { art: PrismGuestArt }) {
  const hasTabs = Boolean(tabs?.length);
  return (
    <div className={cn("prism-shell min-h-dvh bg-background text-foreground lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]", className)} data-portal="guest">
      <section className="flex min-h-dvh min-w-0 flex-col">
        <div className="relative shrink-0 overflow-hidden bg-[#0d0b0f] px-5 pb-12 pt-[max(1rem,env(safe-area-inset-top))] text-white lg:hidden">
          <PrismDither fade="top" />
          <div className="relative mb-8 flex items-center gap-3">
            <PrismBrandLogo href="/" compact markClassName="size-8" />
            <p className="min-w-0 flex-1 truncate text-sm font-semibold text-white">{eventName}</p>
            <div className="flex shrink-0 items-center gap-1 [&_button]:text-white [&_a]:text-white">{actions}</div>
          </div>
          <GuestArtHeadline art={art} />
        </div>
        <div className={cn("relative -mt-6 flex flex-1 flex-col rounded-t-[20px] bg-background px-5 pt-7 sm:px-10 lg:mt-0 lg:rounded-none lg:px-14 lg:py-6", hasTabs ? "pb-28 lg:pb-6" : "pb-8")}>
          <header className="hidden items-center gap-4 lg:flex">
            <PrismBrandLogo href="/" title="P.R.I.S.M." detail="Guest pass" markClassName="size-8" />
            {hasTabs ? <div className="ml-auto"><GuestHeaderTabs tabs={tabs!} /></div> : null}
            <div className={cn("flex shrink-0 items-center gap-2", !hasTabs && "ml-auto")}><PrismAssistantControl /><SpotifyMusicControl />{actions}</div>
          </header>
          <main className="flex flex-1 justify-center lg:items-center lg:py-12">
            <div className="w-full max-w-[440px]">{children}</div>
          </main>
        </div>
      </section>
      <aside className="relative hidden overflow-hidden bg-[#0d0b0f] lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:justify-end lg:p-14">
        <PrismDither fade="bottom" />
        <GuestArtHeadline art={art} />
      </aside>
      {hasTabs ? <PhoneTabBar bar={guestPhoneBar(tabs!)} activeId={tabs!.find((tab) => tab.current)?.href ?? ""} onSelect={openGuestTab} /> : null}
    </div>
  );
}

export function PrismGuestShell(props: PrismGuestShellProps) {
  const { eventName, detail, lead, actions, tabs, layout = "column", art, children, className } = props;
  useDocumentTitle(eventName ? `${eventName} · P.R.I.S.M.` : undefined);
  if (layout === "art" && art) return <GuestArtShell {...props} art={art} />;
  const hasTabs = Boolean(tabs?.length);
  const split = layout === "split";
  return (
    <div className={cn("prism-shell min-h-screen bg-background text-foreground", className)} data-portal="guest">
      <GuestHeader eventName={eventName} tabs={tabs} actions={actions} />
      {hasTabs ? <PhoneTabBar bar={guestPhoneBar(tabs!)} activeId={tabs!.find((tab) => tab.current)?.href ?? ""} onSelect={openGuestTab} /> : null}
      <main
        className={cn(
          "mx-auto w-full px-4 py-5 sm:px-6 sm:py-8",
          MAIN_WIDTH[layout],
          hasTabs && "pb-28 md:pb-10",
          split && "lg:grid lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] lg:items-start lg:gap-8",
        )}
      >
        {lead ? (
          <div className={cn("mb-4", split && "lg:sticky lg:top-8 lg:mb-0")}>{lead}</div>
        ) : (
          <div className="mb-4 grid gap-1">
            <h1 className="font-heading text-2xl font-semibold leading-tight text-foreground">{eventName}</h1>
            {detail ? <p className="text-sm text-muted-foreground">{detail}</p> : null}
          </div>
        )}
        <div className="min-w-0">{children}</div>
      </main>
    </div>
  );
}
