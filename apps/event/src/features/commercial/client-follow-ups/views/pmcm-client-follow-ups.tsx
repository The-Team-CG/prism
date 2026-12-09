"use client";

import type { ClientMessageTrigger } from "@prism/types";
import { Button } from "@prism/ui/components/button";
import { useClientFollowUps } from "../view-models/use-client-follow-ups";
import { InlineError } from "@prism/ui/components/error-state";
import { RequirementMark } from "@prism/ui/components/field";

const TITLES: Record<ClientMessageTrigger, string> = {
  proposal_unanswered: "Proposal waiting for the client",
  addendum_unsigned: "Addendum waiting for the client's signature",
  balance_due: "Balance payment due soon",
  floorplan_pending: "Floor plan waiting for approval",
};
const FIELD = "mt-1 block w-full rounded-md border border-border bg-background px-3 py-2 text-sm";

export function PmcmClientFollowUps({ eventId }: { eventId: string }) {
  const vm = useClientFollowUps(eventId);
  return (
    <section className="rounded-lg border border-border bg-card p-5" aria-labelledby="client-follow-ups-heading">
      <h2 id="client-follow-ups-heading" className="text-lg font-semibold">Client follow-ups</h2>
      <p className="mt-1 text-sm text-muted-foreground">Suggested when a proposal or addendum waits 3 days, a balance is due within 48 hours, or a floor plan waits 2 days for approval.</p>
      <InlineError message={vm.error} className="mt-3" />
      {vm.triggers.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">No follow-ups are due for this event.</p> : null}
      <ul className="mt-4 space-y-4">
        {vm.triggers.map((item) => {
          const draft = vm.drafts[item.trigger];
          const busy = vm.busy === item.trigger;
          return (
            <li key={item.trigger} className="border-t border-border pt-4">
              <p className="font-semibold">{TITLES[item.trigger]}</p>
              <p className="text-sm text-muted-foreground">{item.detail}</p>
              {draft ? (
                <form className="mt-3 grid gap-2" onSubmit={(event) => { event.preventDefault(); void vm.send(item.trigger); }}>
                  <label className="text-sm"><span>Subject<RequirementMark requirement="required" /></span><input value={draft.subject} maxLength={150} onChange={(event) => vm.edit(item.trigger, { subject: event.target.value })} className={FIELD} /></label>
                  <label className="text-sm"><span>Message<RequirementMark requirement="required" /></span><textarea rows={5} maxLength={2000} value={draft.body} onChange={(event) => vm.edit(item.trigger, { body: event.target.value })} className={FIELD} /></label>
                  <div><Button type="submit" disabled={busy || !draft.subject.trim() || !draft.body.trim()}>{busy ? "Sending…" : "Send to client"}</Button></div>
                </form>
              ) : (
                <Button type="button" variant="outline" className="mt-3" disabled={busy} onClick={() => void vm.draft(item.trigger)}>{busy ? "Drafting…" : "Draft with AI"}</Button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
