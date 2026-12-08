"use client";

import type { PrismStoredSession, PrismEvent, PrismUser } from "@prism/types";
import { useAuditTrailViewModel } from "../view-models/use-audit-trail-view-model";
import { LoadingState } from "@prism/ui/components/loading-state";
import { AuditTrailOverview, SecurityAlertsPanel } from "./audit-trail-sections";

export function AuditTrailPanel({
  events: eventsProp,
  users: usersProp,
  session: sessionProp,
}: {
  events?: PrismEvent[];
  users?: PrismUser[];
  session?: PrismStoredSession;
} = {}) {
  const vm = useAuditTrailViewModel();
  const session = sessionProp ?? vm.session;
  const events = eventsProp ?? vm.events;
  const users = usersProp ?? vm.users;

  if (!session) {
    return <LoadingState label="Loading audit trail…" shape="table" columns={4} rows={6} className="p-6" />;
  }

  return (
    <div className="space-y-5">
      {vm.alerts.length ? <SecurityAlertsPanel alerts={vm.alerts} /> : null}
      <AuditTrailOverview vm={vm} events={events} users={users} />
    </div>
  );
}
