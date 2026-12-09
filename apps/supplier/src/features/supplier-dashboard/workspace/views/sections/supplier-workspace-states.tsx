"use client";

import { ShieldCheck } from "lucide-react";
import { Alert, AlertDescription } from "@prism/ui/components/alert";
import { Button } from "@prism/ui/components/button";
import { Card } from "@prism/ui/components/card";
import { LoadingState } from "@prism/ui/components/loading-state";
import { Skeleton } from "@prism/ui/components/skeleton";
import { PrismPortalShellSkeleton } from "@prism/ui/portal-shell-skeleton";

export function SupplierWorkspaceLoading() {
  return (
    <PrismPortalShellSkeleton label="Opening your supplier workspace…">
      <SupplierWorkspaceSkeletonBody />
    </PrismPortalShellSkeleton>
  );
}

function SupplierWorkspaceSkeletonBody() {
  return (
    <div className="grid gap-4">
      <div className="grid gap-4 md:grid-cols-3">
        {[0, 1, 2].map((key) => (
          <Card key={key} className="gap-3 p-4">
            <Skeleton className="h-6 w-12" />
            <Skeleton className="h-3.5 w-28" />
          </Card>
        ))}
      </div>
      <Card className="p-4"><LoadingState label="Loading your workspace…" shape="table" columns={4} rows={5} /></Card>
    </div>
  );
}

export function SupplierWorkspaceSkeleton() {
  return (
    <div role="status" aria-busy="true" className="grid gap-4">
      <span className="sr-only">Loading your workspace…</span>
      <div aria-hidden="true" className="contents"><SupplierWorkspaceSkeletonBody /></div>
    </div>
  );
}

export function SupplierWrongPortalView({ onSignIn }: { onSignIn: () => void }) {
  return (
    <main className="grid min-h-screen place-items-center bg-background px-6">
      <Card className="w-full max-w-md p-8">
        <ShieldCheck className="size-12 rounded-lg bg-attention-soft p-2.5 text-attention" />
        <h1 className="mt-5 text-xl font-semibold text-foreground">Wrong portal for this account.</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Supplier dashboard access requires an approved supplier account.
        </p>
        <Button className="mt-5 rounded-lg font-semibold" onClick={onSignIn}>
          Use supplier sign-in
        </Button>
      </Card>
    </main>
  );
}

export function SupplierWorkspaceBanners({ error, notice }: { error: string | null; notice: string | null }) {
  return (
    <>
      {error ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {notice ? (
        <Alert role="status" className="border-success/25 bg-success/8 text-success">
          <AlertDescription className="text-success">{notice}</AlertDescription>
        </Alert>
      ) : null}
    </>
  );
}
