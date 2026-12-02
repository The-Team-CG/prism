import type { ReactNode } from "react";
import { PrismAuthDither } from "./auth-dither";
import { PrismBrandLogo } from "./brand";
import { cn } from "./utils";

export type PrismAuthPortal = "client" | "supplier" | "guest" | "event";

export interface PrismAuthStepProgress {
  current: number;
  total: number;
  label: string;
}

export interface PrismAuthShellProps {
  /** Which portal the page belongs to; every portal shares one look and says which it is in the header. */
  portal: PrismAuthPortal;
  /** "Client portal", "Supplier portal"…: the small label beside the logo. */
  portalName: string;
  /** One line about the portal, shown on the art panel on wide screens. */
  statement: string;
  title: string;
  description?: ReactNode;
  homeHref?: string;
  steps?: PrismAuthStepProgress;
  /** Room for longer content, such as the full privacy notice or an application form. */
  wide?: boolean;
  children: ReactNode;
  /** Quiet help under the form, such as "Trouble signing in?". */
  footer?: ReactNode;
}

/** The main button on every access page: one size and the one brand accent, in every portal. */
export function prismAuthSubmitClassName(_portal?: PrismAuthPortal) {
  return "h-11 w-full rounded-lg text-sm font-semibold shadow-none hover:shadow-none";
}

/**
 * Border for auth inputs, textareas and code inputs. 0.46 is the lowest foreground opacity that
 * keeps a 3:1 boundary against the form background and the white input fill.
 */
export const PRISM_AUTH_INPUT_CLASS_NAME = "border-foreground/[0.46]";

export function PrismAuthStepIndicator({ current, total, label }: PrismAuthStepProgress) {
  return (
    <div className="mb-6" aria-live="polite">
      <div className="flex gap-1.5" aria-hidden="true">
        {Array.from({ length: total }, (_, index) => (
          <span key={index} className={cn("h-1 flex-1 rounded-full", index < current ? "bg-primary" : "bg-border")} />
        ))}
      </div>
      <p className="mt-3 text-xs font-medium text-muted-foreground">
        Step {current} of {total} · {label}
      </p>
    </div>
  );
}

/** The brand panel on wide screens: the dithered art, with the portal's one line over it. */
function PrismAuthArt({ statement }: { statement: string }) {
  return (
    <aside className="relative hidden overflow-hidden bg-[#0d0b0f] text-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:justify-end lg:p-14">
      <PrismAuthDither fade="bottom" />
      <div className="relative">
        <p className="max-w-[440px] font-heading text-[34px] font-semibold leading-[1.15] tracking-tight text-balance">{statement}</p>
        <p className="mt-4 text-sm text-white/55">P.R.I.S.M. by PMCM Events Management</p>
      </div>
    </aside>
  );
}

/**
 * Every access page in every portal: one calm column for the form, with the dithered brand art beside it on wide
 * screens and as a short strip under the logo on phones, the form rising over it as a sheet.
 */
export function PrismAuthShell({
  portalName,
  statement,
  title,
  description,
  homeHref,
  steps,
  wide = false,
  children,
  footer,
}: PrismAuthShellProps) {
  const home = (className: string) =>
    homeHref ? (
      <a href={homeHref} className={cn("-mr-2 rounded-md px-2 py-2 text-sm transition-colors", className)}>
        Home
      </a>
    ) : null;
  return (
    <main className="grid min-h-dvh bg-background text-foreground lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
      <section className="flex min-h-dvh min-w-0 flex-col">
        <div className="relative h-40 shrink-0 overflow-hidden bg-[#0d0b0f] lg:hidden">
          <PrismAuthDither fade="top" />
          <header className="relative flex items-center justify-between gap-4 px-5 pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-10">
            <PrismBrandLogo detail={portalName} dark markClassName="size-9" />
            {home("text-white/70 hover:text-white")}
          </header>
        </div>
        <div className="relative -mt-5 flex flex-1 flex-col rounded-t-[20px] bg-background px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-8 sm:px-10 lg:mt-0 lg:rounded-none lg:px-14 lg:py-8">
          <header className="hidden items-center justify-between gap-4 lg:flex">
            <PrismBrandLogo detail={portalName} markClassName="size-9" />
            {home("text-muted-foreground hover:text-foreground")}
          </header>
          <div className="flex flex-1 justify-center pb-10 lg:items-center lg:py-14">
            <div className={cn("w-full", wide ? "max-w-[640px]" : "max-w-[400px]")}>
              {steps ? <PrismAuthStepIndicator {...steps} /> : null}
              <h1 className="font-heading text-[26px] font-semibold leading-tight tracking-tight text-foreground sm:text-[28px]">{title}</h1>
              {description ? <div className="mt-2 text-[15px] leading-6 text-muted-foreground">{description}</div> : null}
              <div className="mt-8">{children}</div>
              {footer ? <div className="mt-8 border-t border-border pt-5 text-sm leading-6 text-muted-foreground">{footer}</div> : null}
            </div>
          </div>
          <p className="text-center text-xs text-muted-foreground lg:text-left">© PMCM Events Management</p>
        </div>
      </section>
      <PrismAuthArt statement={statement} />
    </main>
  );
}
