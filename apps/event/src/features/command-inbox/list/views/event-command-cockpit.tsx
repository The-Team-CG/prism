"use client";

import type { LucideIcon } from "lucide-react";
import {
  Archive,
  BadgeCheck,
  CalendarClock,
  CheckCircle2,
  CircleDot,
  ClipboardList,
  FileCheck2,
  Gamepad2,
  Gavel,
  LayoutGrid,
  ListChecks,
  MapPinned,
  MessageSquareText,
  QrCode,
  Radio,
  ReceiptText,
  ShieldCheck,
  Truck,
  UserCheck,
  WifiOff,
} from "lucide-react";
import type * as React from "react";

import type { PrismDefenseReadiness, PrismEvent, PrismFloorPlanDraft, PrismUserRole } from "@prism/types";
import { PRISM_LIFECYCLE_STAGE_LABELS } from "@prism/types";
import { isPmcmAdmin } from "@/app/lib/role-guards";
import { Button } from "@prism/ui/components/button";
import { StatusBadge } from "@prism/ui/components/status-badge";
import { formatPortalDate } from "@prism/ui/format-date";
import { label, pluralize } from "@/features/pmcm-kit";
import { Card } from "@prism/ui/components/card";

/* ── Inline primitives (replacing @prism/ui blocks) ────────────── */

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

type CompactRecordItem = {
  id: string;
  title: string;
  description?: string;
  meta?: string;
  status?: string;
  icon?: LucideIcon;
  active?: boolean;
  onSelect?: () => void;
};

function CompactRecordList({ items, emptyText = "No records available.", className }: { items: CompactRecordItem[]; emptyText?: string; className?: string }) {
  if (!items.length) {
    return (
      <p className={`rounded-md border border-dashed border-border bg-secondary/40 px-4 py-6 text-center text-sm text-muted-foreground ${className ?? ""}`}>
        {emptyText}
      </p>
    );
  }
  return (
    <div className={`flex flex-col divide-y divide-border ${className ?? ""}`}>
      {items.map((item) => {
        const Icon = item.icon;
        const cls = `border-l-2 border-l-transparent px-3 py-3 transition ${item.active ? "border-l-primary bg-secondary/60" : "hover:bg-muted/50"}`;
        const content = (
          <span className="flex w-full items-start gap-3 text-left">
            {Icon ? (
              <span className="grid size-9 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground">
                <Icon className="size-4" />
              </span>
            ) : null}
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="truncate text-sm font-semibold text-foreground">{item.title}</span>
                {item.status ? <StatusBadge status={item.status} /> : null}
              </span>
              {item.description ? <span className="mt-0.5 block line-clamp-2 text-xs leading-5 text-muted-foreground">{item.description}</span> : null}
              {item.meta ? <span className="mt-0.5 block text-xs font-medium text-muted-foreground">{item.meta}</span> : null}
            </span>
          </span>
        );
        return item.onSelect
          ? <button key={item.id} type="button" onClick={item.onSelect} className={cls}>{content}</button>
          : <div key={item.id} className={cls}>{content}</div>;
      })}
    </div>
  );
}

type WorkflowTabItem = {
  id: string;
  label: string;
  icon?: LucideIcon;
  badge?: number;
  disabled?: boolean;
};

function WorkflowTabs({ items, activeId, onSelect }: { items: WorkflowTabItem[]; activeId: string; onSelect: (id: string) => void }) {
  return (
    <Card className="gap-0 block overflow-x-auto rounded-lg border border-border bg-card p-1.5">
      <div className="flex min-w-max gap-1">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              disabled={item.disabled}
              data-active={item.id === activeId}
              onClick={() => onSelect(item.id)}
              className="flex h-9 shrink-0 items-center gap-2 rounded-md px-3.5 text-sm font-semibold text-muted-foreground transition hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-45 data-[active=true]:bg-primary data-[active=true]:font-semibold data-[active=true]:text-primary-foreground"
            >
              {Icon ? <Icon className="size-4" /> : null}
              <span>{item.label}</span>
              {item.badge ? (
                <span className="rounded-full bg-background/70 px-1.5 text-3xs font-semibold text-current">{item.badge}</span>
              ) : null}
            </button>
          );
        })}
      </div>
    </Card>
  );
}

function PageHeader({ eyebrow, title, description, meta, action }: {
  eyebrow?: string;
  title: string;
  description?: string;
  meta?: Array<string | React.ReactNode>;
  action?: React.ReactNode;
}) {
  return (
    <section className="rounded-md border border-border bg-card px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          {eyebrow ? <p className="text-xs font-medium text-muted-foreground">{eyebrow}</p> : null}
          <h2 className="mt-0.5 text-lg font-semibold leading-tight text-foreground sm:text-xl">{title}</h2>
          {description ? <p className="mt-1 max-w-3xl text-sm leading-5 text-muted-foreground">{description}</p> : null}
          {meta?.length ? (
            <div className="mt-2 flex flex-wrap gap-2">
              {meta.map((item, i) =>
                typeof item === "string"
                  ? <span key={i} className="rounded-full border border-border bg-card px-2.5 py-0.5 text-xs font-semibold text-foreground">{item}</span>
                  : <span key={i}>{item}</span>
              )}
            </div>
          ) : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
    </section>
  );
}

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

export interface PmcmWorkflowTabItem {
  id: PmcmDetailTab;
  label: string;
  icon: LucideIcon;
  badge?: number;
}

export function buildEventWorkflowTabs({
  draftsCount,
  quotesCount,
  assignmentsCount,
  paymentsCount,
  openChecksCount,
  role,
}: {
  draftsCount: number;
  quotesCount: number;
  assignmentsCount: number;
  paymentsCount: number;
  openChecksCount: number;
  role: PrismUserRole;
}): PmcmWorkflowTabItem[] {
  const tabs: PmcmWorkflowTabItem[] = [
    { id: "overview", label: "Overview", icon: ClipboardList },
    { id: "floorplans", label: "Floorplans", icon: MapPinned, badge: draftsCount || undefined },
    { id: "briefing", label: "Briefing", icon: FileCheck2 },
    { id: "suppliers", label: "Suppliers", icon: Truck, badge: quotesCount || undefined },
    { id: "registration", label: "Registration", icon: QrCode },
    { id: "coordinators", label: "Coordinators", icon: UserCheck, badge: assignmentsCount || undefined },
    { id: "live-ops", label: "Live ops", icon: Radio },
    { id: "games", label: "Games", icon: Gamepad2 },
    { id: "billing", label: "Finance", icon: ReceiptText, badge: paymentsCount || undefined },
    { id: "compliance", label: "Rules & compliance", icon: ShieldCheck, badge: openChecksCount || undefined },
    { id: "closure", label: "Post-event", icon: Archive },
    { id: "decisions", label: "Decision log", icon: Gavel },
    { id: "messages", label: "Messages", icon: MessageSquareText },
  ];
  // The decision log is PMCM-only (FL-019); the API refuses every other role as well.
  return isPmcmAdmin(role)
    ? tabs
    : tabs.filter((tab) => tab.id !== "floorplans" && tab.id !== "decisions" && (role === "coordinator" || tab.id !== "games"));
}

export function EventQueuePanel({
  events,
  selectedEventId,
  onSelectEvent,
}: {
  events: PrismEvent[];
  selectedEventId?: string;
  onSelectEvent: (eventId: string) => void;
}) {
  return (
    <section className="rounded-lg border border-border bg-card p-3">
      <div className="flex items-center justify-between gap-3 px-2 pb-2">
        <div>
          <p className="text-sm text-muted-foreground">Event queue</p>
          <p className="mt-1 text-xs text-muted-foreground">{events.length} active PMCM workspace(s)</p>
        </div>
      </div>
      <CompactRecordList
        className="mt-2"
        emptyText="No accepted inquiry with signed conforme yet."
        items={events.map((event) => ({
          id: event.id,
          title: event.eventName,
          description: `${event.clientName} - portal ${label(event.clientPortalStatus)}`,
          meta: formatPortalDate(event.eventDate),
          status: event.status,
          icon: CalendarClock,
          active: event.id === selectedEventId,
          onSelect: () => onSelectEvent(event.id),
        }))}
      />
    </section>
  );
}

export function SelectedEventCockpit({
  event,
  defenseReadiness,
  openActionCount,
  action,
}: {
  event: PrismEvent;
  defenseReadiness: PrismDefenseReadiness | null;
  openActionCount: number;
  action?: React.ReactNode;
}) {
  const readinessLabel = defenseReadiness
    ? `${defenseReadiness.score}% ${label(defenseReadiness.overallStatus)}`
    : `${openActionCount} open action${openActionCount === 1 ? "" : "s"}`;

  return (
    <div className="space-y-3">
      <PageHeader
        eyebrow="PMCM selected-event cockpit"
        title={event.eventName}
        description={`Client, floorplan, suppliers, finance, live operations, and archive readiness for ${event.clientName}.`}
        meta={[
          <StatusBadge key="event-status" status={event.status} />,
          <StatusBadge key="floorplan-status" status={event.floorPlanStatus} label={`Floorplan ${label(event.floorPlanStatus)}`} />,
          defenseReadiness ? (
            <StatusBadge
              key="readiness-status"
              status={defenseReadiness.overallStatus === "ready" ? "completed" : defenseReadiness.overallStatus === "blocked" ? "open" : "pending"}
              label={`Readiness ${label(defenseReadiness.overallStatus)}`}
            />
          ) : (
            `${openActionCount} open actions`
          ),
        ]}
        action={action}
      />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Client", value: event.clientName, detail: event.clientPortalStatus === "unlocked" ? "Client portal unlocked" : "Client portal locked" },
          { label: "Event date", value: formatPortalDate(event.eventDate), detail: event.readiness ?? "Readiness pending" },
          { label: "Event readiness", value: readinessLabel, detail: defenseReadiness ? `Stage: ${PRISM_LIFECYCLE_STAGE_LABELS[defenseReadiness.lifecycleStage]}` : "Loading readiness check" },
          { label: "Guest access", value: event.guestAccessCode ?? "Pending", detail: event.guestAccessCode ? "Ready for guest portal access" : "Generated after event setup" },
        ].map((item) => (
          <Card key={item.label} className="gap-0 block rounded-lg border border-border bg-card px-4 py-3">
            <p className="text-xs font-medium text-muted-foreground">{item.label}</p>
            <p className="mt-1 truncate text-sm font-semibold text-foreground">{item.value}</p>
            <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">{item.detail}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function DefenseControlPanel({
  defenseReadiness,
  onSelectTab,
}: {
  defenseReadiness: PrismDefenseReadiness;
  onSelectTab: (tab: PmcmDetailTab) => void;
}) {
  const checklist = [
    {
      key: "briefing",
      label: "Briefing",
      detail: defenseReadiness.summary.briefingSubmitted ? "Client brief is captured." : "Submit the client briefing before walkthrough.",
      ready: defenseReadiness.summary.briefingSubmitted,
      tab: "briefing" as PmcmDetailTab,
    },
    {
      key: "floorplan",
      label: "Official floorplan",
      detail: defenseReadiness.summary.officialFloorplanApproved ? "Approved layout is available." : "Approve one PMCM floorplan draft.",
      ready: defenseReadiness.summary.officialFloorplanApproved,
      tab: "floorplans" as PmcmDetailTab,
    },
    {
      key: "suppliers",
      label: "Supplier coverage",
      detail: `${defenseReadiness.summary.quoteRequests} request batch(es), ${defenseReadiness.summary.selectedSuppliers} selected supplier(s).`,
      ready: defenseReadiness.summary.selectedSuppliers > 0,
      tab: "suppliers" as PmcmDetailTab,
    },
    {
      key: "coordinators",
      label: "Coordinator staffing",
      detail: `${defenseReadiness.summary.coordinatorAssignments} assignment(s), ${defenseReadiness.summary.pendingCoordinatorAcknowledgments} pending ack(s).`,
      ready: defenseReadiness.summary.coordinatorAssignments > 0 && defenseReadiness.summary.pendingCoordinatorAcknowledgments === 0,
      tab: "coordinators" as PmcmDetailTab,
    },
    {
      key: "finance",
      label: "Finance",
      detail: `${pluralize(defenseReadiness.summary.billingStatements, "billing statement")}, ${pluralize(defenseReadiness.summary.unpaidMilestones, "unpaid milestone")}.`,
      ready: defenseReadiness.summary.billingStatements > 0 && defenseReadiness.summary.unpaidMilestones === 0,
      tab: "billing" as PmcmDetailTab,
    },
    {
      key: "closure",
      label: "Post-event",
      detail: defenseReadiness.summary.closureReady ? "Close gates are ready." : "Resolve close gates or document override reason.",
      ready: defenseReadiness.summary.closureReady,
      tab: "closure" as PmcmDetailTab,
    },
  ];

  return (
    <section className="rounded-lg border border-border bg-card px-4 py-4 sm:px-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <p className="text-sm text-muted-foreground">Readiness control</p>
          <h3 className="mt-1 text-lg font-semibold text-foreground">{defenseReadiness.score}% lifecycle ready</h3>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            Current stage: {PRISM_LIFECYCLE_STAGE_LABELS[defenseReadiness.lifecycleStage]}. The checklist keeps the selected event ready across briefing, floorplans, suppliers, finance, and closure.
          </p>
        </div>
        <div className="grid min-w-[220px] grid-cols-2 gap-4 border-l border-border bg-background/60 px-3 py-2.5">
          <div>
            <p className="text-xs font-medium text-muted-foreground">Guests</p>
            <p className="mt-1 text-xl font-semibold text-foreground">{defenseReadiness.summary.guestAttendanceCount}</p>
          </div>
          <div>
            <p className="text-xs font-medium text-muted-foreground">Open ops</p>
            <p className="mt-1 text-xl font-semibold text-foreground">{defenseReadiness.summary.openLiveOpsItems}</p>
          </div>
        </div>
      </div>
      {defenseReadiness.liveAiBlocked && (
        <div className="mt-4 flex flex-wrap items-start gap-3 border-l border-attention bg-attention/8 px-3 py-2.5 text-sm">
          <WifiOff className="mt-0.5 size-4 shrink-0 text-attention" />
          <div className="min-w-0">
            <p className="font-semibold text-foreground">Local-only operations mode</p>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              Live AI, QR scanning, SendGrid/Viber, OAuth, external auth, and production adapters remain blocked for this pass.
              {defenseReadiness.deferredScope.length > 0 ? ` Deferred scope: ${defenseReadiness.deferredScope.map(label).join(", ")}.` : null}
            </p>
          </div>
        </div>
      )}
      <div className="mt-4 divide-y divide-border">
        {checklist.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => onSelectTab(item.tab)}
            className="w-full border-l-2 border-l-transparent px-3 py-3 text-left transition hover:border-l-primary hover:bg-muted/50"
          >
            <div className="flex items-start gap-3">
              <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground">
                {item.ready ? <CheckCircle2 className="size-4" /> : <CircleDot className="size-4" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-foreground">{item.label}</span>
                  <StatusBadge status={item.ready ? "completed" : "pending"} label={item.ready ? "Ready" : "Needs work"} />
                </span>
                <span className="mt-1 block text-xs leading-5 text-muted-foreground">{item.detail}</span>
              </span>
            </div>
          </button>
        ))}
      </div>
      <div className="mt-4">
        <div className="mb-2 flex items-center gap-2">
          <ListChecks className="size-4 text-primary" />
          <p className="text-xs font-medium text-muted-foreground">Action queue</p>
        </div>
      </div>
      <div className="divide-y divide-border">
        {defenseReadiness.nextActions.map((action) => (
          <button
            key={action.key}
            type="button"
            onClick={() => onSelectTab(action.targetTab as PmcmDetailTab)}
            className="w-full border-l-2 border-l-transparent px-3 py-3 text-left transition hover:border-l-primary hover:bg-muted/50"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-foreground">{action.label}</p>
              <StatusBadge
                status={action.status === "done" ? "completed" : action.status === "blocked" ? "open" : "pending"}
                label={label(action.status)}
              />
            </div>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">{action.detail}</p>
          </button>
        ))}
        {defenseReadiness.nextActions.length === 0 && (
          <div className="rounded-lg border border-dashed border-border bg-secondary/35 p-4 text-sm text-muted-foreground md:col-span-2 xl:col-span-4">
            No open readiness actions. Keep this event selected and review the briefing, floorplan, finance, and post-event tabs.
          </div>
        )}
      </div>
    </section>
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

export function EventWorkflowTabs({
  items,
  activeTab,
  onSelectTab,
}: {
  items: PmcmWorkflowTabItem[];
  activeTab: PmcmDetailTab;
  onSelectTab: (tab: PmcmDetailTab) => void;
}) {
  return <WorkflowTabs items={items} activeId={activeTab} onSelect={(item) => onSelectTab(item as PmcmDetailTab)} />;
}
