"use client";

import type { CSSProperties, ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { portalHref } from "../portal-path";
import { cn } from "../utils";
import { LANDING_PHOTOS, type LandingPhoto } from "./landing-photos";

const PRISM_MARK_SRC = new URL("../../assets/images/prism-mark.svg", import.meta.url).toString();

export type LandingPortal = "client" | "supplier" | "guest" | "event";
export interface LandingLink { label: string; href: string }

const ACCENT: Record<LandingPortal, [string, string]> = {
  client: ["var(--prism-magenta)", "var(--prism-magenta-soft)"],
  supplier: ["var(--prism-teal)", "var(--prism-teal-soft)"],
  guest: ["var(--prism-orange-deep)", "var(--prism-orange-soft)"],
  event: ["var(--prism-ink)", "var(--prism-tint)"],
};

/** A portal's public landing page: the four share one design, coloured by the portal's own accent. */
export function LandingPage({ portal, children }: { portal: LandingPortal; children: ReactNode }) {
  const [accent, soft] = ACCENT[portal];
  const style = { "--landing-accent": accent, "--landing-accent-soft": soft, "--landing-accent-on": "#fff" } as CSSProperties;
  return <div className="min-h-svh overflow-x-clip bg-background font-sans text-ink" style={style}>{children}</div>;
}

export function LandingPill({ href, children, quiet = false, onInk = false, arrow = false, className }: {
  href: string;
  children: ReactNode;
  quiet?: boolean;
  onInk?: boolean;
  arrow?: boolean;
  className?: string;
}) {
  return (
    <a
      href={portalHref(href)}
      className={cn(
        "inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-full px-[22px] text-[15px] font-semibold transition-transform duration-200 hover:-translate-y-px active:scale-[.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--landing-accent)] focus-visible:ring-offset-2",
        quiet && "bg-white/90 text-ink shadow-[0_6px_16px_-8px_rgba(23,18,22,.3)]",
        !quiet && !onInk && "bg-[linear-gradient(180deg,color-mix(in_srgb,var(--landing-accent)_82%,#fff),var(--landing-accent))] text-[var(--landing-accent-on)] shadow-[inset_0_1px_0_rgba(255,255,255,.35),0_10px_24px_-10px_var(--landing-accent)]",
        !quiet && onInk && "bg-white text-ink",
        className,
      )}
    >
      {children}
      {arrow ? <ArrowRight className="size-[17px]" aria-hidden /> : null}
    </a>
  );
}

export function LandingBrand({ onInk = false }: { onInk?: boolean }) {
  return (
    <a href={portalHref("/")} className={cn("flex items-center gap-2 font-serif text-2xl leading-none", onInk ? "text-white" : "text-ink")}>
      <img src={PRISM_MARK_SRC} alt="" className="size-6" />P.R.I.S.M.
    </a>
  );
}

/** The floating bar: the brand, the page's sections, Sign in and the page's main action. */
export function LandingNav({ links, signIn, primary }: { links: LandingLink[]; signIn?: LandingLink; primary: LandingLink }) {
  return (
    <header className="fixed inset-x-0 top-2.5 z-30 flex justify-center px-4 md:top-[18px]">
      <nav aria-label="Main" className="flex h-14 w-full max-w-[760px] items-center gap-[18px] rounded-[18px] bg-white/80 pl-[18px] pr-2 shadow-[0_10px_30px_-14px_rgba(23,18,22,.3)] backdrop-blur-md">
        <LandingBrand />
        <ul className="mx-auto hidden gap-5 text-[13.5px] font-semibold md:flex">
          {links.map((link) => (
            <li key={link.href}>
              <a href={link.href} className="relative after:absolute after:inset-x-0 after:-bottom-0.5 after:h-[1.5px] after:origin-left after:scale-x-0 after:bg-current after:transition-transform after:duration-300 hover:after:scale-x-100">{link.label}</a>
            </li>
          ))}
        </ul>
        {signIn ? <LandingPill quiet href={signIn.href} className="hidden h-10 px-4 text-[13.5px] md:inline-flex">{signIn.label}</LandingPill> : null}
        <LandingPill href={primary.href} className="ml-auto h-10 px-4 text-[13.5px] md:ml-0">{primary.label}</LandingPill>
      </nav>
    </header>
  );
}

/** A round event photograph that drifts slowly; `className` places and sizes it. */
export function LandingBubble({ photo, className }: { photo: LandingPhoto; className?: string }) {
  return (
    <span aria-hidden className={cn("absolute z-[4] overflow-hidden rounded-full border-[3px] border-white/85 shadow-[0_30px_60px_-30px_rgba(23,18,22,.5)] animate-prism-drift motion-reduce:animate-none", className)}>
      <img src={LANDING_PHOTOS[photo]} alt="" className="size-full object-cover" />
    </span>
  );
}

export function LandingFooter({ label, links }: { label: string; links: LandingLink[] }) {
  return (
    <footer className="bg-[#0d0b0f] pb-9 pt-16 text-white/80">
      <div className="mx-auto max-w-[1240px] px-[18px] md:px-8">
        <div className="grid grid-cols-2 gap-6 text-sm md:grid-cols-[2fr_1fr_1fr]">
          <div className="col-span-2 md:col-span-1">
            <LandingBrand onInk />
            <p className="mt-3 text-sm text-white/55">PMCM Events Management, Manila</p>
          </div>
          <FooterColumn title={label} links={links} />
          <FooterColumn title="Legal" links={[{ label: "Privacy notice", href: "/privacy" }]} />
        </div>
        <div className="mt-12 flex flex-wrap justify-between gap-4 border-t border-white/10 pt-[18px] text-xs text-white/45">
          <span>© PMCM Events Management</span>
          <span>Photographs: PMCM Events Management</span>
        </div>
      </div>
    </footer>
  );
}

function FooterColumn({ title, links }: { title: string; links: LandingLink[] }) {
  return (
    <div>
      <p className="mb-2.5 text-[13px] font-semibold text-white/50">{title}</p>
      {links.map((link) => (
        <a key={link.href} href={link.href.startsWith("#") ? link.href : portalHref(link.href)} className="block py-[3px] hover:text-white">{link.label}</a>
      ))}
    </div>
  );
}
