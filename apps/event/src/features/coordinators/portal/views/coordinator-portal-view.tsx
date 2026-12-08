"use client";

import dynamic from "next/dynamic";
import { EventDashboardSkeleton, SkeletonCard, SkeletonLine } from "@/app/(portal)/dashboard/components/event-dashboard-skeleton";
import { useCoordinatorHomePrefetch } from "../../desk/view-models/use-coordinator-home-prefetch";
import { useCoordinatorPortalViewModel } from "../view-models/use-coordinator-portal-view-model";
import { ErrorState } from "@prism/ui/components/error-state";

const CoordinatorView = dynamic(() => import("../../desk/views/coordinator-view").then((mod) => mod.CoordinatorView));

export function CoordinatorPortalView() {
  const vm = useCoordinatorPortalViewModel();
  useCoordinatorHomePrefetch();
  if (vm.workspace && vm.session) {
    return <CoordinatorView session={vm.session} state={vm.workspace} onRefresh={vm.refresh} onSignOut={() => void vm.signOut()} />;
  }
  return (
    <main className="grid min-h-screen place-items-center bg-background px-6">
      {vm.status === "error" ? (
        <ErrorState framed className="w-full max-w-md" title="Couldn't open your coordinator desk" description={vm.error} onRetry={() => void vm.refresh()} />
      ) : (
        <div className="w-full" aria-busy="true" aria-label="Loading your coordinator desk">
          <SkeletonCard>
            <div className="flex items-center gap-3">
              <SkeletonLine className="size-10 rounded-md" />
              <div>
                <SkeletonLine className="h-4 w-44 rounded-md" />
                <SkeletonLine className="mt-2 h-3 w-64 rounded-md" />
              </div>
            </div>
          </SkeletonCard>
          <div className="mt-5">
            <EventDashboardSkeleton variant="coordinator" />
          </div>
        </div>
      )}
    </main>
  );
}
