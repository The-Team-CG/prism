"use client";

import Link from "next/link";
import { Plus } from "lucide-react";
import { manilaDateKey } from "@prism/ui/format-date";
import { Button } from "@prism/ui/components/button";
import { PrismPageColumn } from "@prism/ui/page-blocks";
import { pmcmSupportContactFromEnvironment } from "@/lib/portal-urls";
import { selectClientAccountActions } from "../../workspace/model/client-dashboard-selectors";
import { dashboardHref, useClientWorkspace } from "../../workspace/shared";
import { clientHomeSummaryLine, timeOfDayGreeting } from "../model/client-home-summary";
import { ClientHomeEvents, ClientHomeEventTeam, ClientHomeTodo } from "./sections/client-home-sections";

/**
 * The client's Home: a greeting with how much needs them, one to-do list across their events, their events as cards
 * each with its next step, and how to reach PMCM. Notices and new statements are in Notifications.
 */
export function ClientHomeView() {
  const { state, session, actionCenter, actionCenterLoadFailed, events, setSelectedEventId, runClientAction } = useClientWorkspace();
  if (!state) return null;

  const todayKey = manilaDateKey();
  const actions = selectClientAccountActions(actionCenter);
  const own = actions.filter((action) => action.stage === "needs_client");
  const support = pmcmSupportContactFromEnvironment();
  const firstName = session.name.trim().split(/\s+/)[0];

  return (
    <PrismPageColumn>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div>
          <p className="font-heading text-2xl font-bold tracking-tight text-foreground">{timeOfDayGreeting(new Date().getHours())}{firstName ? `, ${firstName}` : ""}</p>
          {actionCenter ? <p className="text-sm text-muted-foreground">{clientHomeSummaryLine(own)}</p> : null}
        </div>
        <Button asChild><Link href="/dashboard/request"><Plus className="size-4" /> Plan a new event</Link></Button>
      </div>
      {actionCenterLoadFailed && actionCenter ? <p role="alert" className="rounded-lg bg-attention-soft px-4 py-3 text-sm text-attention">The latest refresh failed. These are your last loaded updates. Refresh the page to try again.</p> : null}
      {actionCenter || actionCenterLoadFailed ? (
        <ClientHomeTodo actionCenter={actionCenter} actions={actions} runClientAction={runClientAction} loadFailed={actionCenterLoadFailed} todayKey={todayKey} />
      ) : null}
      <ClientHomeEvents
        events={events}
        actions={actions}
        viewAllHref="/dashboard/events"
        requestHref="/dashboard/request"
        eventHref={(eventId) => dashboardHref("overview", eventId)}
        onOpen={setSelectedEventId}
        todayKey={todayKey}
      />
      <ClientHomeEventTeam messagesHref="/dashboard/messages" email={support.email} phone={support.phone} />
    </PrismPageColumn>
  );
}
