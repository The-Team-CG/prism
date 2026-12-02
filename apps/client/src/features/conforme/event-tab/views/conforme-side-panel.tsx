"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowDown } from "lucide-react";
import { cn } from "@/app/components/ui/utils";
import type { AgreementLine } from "../model/client-agreement-history";
import type { ClientEventConformeViewModel } from "../view-models/use-client-event-conforme-view-model";

const DOT = { signed: "bg-success", waiting: "bg-primary shadow-[0_0_0_4px_var(--color-primary-soft)]" } as const;

/**
 * Beside the conforme: before signing, where it stands and what signing opens; after, what was agreed, as the conforme
 * and each addendum in order. An addendum line opens that addendum over the page.
 */
export function ConformeSidePanel({ vm, messagesHref, className }: { vm: ClientEventConformeViewModel; messagesHref: string; className?: string }) {
  return (
    <aside className={cn("rounded-2xl bg-card p-5 shadow-[0_1px_0_rgba(23,18,22,.04)]", className)}>
      {vm.awaitingClient ? <WhereItStands messagesHref={messagesHref} /> : <WhatWeAgreed lines={vm.history} />}
    </aside>
  );
}

function PanelTitle({ title, state }: { title: string; state: "signed" | "waiting" }) {
  return (
    <h2 className="flex flex-wrap items-center gap-x-2 font-heading text-lg font-semibold text-foreground">
      {title}
      <span className={cn("inline-flex items-center gap-1.5 text-xs font-semibold", state === "signed" ? "text-success" : "text-primary")}>
        <i aria-hidden className={cn("size-[7px] rounded-full", state === "signed" ? "bg-success" : "bg-primary")} />
        {state === "signed" ? "Signed" : "Waiting for you"}
      </span>
    </h2>
  );
}

function WhereItStands({ messagesHref }: { messagesHref: string }) {
  return (
    <>
      <PanelTitle title="Where it stands" state="waiting" />
      <p className="mt-2 text-sm text-muted-foreground">PMCM signed it. Your signature confirms the event and opens Payments, Floor plan and Guests.</p>
      <a href="#sign-conforme" className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-strong">
        Sign below<ArrowDown aria-hidden className="size-4" />
      </a>
      <p className="mt-4 border-t border-border pt-4 text-sm text-muted-foreground">
        Questions first? <Link href={messagesHref} className="font-semibold text-primary hover:text-primary-strong">Ask PMCM</Link>. Asking doesn&apos;t sign it.
      </p>
    </>
  );
}

function WhatWeAgreed({ lines }: { lines: AgreementLine[] }) {
  const pathname = usePathname();
  return (
    <>
      <PanelTitle title="What we agreed" state="signed" />
      <p className="mt-2 text-sm text-muted-foreground">The conforme and every change to it, in order.</p>
      <ol className="relative mt-3">
        <span aria-hidden className="absolute bottom-3 left-2 top-3 w-0.5 bg-border" />
        {lines.map((line) => {
          const body = (
            <>
              <i aria-hidden className={cn("relative mt-0.5 size-[18px] rounded-full", DOT[line.state])} />
              <span className="min-w-0">
                <b className="block text-sm font-semibold text-foreground">{line.title}</b>
                <span className="text-xs text-muted-foreground">{line.detail}</span>
              </span>
              <span className="text-sm font-semibold tabular-nums text-foreground">{line.amount}</span>
            </>
          );
          const layout = "grid grid-cols-[18px_minmax(0,1fr)_auto] items-start gap-3 py-2";
          return (
            <li key={line.id}>
              {line.addendumId ? (
                <Link href={`${pathname}?addendum=${encodeURIComponent(line.addendumId)}`} scroll={false} className={cn(layout, "rounded-md hover:bg-muted/60")}>{body}</Link>
              ) : <div className={layout}>{body}</div>}
            </li>
          );
        })}
      </ol>
    </>
  );
}
