"use client";

import { isEventModuleEnabled } from "@prism/types";
import type { ReactNode } from "react";
import Link from "next/link";
import { FileSignature } from "lucide-react";
import { ClientBillingTab } from "../../billing";
import { ClientBriefingTab } from "../../briefing";
import { ClientDocumentsTab } from "../../documents";
import { ClientProposalTab } from "../../proposal";
import { manilaDateKey } from "@prism/ui/format-date";
import { ClientActionLists } from "../../shared/client-action-lists";
import { ClientChangeDeadlineNotice } from "../../shared/client-change-deadline-notice";
import { dashboardHref, useClientWorkspace, type ClientWorkspaceValue } from "../../workspace/shared";
import { CLIENT_CONFORME_REVIEW_HREF, isClientRouteOpen } from "../../workspace/model/client-dashboard-navigation";
import { PrismEmptyLine, PrismSection } from "@prism/ui/page-blocks";
import { ClientRouteTabs } from "../../shared/client-route-tabs";
import { ClientOverviewTab } from "./client-overview-tab";
import { ClientOcularVisitPanel } from "./client-ocular-visit-panel";
import { ClientGuestsView } from "./client-guests-view";
import { ClientFloorPlanView } from "./client-floorplan-view";
import { ClientMessagesView } from "../../messages";
import { ClientCloseoutView } from "../../closeout/views/client-closeout-view";
import { ClientChangeRequestsPanel } from "../../change-requests";
import type { ClientDashboardRoute } from "../../workspace/shared";

const OCULAR_VISIT_DONE = new Set(["completed", "waived"]);

function renderOverview(ctx: ClientWorkspaceValue) {
  const { selectedEvent, officialDraft } = ctx;
  if (!selectedEvent) return null;
  // The site visit comes before the official floorplan: the request form leads until it is asked for, then the
  // visit is a Coming up line until it is done.
  // A limited portal (before the conforme) asks for no venue visit yet.
  const visitOpen = selectedEvent.clientPortalStatus !== "limited" && (!ctx.ocularVisit || !OCULAR_VISIT_DONE.has(ctx.ocularVisit.status));
  const visitAsked = ctx.ocularVisit?.status === "requested" || ctx.ocularVisit?.status === "scheduled";
  return (
    <div className="space-y-4">
      <ClientOverviewTab
        ocularVisit={ctx.ocularVisit}
        afterLead={visitOpen && !visitAsked ? <ClientOcularVisitPanel busy={ctx.busy === "ocular-visit"} onSubmit={ctx.submitOcularVisit} /> : null}
        selectedEvent={selectedEvent}
        briefing={ctx.briefing}
        payments={ctx.payments}
        billing={ctx.billing}
        documents={ctx.documents}
        officialDraft={officialDraft}
        preferenceDraftCount={ctx.preferenceDrafts.length}
        onOpenOfficialFloorplan={
          officialDraft
            ? () => ctx.openFloorplanEditor(officialDraft, officialDraft.status === "approved")
            : undefined
        }
        setTab={(next) => ctx.navigateToEventRoute(next)}
      />
    </div>
  );
}

function renderActions(ctx: ClientWorkspaceValue) {
  const event = ctx.selectedEvent;
  if (!event) return null;
  return (
    <div className="space-y-4">
      <ClientChangeDeadlineNotice event={event} todayKey={manilaDateKey()} />
      <ClientActionLists
        actions={ctx.clientActions}
        onAction={ctx.runClientAction}
        todayKey={manilaDateKey()}
        scope="event"
        emptyAction={event.archived ? undefined : { label: "Request a change", href: dashboardHref("changes", event.id) }}
      />
    </div>
  );
}

function renderProposal(ctx: ClientWorkspaceValue) {
  if (!ctx.selectedEvent) return null;
  return (
    <ClientProposalTab setTab={(next) => ctx.navigateToEventRoute(next)} />
  );
}

function renderChanges(ctx: ClientWorkspaceValue) {
  const event = ctx.selectedEvent;
  if (!event) return null;
  return (
    <ClientChangeRequestsPanel
      key={event.id}
      eventId={event.id}
      canRequest={!event.archived}
      notice={<ClientChangeDeadlineNotice event={event} todayKey={manilaDateKey()} />}
    />
  );
}

const EVENT_ROUTE_RENDERERS: Partial<Record<ClientDashboardRoute, (ctx: ClientWorkspaceValue) => ReactNode>> = {
  overview: renderOverview,
  // Progress folded into the overview's journey; old links land there.
  progress: renderOverview,
  guests: () => <ClientGuestsView />,
  actions: renderActions,
  briefing: (ctx) => ctx.selectedEvent ? (
    <ClientBriefingTab
      eventId={ctx.selectedEvent.id}
      // The client lists its own suppliers once the conforme opens the full portal, as the API allows.
      ownSuppliersEnabled={ctx.selectedEvent.clientPortalStatus === "unlocked" && isEventModuleEnabled(ctx.selectedEvent, "client_owned_suppliers")}
      briefing={ctx.briefing}
      busy={ctx.busy === "briefing"}
      onSubmit={ctx.submitBriefing}
    />
  ) : null,
  proposal: renderProposal,
  floorplan: () => <ClientFloorPlanView />,
  documents: () => <ClientDocumentsTab />,
  billing: (ctx) => <ClientBillingTab eventId={ctx.selectedEvent?.id} eventName={ctx.selectedEvent?.eventName} payments={ctx.payments} billing={ctx.billing} disputes={ctx.disputes} />,
  messages: () => <ClientMessagesView />,
  changes: renderChanges,
  summary: (ctx) => ctx.selectedEvent ? <ClientCloseoutView key={ctx.selectedEvent.id} eventId={ctx.selectedEvent.id} archived={ctx.selectedEvent.archived} /> : null,
};

/** Before the conforme the portal shows only the briefing and proposal; every other page says when it opens. */
function OpensAfterConforme({ eventId }: { eventId?: string }) {
  return (
    <PrismSection id="opens-after-conforme" title="Opens after the conforme" description="Answer your briefing and approve the proposal first. PMCM then sends the conforme, and signing it opens the rest of your event workspace.">
      <PrismEmptyLine>
        {eventId ? <a className="font-medium text-primary hover:text-primary/80" href={dashboardHref("proposal", eventId)}>Go to your proposal</a> : "Choose an event to continue."}
      </PrismEmptyLine>
    </PrismSection>
  );
}

/** Everything the client owes and their change requests, opened from the overview; the tabs are the way between them. */
const PLANNING_TABS: Array<{ route: ClientDashboardRoute; label: string }> = [
  { route: "actions", label: "To do" },
  { route: "changes", label: "Changes" },
];

/** Once the conforme is signed, Proposal & conforme holds what the event was agreed on: the proposal, the briefing, the conforme. */
const AGREED_TABS: Array<{ route: ClientDashboardRoute; label: string }> = [
  { route: "proposal", label: "Proposal" },
  { route: "briefing", label: "Briefing" },
];

export function ClientEventRouteBody() {
  const ctx = useClientWorkspace();
  const render = EVENT_ROUTE_RENDERERS[ctx.route];
  if (!render) return null;
  const { selectedEvent } = ctx;
  if (!isClientRouteOpen(ctx.route, selectedEvent)) return <OpensAfterConforme eventId={selectedEvent?.id} />;
  const planningRoute = PLANNING_TABS.some((tab) => tab.route === ctx.route);
  const agreedRoute = AGREED_TABS.some((tab) => tab.route === ctx.route) && selectedEvent?.clientPortalStatus !== "limited";
  if (agreedRoute && selectedEvent) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <ClientRouteTabs
            label="Proposal and conforme"
            activeId={ctx.route}
            tabs={AGREED_TABS.map((tab) => ({ id: tab.route, label: tab.label, href: dashboardHref(tab.route, selectedEvent.id) }))}
          />
          <Link href={CLIENT_CONFORME_REVIEW_HREF} className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline">
            <FileSignature aria-hidden className="size-4" />Your conforme
          </Link>
        </div>
        {render(ctx)}
      </div>
    );
  }
  if (!planningRoute || !selectedEvent) return render(ctx);
  return (
    <div className="space-y-4">
      <ClientRouteTabs
        label="To do and changes"
        activeId={ctx.route}
        tabs={PLANNING_TABS.map((tab) => ({ id: tab.route, label: tab.label, href: dashboardHref(tab.route, selectedEvent.id) }))}
      />
      {render(ctx)}
    </div>
  );
}
