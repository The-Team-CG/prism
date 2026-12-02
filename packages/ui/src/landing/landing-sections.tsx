"use client";

import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { PrismDither } from "../dither";
import { cn } from "../utils";
import { LandingBubble, LandingPill, type LandingLink } from "./landing-chrome";
import { LANDING_PHOTOS, type LandingPhoto } from "./landing-photos";

const WRAP = "mx-auto w-full max-w-[1240px] px-[18px] md:px-8";
const SERIF_H2 = "font-serif text-[clamp(44px,5vw,76px)] font-normal leading-[0.96] tracking-[-0.015em]";
const ENTER = "animate-in fade-in slide-in-from-bottom-4 duration-700 [animation-fill-mode:both] motion-reduce:animate-none";

/** True once the element has been on screen; true at once for people who prefer reduced motion. */
function useSeen<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setSeen(true); return; }
    const observer = new IntersectionObserver(([entry]) => { if (entry?.isIntersecting) { setSeen(true); observer.disconnect(); } }, { threshold: 0.3 });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return [ref, seen] as const;
}

/** Soft page-tone glow behind text laid on the dither, so it stays readable. */
export function LandingHalo({ className }: { className?: string }) {
  return <span aria-hidden className={cn("absolute -z-10 bg-[radial-gradient(closest-side,rgba(246,245,243,.96),rgba(246,245,243,.75)_60%,rgba(246,245,243,0))]", className)} />;
}

const DEVICE = {
  window: "-bottom-[170px] w-[min(900px,80%)]",
  card: "-bottom-10 w-[420px]",
  phone: "-bottom-[340px] w-[300px]",
} as const;

/**
 * The first screen: the brand dither as the sky, the serif headline with its last line in the portal's colour, the main
 * actions, three event photographs drifting, and the portal itself rising from the bottom. On a phone the portal sits
 * below the actions as `phoneDevice`.
 */
export function LandingHero({ title, sub, primary, secondary, photos, device, deviceKind, phoneDevice, phoneCrop = "-mb-28" }: {
  title: string[];
  sub: string;
  primary: LandingLink;
  secondary?: LandingLink;
  photos: [LandingPhoto, LandingPhoto, LandingPhoto];
  device: ReactNode;
  deviceKind: keyof typeof DEVICE;
  phoneDevice: ReactNode;
  phoneCrop?: string;
}) {
  return (
    <section className="relative overflow-hidden md:h-svh md:max-h-[980px] md:min-h-[760px]">
      <PrismDither tone="paper" fade="top" cell={4} className="absolute inset-0" />
      <LandingBubble photo={photos[1]} className="left-[7%] top-[26%] hidden size-[170px] md:block" />
      <LandingBubble photo={photos[0]} className="right-[5%] top-[14%] hidden size-[250px] [animation-delay:-3s] md:block" />
      <LandingBubble photo={photos[2]} className="bottom-[18%] right-[15%] hidden size-[110px] [animation-delay:-6s] md:block" />
      <div className={cn(WRAP, "relative z-[3] isolate pt-[110px] text-center md:pt-32")}>
        <LandingHalo className="inset-x-[-8%] bottom-[-40px] top-10" />
        <h1 className={cn("font-serif text-[clamp(52px,7.4vw,108px)] font-normal leading-[0.92] tracking-[-0.02em]", ENTER)}>
          {title.map((line, index) => (
            <span key={line} className={cn("block", index === title.length - 1 && "italic text-[var(--landing-accent)]")}>{line}</span>
          ))}
        </h1>
        <p className={cn("mx-auto mt-[22px] max-w-[34em] text-[16.5px] text-ink/80", ENTER, "delay-100")}>{sub}</p>
        <div className={cn("mt-[26px] flex flex-wrap justify-center gap-2.5 [&>a]:max-md:h-[52px] [&>a]:max-md:flex-[1_1_100%]", ENTER, "delay-200")}>
          <LandingPill href={primary.href} arrow>{primary.label}</LandingPill>
          {secondary ? <LandingPill quiet href={secondary.href}>{secondary.label}</LandingPill> : null}
        </div>
      </div>
      <div aria-hidden className={cn("absolute left-1/2 z-[2] hidden -translate-x-1/2 md:block", DEVICE[deviceKind], ENTER, "slide-in-from-bottom-24 delay-300 duration-1000")}>{device}</div>
      <div aria-hidden className={cn("relative z-[2] mx-auto mt-11 w-full max-w-[420px] px-[18px] md:hidden", phoneCrop)}>{phoneDevice}</div>
    </section>
  );
}

/**
 * One sentence for the portal, with event photographs set into the line. The words light in reading order as the
 * section passes through the screen. Each `|` in a part marks where a photograph sits.
 */
export function LandingStatement({ text, photos }: { text: string; photos: LandingPhoto[] }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [lit, setLit] = useState(0);
  const parts = text.split("|").map((part) => part.trim().split(" "));
  const total = parts.reduce((sum, words) => sum + words.length + 1, 0);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setLit(total); return; }
    let frame = 0;
    const update = () => {
      const rect = node.getBoundingClientRect();
      const progress = Math.min(1, Math.max(0, (window.innerHeight * 0.8 - rect.top) / (rect.height * 0.75)));
      setLit(Math.round(progress * total));
    };
    const onScroll = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { cancelAnimationFrame(frame); window.removeEventListener("scroll", onScroll); };
  }, [total]);

  let index = 0;
  return (
    <section className={cn(WRAP, "pb-[90px] pt-[180px] md:pb-[150px] md:pt-[170px]")}>
      <p ref={ref} className="mx-auto max-w-[19ch] text-center font-serif text-[clamp(38px,5vw,74px)] leading-[1.1] tracking-[-0.012em]">
        {parts.map((words, partIndex) => (
          <Fragment key={partIndex}>
            {words.map((word) => {
              index += 1;
              return <Fragment key={index}><span className={cn("transition-colors duration-300", index <= lit ? "text-ink" : "text-[#cdc7c0]")}>{word}</span>{" "}</Fragment>;
            })}
            {partIndex < parts.length - 1 ? <StatementPhoto photo={photos[partIndex % photos.length]!} lit={(index += 1) <= lit} /> : null}
          </Fragment>
        ))}
      </p>
    </section>
  );
}

function StatementPhoto({ photo, lit }: { photo: LandingPhoto; lit: boolean }) {
  return (
    <>
      <span aria-hidden className={cn("mx-[0.1em] inline-block size-[1em] overflow-hidden rounded-full align-[-0.14em] transition-[transform,opacity] duration-500 ease-[cubic-bezier(.3,1.6,.5,1)]", lit ? "scale-100 opacity-100" : "scale-[.6] opacity-40")}>
        <img src={LANDING_PHOTOS[photo]} alt="" className="size-full object-cover" />
      </span>{" "}
    </>
  );
}

function SectionHead({ title, body, onInk = false }: { title: string; body: string; onInk?: boolean }) {
  return (
    <div className={cn("mb-9 grid items-end gap-4 md:mb-14 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] md:gap-10", onInk && "text-center md:grid-cols-1")}>
      <h2 className={SERIF_H2}>{title}</h2>
      <p className={cn("max-w-[30em] text-[17px]", onInk ? "mx-auto text-white/70" : "text-muted-foreground")}>{body}</p>
    </div>
  );
}

/** Stages joined by a line in the portal's colour, which draws through them once the section is on screen. */
export function LandingTrack({ id, title, body, steps }: { id: string; title: string; body: string; steps: [string, string][] }) {
  const [ref, seen] = useSeen<HTMLElement>();
  return (
    <section id={id} ref={ref} className={cn(WRAP, "scroll-mt-24 py-20 md:pb-[130px] md:pt-[120px]")}>
      <SectionHead title={title} body={body} />
      <ol className="relative grid md:grid-cols-6">
        <span aria-hidden className="absolute bottom-10 left-[15px] top-[15px] w-0.5 bg-[#e3dfd9] md:bottom-auto md:right-[calc(100%/6-15px)] md:h-0.5 md:w-auto" />
        <span aria-hidden className={cn("absolute bottom-10 left-[15px] top-[15px] w-0.5 origin-top bg-[var(--landing-accent)] transition-transform duration-[2200ms] ease-[cubic-bezier(.5,0,.2,1)] md:bottom-auto md:right-[calc(100%/6-15px)] md:h-0.5 md:w-auto md:origin-left", seen ? "scale-100" : "max-md:scale-y-0 md:scale-x-0")} />
        {steps.map(([label, detail], index) => (
          <li key={label} className="relative grid grid-cols-[32px_1fr] gap-x-[18px] pb-[26px] md:block md:pb-0 md:pr-[18px]">
            <i
              aria-hidden
              style={{ transitionDelay: `${index * 0.38}s` }}
              className={cn("row-span-2 block size-8 rounded-full transition-[background-color,box-shadow] duration-500 md:mb-[26px]", seen ? "bg-[var(--landing-accent)] shadow-[inset_0_0_0_2px_var(--landing-accent),0_0_0_6px_var(--landing-accent-soft)]" : "bg-background shadow-[inset_0_0_0_2px_#e3dfd9]")}
            />
            <b className="block font-serif text-[30px] font-normal leading-none md:text-[34px]">{label}</b>
            <small className="mt-1 block text-sm leading-snug text-muted-foreground md:mt-2">{detail}</small>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** The portal's main screen, large on the ink dither, with two photographs drifting beside it. */
export function LandingShowcase({ id, title, body, points, photos, children, wide = false }: {
  id: string;
  title: string;
  body: string;
  points: string[];
  photos: [LandingPhoto, LandingPhoto];
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <section id={id} className="relative scroll-mt-20 overflow-hidden bg-[#0d0b0f] py-[90px] text-center text-white md:pb-[110px] md:pt-[130px]">
      <PrismDither fade="none" className="absolute inset-0 opacity-80" />
      <div className={cn(WRAP, "relative")}>
        <h2 className={SERIF_H2}>{title}</h2>
        <p className="mx-auto mt-[18px] max-w-[32em] text-[17px] text-white/70">{body}</p>
        <div className="relative mt-16 flex justify-center">
          <LandingBubble photo={photos[0]} className="left-[2%] top-[12%] hidden size-[200px] md:block" />
          <LandingBubble photo={photos[1]} className="bottom-[8%] right-[5%] hidden size-[130px] [animation-delay:-4s] md:block" />
          <div aria-hidden className={cn("relative z-[2] w-full", wide ? "max-w-[980px]" : "max-w-[500px]")}>{children}</div>
        </div>
        <ul className="mt-12 grid gap-3.5 text-left md:mt-[72px] md:grid-cols-3 md:gap-6">
          {points.map((point) => <li key={point} className="border-t border-white/20 pt-4 font-serif text-[26px] leading-[1.15]">{point}</li>)}
        </ul>
      </div>
    </section>
  );
}

/** The rest of the portal as a grid of tiles under one heading. */
export function LandingBento({ title, body, children }: { title: string; body: string; children: ReactNode }) {
  return (
    <section className={cn(WRAP, "py-[90px] md:pb-[120px] md:pt-[130px]")}>
      <SectionHead title={title} body={body} />
      <div className="grid gap-[18px] md:auto-rows-[minmax(560px,auto)] md:grid-cols-2">{children}</div>
    </section>
  );
}

/**
 * One part of the portal: its heading, a line, and a picture of the screen rising from the tile's bottom edge.
 * `tall` spans two rows on a photograph (for a phone screen); `dark` lays the text on a photograph with no screen.
 */
export function LandingTile({ id, title, body, variant = "light", photo, footer, children }: {
  id: string;
  title: string;
  body: string;
  variant?: "light" | "tall" | "dark";
  photo?: LandingPhoto;
  footer?: ReactNode;
  children?: ReactNode;
}) {
  const onPhoto = variant !== "light";
  return (
    <article id={id} className={cn("group relative flex scroll-mt-24 flex-col overflow-hidden rounded-[32px] px-5 pt-7 shadow-[0_1px_0_rgba(23,18,22,.05)] transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[0_24px_50px_-30px_rgba(23,18,22,.45)] md:rounded-[36px] md:px-9 md:pt-9", onPhoto ? "bg-[#0d0b0f] text-white" : "bg-white", variant === "tall" && "md:row-span-2")}>
      {onPhoto && photo ? (
        <>
          <img src={LANDING_PHOTOS[photo]} alt="" className="absolute inset-0 size-full object-cover" />
          <span aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,rgba(13,11,15,.86)_0%,rgba(13,11,15,.35)_45%,rgba(13,11,15,.55)_100%)]" />
        </>
      ) : null}
      <h3 className="relative font-serif text-[34px] font-normal leading-none tracking-[-0.01em] md:text-[40px]">{title}</h3>
      <p className={cn("relative mt-3 max-w-[26em] text-base", onPhoto ? "text-white/70" : "text-muted-foreground")}>{body}</p>
      {footer ? <div className={cn("relative mt-6 flex flex-wrap gap-2.5", !children && "mb-9 mt-auto pt-7")}>{footer}</div> : null}
      {children ? (
        <div aria-hidden className="relative mt-auto w-full max-w-[440px] translate-y-[26px] self-center pt-8 transition-transform duration-500 group-hover:translate-y-3.5">{children}</div>
      ) : null}
    </article>
  );
}

export function LandingPhotoTile({ photo, tall = false }: { photo: LandingPhoto; tall?: boolean }) {
  return (
    <div className={cn("overflow-hidden rounded-[32px] bg-[#0d0b0f] max-md:aspect-[4/3] md:rounded-[36px]", tall && "md:row-span-2")}>
      <img src={LANDING_PHOTOS[photo]} alt="" className="size-full object-cover transition-transform duration-700 hover:scale-[1.03]" />
    </div>
  );
}

/** The closing call on the paper dither. */
export function LandingClose({ title, body, action }: { title: string; body: string; action: LandingLink }) {
  return (
    <section className="relative grid min-h-[560px] place-items-center overflow-hidden text-center md:min-h-[720px]">
      <PrismDither tone="paper" fade="bottom" cell={4} className="absolute inset-0" />
      <div className="relative isolate z-[2] grid justify-items-center gap-[18px] px-6 py-20">
        <LandingHalo className="inset-[-10%_-20%]" />
        <h2 className="max-w-[12ch] font-serif text-[clamp(48px,6.4vw,96px)] font-normal leading-[0.95]">{title}</h2>
        <p className="text-[17px] text-ink/80">{body}</p>
        <LandingPill href={action.href} arrow>{action.label}</LandingPill>
      </div>
    </section>
  );
}
