"use client";

import { useEffect, type ReactNode } from "react";
import { RotateCw } from "lucide-react";

import { PrismBrandLogo } from "./brand";
import { Button } from "./components/ui/button";
import { PrismDither } from "./dither";

function errorReference(error: unknown): string | null {
  if (typeof error !== "object" || error === null || !("digest" in error)) return null;
  return typeof error.digest === "string" && error.digest ? error.digest : null;
}

function StatusPage({ title, description, actions, footnote }: { title: string; description: string; actions: ReactNode; footnote?: ReactNode }) {
  return (
    <main className="relative isolate grid min-h-dvh place-items-center overflow-hidden bg-background px-5 py-16">
      <div aria-hidden="true" className="absolute inset-x-0 top-0 -z-10 h-[55dvh]">
        <PrismDither tone="paper" fade="bottom" cell={4} />
      </div>
      <section className="w-full max-w-[27rem] rounded-2xl border border-border bg-card p-8 shadow-[0_1px_2px_rgb(23_18_22/0.05),0_24px_48px_-24px_rgb(23_18_22/0.25)] max-sm:p-6">
        <PrismBrandLogo detail="PMCM Events Management" />
        <h1 className="mt-8 font-heading text-2xl font-semibold leading-tight tracking-[-0.02em] text-foreground text-balance">{title}</h1>
        <p className="mt-2.5 text-sm leading-6 text-muted-foreground">{description}</p>
        <div className="mt-7 flex flex-wrap gap-2">{actions}</div>
        {footnote ? <p className="mt-7 border-t border-border pt-4 text-xs text-muted-foreground">{footnote}</p> : null}
      </section>
    </main>
  );
}

export function PortalErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  const reference = errorReference(error);

  return (
    <StatusPage
      title="Something went wrong on this page"
      description="This page ran into a problem and couldn't finish. Try again, or reload the page if it keeps happening."
      actions={
        <>
          <Button type="button" onClick={retry}>
            <RotateCw aria-hidden="true" />
            Try again
          </Button>
          <Button type="button" variant="outline" onClick={() => window.location.reload()}>
            Reload page
          </Button>
        </>
      }
      footnote={
        reference ? (
          <>
            If you contact PMCM about this, quote reference <span className="font-mono text-foreground">{reference}</span>.
          </>
        ) : (
          "If this keeps happening, contact PMCM and tell them what you were doing."
        )
      }
    />
  );
}

export function PortalNotFoundPage({ homeHref, homeLabel }: { homeHref: string; homeLabel: string }) {
  return (
    <StatusPage
      title="This page isn't here"
      description="The link may be old, or the page has moved. Check the address, or start again from the home page."
      actions={
        <Button asChild>
          <a href={homeHref}>{homeLabel}</a>
        </Button>
      }
    />
  );
}
