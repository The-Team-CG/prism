import type { ReactNode } from "react";
import { Skeleton } from "../components/ui/skeleton";
import { LoadingState } from "../components/ui/loading-state";

const NAV_WIDTHS = ["w-28", "w-24", "w-32", "w-20", "w-28", "w-24"];

export function PrismPortalShellSkeleton({ label, children }: { label: string; children?: ReactNode }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="prism-shell flex min-h-svh w-full bg-sidebar">
      <span className="sr-only">{label}</span>
      <aside aria-hidden="true" className="hidden w-64 shrink-0 flex-col gap-6 p-4 md:flex">
        <div className="flex items-center gap-2.5">
          <Skeleton className="size-8 rounded-md" />
          <div className="grid gap-1.5">
            <Skeleton className="h-3.5 w-20" />
            <Skeleton className="h-3 w-24" />
          </div>
        </div>
        <div className="grid gap-4 px-1">
          {NAV_WIDTHS.map((width, index) => (
            <div key={index} className="flex items-center gap-2.5">
              <Skeleton className="size-4 rounded" />
              <Skeleton className={`h-3.5 ${width}`} />
            </div>
          ))}
        </div>
      </aside>
      <div aria-hidden="true" className="flex min-w-0 flex-1 flex-col bg-background md:m-2 md:ml-0 md:rounded-xl md:border md:border-border">
        <div className="flex h-14 shrink-0 items-center gap-3 border-b border-border bg-card px-4 sm:px-6 md:rounded-t-xl">
          <Skeleton className="size-6 rounded-md" />
          <Skeleton className="h-3.5 w-40" />
          <Skeleton className="ml-auto size-9 rounded-md" />
        </div>
        <div className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mb-5 grid gap-2">
            <Skeleton className="h-7 w-56" />
            <Skeleton className="h-4 w-full max-w-md" />
          </div>
          {children ?? <LoadingState label={label} shape="cards" />}
        </div>
      </div>
    </div>
  );
}

export function PrismEditorSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="flex size-full min-h-80 flex-col bg-background">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-3">
        <Skeleton className="h-7 w-28" />
        <Skeleton className="h-7 w-20" />
        <Skeleton className="ml-auto h-8 w-24 rounded-lg" />
      </div>
      <div aria-hidden="true" className="flex min-h-0 flex-1">
        <div className="hidden w-12 shrink-0 flex-col items-center gap-3 border-r border-border py-3 sm:flex">
          {[0, 1, 2, 3, 4].map((key) => <Skeleton key={key} className="size-7 rounded-md" />)}
        </div>
        <div className="min-w-0 flex-1 p-4"><Skeleton className="size-full rounded-lg" /></div>
        <div className="hidden w-64 shrink-0 flex-col gap-3 border-l border-border p-4 lg:flex">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-9 w-full rounded-lg" />
          <Skeleton className="h-9 w-full rounded-lg" />
          <Skeleton className="h-4 w-32" />
        </div>
      </div>
    </div>
  );
}
