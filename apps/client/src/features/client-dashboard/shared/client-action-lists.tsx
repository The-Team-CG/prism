"use client";

import Link from "next/link";
import { CheckCircle2, Clock } from "lucide-react";
import { daysUntil, formatPortalDate, formatPortalDateTime, manilaCalendarKey } from "@prism/ui/format-date";
import { PrismListCluster, type PrismListTone } from "@prism/ui/action-list";
import { Button } from "@prism/ui/components/button";
import { PrismEmptyLine, PrismSection } from "@prism/ui/page-blocks";
import { formatStatusLabel, type ClientDashboardAction } from "../workspace/model/client-dashboard-view-rules";
import { addendumSignedAmount } from "../addenda/model/client-addenda-rules";
import { CLIENT_PROPOSAL_REVISION_CAP } from "../proposal/model/proposal-review-rules";
import { clientActionRowTone, dueState } from "../home/model/client-home-summary";
import { ClientListRow } from "./client-list-ui";
import { EmptyState } from "@prism/ui/components/empty-state";

type OnAction = (action: ClientDashboardAction) => void;

export const CLIENT_NEEDS_YOU_WINDOW_DAYS = 7;

export function isClientActionNow(action: ClientDashboardAction, todayKey: string): boolean {
  if (action.decision || action.priority === "critical") return true;
  if (!action.dueAt) return Boolean(action.blocking);
  const days = daysUntil(manilaCalendarKey(action.dueAt), todayKey);
  return days !== null && days <= CLIENT_NEEDS_YOU_WINDOW_DAYS;
}

export function orderNeedsYou(actions: ClientDashboardAction[]): ClientDashboardAction[] {
  const rank = (action: ClientDashboardAction) =>
    action.priority === "critical" ? 0 : action.decision ? 1 : action.blocking || action.priority === "attention" ? 2 : 3;
  const due = (action: ClientDashboardAction) => action.dueAt ?? "9999";
  return actions
    .map((action, index) => ({ action, index }))
    .sort((a, b) => rank(a.action) - rank(b.action) || due(a.action).localeCompare(due(b.action)) || a.index - b.index)
    .map((entry) => entry.action);
}

function rowStatus(action: ClientDashboardAction, todayKey: string): { status: string; detail?: string; tone?: PrismListTone; title?: string } {
  if (action.stage === "done") return { status: action.decidedAt ? formatPortalDate(action.decidedAt) : "Done", tone: "done" };
  const decision = action.decision;
  if (decision?.kind === "addendum") {
    if (decision.financialDelta === 0) return { status: "No change", detail: "to your contract amount" };
    return { status: addendumSignedAmount(decision.financialDelta), detail: decision.financialDelta > 0 ? "to your contract" : "from your contract", tone: "attention" };
  }
  if (decision?.kind === "proposal") {
    return { status: `${decision.revisionsLeft} of ${CLIENT_PROPOSAL_REVISION_CAP} left`, detail: "change requests", tone: "neutral" };
  }
  const due = dueState(action.dueAt, todayKey);
  if (due) return { status: due.label, tone: due.tone, title: action.dueAt ? formatPortalDateTime(action.dueAt) : undefined };
  return { status: formatStatusLabel(action.status) };
}

function rowTone(action: ClientDashboardAction): PrismListTone {
  if (action.stage === "done") return "done";
  if (action.stage !== "needs_client" || action.decision) return "neutral";
  return clientActionRowTone(action);
}

function rowMeta(action: ClientDashboardAction, showEvent: boolean): string | undefined {
  const meta = [showEvent ? action.eventName : null, action.description].filter(Boolean).join(" · ");
  return meta || undefined;
}

function changeNoteDetail(action: ClientDashboardAction) {
  const note = action.decision?.kind === "proposal" ? action.decision.changeNote.trim() : "";
  return note ? <><span className="font-semibold">What changed:</span> {note}</> : undefined;
}

function ActionRow({ action, todayKey, onAction, showEvent, primary }: {
  action: ClientDashboardAction;
  todayKey: string;
  onAction: OnAction;
  showEvent: boolean;
  primary: boolean;
}) {
  const owed = action.stage === "needs_client";
  const meta = rowMeta(action, showEvent);
  const status = rowStatus(action, todayKey);
  return (
    <ClientListRow
      icon={action.stage === "done" ? CheckCircle2 : action.icon}
      tone={rowTone(action)}
      decision={owed && Boolean(action.decision)}
      primary={primary}
      title={action.title}
      meta={meta}
      metaTitle={meta}
      detail={changeNoteDetail(action)}
      tag={owed && action.priority === "critical" ? "Blocking" : undefined}
      status={status.status}
      statusDetail={status.detail}
      statusTone={status.tone}
      statusTitle={status.title}
      action={action.ctaLabel}
      onOpen={() => onAction(action)}
    />
  );
}

function RowList({ actions, todayKey, onAction, showEvent, primaryId }: {
  actions: ClientDashboardAction[];
  todayKey: string;
  onAction: OnAction;
  showEvent: boolean;
  primaryId?: string;
}) {
  return (
    <ul className="divide-y divide-border">
      {actions.map((action) => <ActionRow key={action.id} action={action} todayKey={todayKey} onAction={onAction} showEvent={showEvent} primary={action.id === primaryId} />)}
    </ul>
  );
}

function laterSummary(actions: ClientDashboardAction[]): string {
  const titles = [...new Set(actions.map((action) => action.title.toLowerCase()))];
  const text = titles.length <= 2 ? titles.join(" and ") : `${titles.slice(0, 2).join(", ")} and ${titles.length - 2} more`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

type ListScope = "account" | "event";

function clientActionGroups(actions: ClientDashboardAction[], scope: ListScope, todayKey: string, leadActionId?: string) {
  const own = orderNeedsYou(actions.filter((action) => action.stage === "needs_client" && action.id !== leadActionId));
  const inEvent = scope === "event";
  const now = inEvent ? own : own.filter((action) => isClientActionNow(action, todayKey));
  return {
    own,
    now,
    later: inEvent ? [] : own.filter((action) => !isClientActionNow(action, todayKey)),
    withPmcm: actions.filter((action) => action.stage === "with_pmcm"),
    toReview: actions.filter((action) => action.stage === "to_review"),
    done: inEvent ? actions.filter((action) => action.stage === "done").sort((a, b) => (b.decidedAt ?? "").localeCompare(a.decidedAt ?? "")) : [],
    primaryId: inEvent ? now.find((action) => action.decision)?.id : undefined,
    hasLead: Boolean(leadActionId && actions.some((action) => action.id === leadActionId)),
  };
}

type ActionGroups = ReturnType<typeof clientActionGroups>;
type RowProps = { todayKey: string; onAction: OnAction; showEvent: boolean };

function NeedsYouSection({ groups, rows }: { groups: ActionGroups; rows: RowProps }) {
  const { own, now, later, primaryId, hasLead } = groups;
  return (
    <PrismSection id="client-actions" title={hasLead ? "Also needs you" : "Needs you"} count={own.length} headerOutside flush>
      <ul className="divide-y divide-border">
        {now.map((action) => <ActionRow key={action.id} action={action} {...rows} primary={action.id === primaryId} />)}
        {later.length ? (
          <PrismListCluster icon={Clock} title={`Later · ${later.length}`} meta={laterSummary(later)}>
            {later.map((action) => <ActionRow key={action.id} action={action} {...rows} primary={false} />)}
          </PrismListCluster>
        ) : null}
      </ul>
    </PrismSection>
  );
}

function CaughtUpSection({ restWithPmcm, emptyAction }: { restWithPmcm: boolean; emptyAction?: { label: string; href: string } }) {
  return (
    <PrismSection id="client-actions" title="Needs you" count={0} headerOutside>
      <PrismEmptyLine
        icon={CheckCircle2}
        action={emptyAction ? <Button asChild variant="outline" size="sm"><Link href={emptyAction.href}>{emptyAction.label}</Link></Button> : undefined}
      >
        <span className="font-semibold text-foreground">You&apos;re all caught up.</span>{" "}
        {restWithPmcm ? "The rest is with PMCM. We'll let you know when something is ready for you." : "PMCM will let you know when something is ready for you."}
      </PrismEmptyLine>
    </PrismSection>
  );
}

function RowsSection({ id, title, description, actions, rows }: { id: string; title: string; description?: string; actions: ClientDashboardAction[]; rows: RowProps }) {
  if (actions.length === 0) return null;
  return (
    <PrismSection id={id} title={title} count={actions.length} description={description} headerOutside flush>
      <RowList actions={actions} {...rows} />
    </PrismSection>
  );
}

function nothingOnHome(groups: ActionGroups) {
  return groups.own.length + groups.withPmcm.length + groups.toReview.length === 0 && !groups.hasLead;
}

export function ClientActionLists({
  actions,
  onAction,
  todayKey,
  scope,
  leadActionId,
  emptyAction,
}: {
  actions: ClientDashboardAction[];
  onAction: OnAction;
  todayKey: string;
  scope: ListScope;
  leadActionId?: string;
  emptyAction?: { label: string; href: string };
}) {
  const groups = clientActionGroups(actions, scope, todayKey, leadActionId);
  const rows: RowProps = { todayKey, onAction, showEvent: scope === "account" };
  const owesSomething = groups.now.length + groups.later.length > 0;

  if (scope === "account" && nothingOnHome(groups)) {
    return <EmptyState framed icon={CheckCircle2} title="You're all caught up" description="Nothing needs you right now. PMCM will let you know when something is ready for you." />;
  }

  return (
    <div className="space-y-6">
      {owesSomething ? <NeedsYouSection groups={groups} rows={rows} /> : null}
      {!owesSomething && scope === "event" ? <CaughtUpSection restWithPmcm={groups.withPmcm.length > 0} emptyAction={emptyAction} /> : null}
      <RowsSection id="client-actions-pmcm" title="Waiting on PMCM" description="You've done your part. PMCM has these now." actions={groups.withPmcm} rows={rows} />
      <RowsSection id="client-actions-updates" title="New to read" actions={groups.toReview} rows={rows} />
      <RowsSection id="client-actions-done" title="Recently decided" actions={groups.done} rows={{ ...rows, showEvent: false }} />
    </div>
  );
}

export function ClientNeedsYouPreview({ actions, onAction, todayKey, leadActionId, allHref, limit = 3 }: {
  actions: ClientDashboardAction[];
  onAction: OnAction;
  todayKey: string;
  leadActionId?: string;
  allHref: string;
  limit?: number;
}) {
  const rest = orderNeedsYou(actions.filter((action) => action.stage === "needs_client" && action.id !== leadActionId));
  if (rest.length === 0) return null;
  return (
    <PrismSection
      id="overview-needs-you"
      title={leadActionId ? "Also needs you" : "Needs you"}
      count={rest.length}
      headerOutside
      flush
      action={<Link href={allHref} className="text-sm font-medium text-primary hover:text-primary/80">{rest.length > limit ? `See all ${rest.length}` : "Open actions"}</Link>}
    >
      <RowList actions={rest.slice(0, limit)} todayKey={todayKey} onAction={onAction} showEvent={false} />
    </PrismSection>
  );
}
