import { Skeleton } from "@prism/ui/components/skeleton";

export function GuestPassSkeleton() {
  return (
    <main role="status" aria-live="polite" aria-busy="true" className="min-h-svh bg-background">
      <span className="sr-only">Loading your pass…</span>
      <div aria-hidden="true">
        <div className="flex h-14 items-center gap-3 border-b border-border px-4 sm:px-6">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="ml-auto size-9 rounded-full" />
        </div>
        <div className="mx-auto grid w-full max-w-xl gap-4 px-4 py-8">
          <Skeleton className="h-44 w-full rounded-3xl" />
          <Skeleton className="h-7 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
          <div className="grid gap-3 rounded-3xl border border-border bg-card p-5">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-11 w-full rounded-xl" />
            <Skeleton className="h-11 w-full rounded-xl" />
          </div>
        </div>
      </div>
    </main>
  );
}
