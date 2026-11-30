"use client";

import { formatPortalDateTime } from "@prism/ui/format-date";
import { useRoleBriefs } from "../view-models/use-role-briefs";
import { LoadingState } from "@prism/ui/components/loading-state";

/** New-CO2: the signed-in coordinator's own role brief for the event. */
/**
 * UAT 9.5: the coordinator's own Script section, beside Assignments, Run sheet and Issues. It is the script and cues
 * PMCM wrote for this coordinator's role, read large enough to follow on the day. Fees and other money never appear.
 */
export function CoordinatorScriptPage({ eventId, role }: { eventId: string; role?: string }) {
  const vm = useRoleBriefs(eventId);
  const brief = vm.briefs[0];
  if (vm.loading) return <LoadingState label="Loading your script…" />;
  if (vm.error) return <p role="alert" className="text-sm text-destructive">{vm.error}</p>;
  return (
    <section aria-label="Script" className="grid max-w-3xl gap-3 lg:max-w-none">
      <div className="px-1">
        <h2 className="text-base font-semibold text-foreground">Script and cues</h2>
        <p className="text-xs text-muted-foreground">{role ? `For your role: ${role}.` : "For your role."} PMCM updates it from the event's role briefs.</p>
      </div>
      {brief?.script ? (
        <div className="rounded-xl border border-border bg-card p-4 sm:p-6">
          <p className="whitespace-pre-wrap text-base leading-7 text-foreground">{brief.script}</p>
        </div>
      ) : (
        <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">PMCM has not shared a script for your role yet. Check the run sheet for the program flow.</p>
      )}
      {brief?.instructions ? (
        <div className="rounded-xl border border-border bg-card p-4">
          <h3 className="text-sm font-semibold text-foreground">Instructions</h3>
          <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">{brief.instructions}</p>
        </div>
      ) : null}
    </section>
  );
}

export function CoordinatorRoleBriefCard({ eventId }: { eventId: string }) {
  const vm = useRoleBriefs(eventId);
  const brief = vm.briefs[0];
  if (vm.loading) return <LoadingState label="Loading your role brief…" />;
  if (vm.error) return <p role="alert" className="text-sm text-destructive">{vm.error}</p>;
  if (!brief) return <p className="text-sm text-muted-foreground">PMCM has not shared a brief for your role yet.</p>;
  return (
    <div className="space-y-2 text-sm">
      <p className="font-semibold text-foreground">Call time: {brief.callTime ? <time dateTime={brief.callTime}>{formatPortalDateTime(brief.callTime)}</time> : "Not set"}</p>
      <p className="text-muted-foreground">Attire: {brief.attire || "Not set"}</p>
      {brief.instructions ? <p className="whitespace-pre-wrap leading-6 text-muted-foreground">{brief.instructions}</p> : null}
      {brief.script ? (
        <details className="rounded-md border border-border p-3">
          <summary className="cursor-pointer font-semibold text-foreground">Script and cues</summary>
          <p className="mt-2 whitespace-pre-wrap leading-6 text-muted-foreground">{brief.script}</p>
        </details>
      ) : null}
    </div>
  );
}
