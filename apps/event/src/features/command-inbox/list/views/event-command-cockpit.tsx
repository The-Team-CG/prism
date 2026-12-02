"use client";

import type { LucideIcon } from "lucide-react";
import { BadgeCheck, LayoutGrid, ShieldCheck, Truck } from "lucide-react";
import type * as React from "react";

import type { PrismFloorPlanDraft } from "@prism/types";
import { StatusBadge } from "@prism/ui/components/status-badge";

export type PmcmDetailTab =
  | "overview"
  | "files"
  | "floorplans"
  | "briefing"
  | "suppliers"
  | "registration"
  | "games"
  | "coordinators"
  | "live-ops"
  | "billing"
  | "compliance"
  | "closure"
  | "decisions"
  | "messages";

type StatusSummaryItem = {
  id: string;
  label: string;
  value: React.ReactNode;
  icon?: LucideIcon;
  status?: string;
  detail?: string;
};

function StatusSummary({ items }: { items: StatusSummaryItem[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <div key={item.id} className="rounded-lg border border-border bg-background/80 p-3.5">
            <div className="flex items-start gap-3">
              {Icon ? (
                <span className="grid size-9 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground">
                  <Icon className="size-4" />
                </span>
              ) : null}
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-muted-foreground">{item.label}</p>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-sm font-semibold text-foreground">
                  <span className="min-w-0 truncate">{item.value}</span>
                  {item.status ? <StatusBadge status={item.status} /> : null}
                </div>
                {item.detail ? <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground">{item.detail}</p> : null}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function SelectedEventStatusSummary({
  drafts,
  activeDraft,
  quoteRequestCount,
  quoteCount,
  openCheckCount,
}: {
  drafts: PrismFloorPlanDraft[];
  activeDraft?: PrismFloorPlanDraft;
  quoteRequestCount: number;
  quoteCount: number;
  openCheckCount: number;
}) {
  return (
    <StatusSummary
      items={[
        { id: "drafts", label: "Floorplan drafts", value: drafts.length, icon: LayoutGrid, detail: "PMCM drafts plus client preferences." },
        { id: "active-layout", label: "Official layout", value: activeDraft ? "Ready" : "Pending", icon: BadgeCheck, status: activeDraft?.status ?? "pending" },
        { id: "supplier-quotes", label: "Supplier quotes", value: quoteCount, icon: Truck, detail: `${quoteRequestCount} request batch(es).` },
        {
          id: "open-checks",
          label: "Post-event checks",
          value: openCheckCount,
          icon: ShieldCheck,
          status: openCheckCount > 0 ? "open" : "completed",
        },
      ]}
    />
  );
}
