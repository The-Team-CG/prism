"use client";

import { Button } from "@prism/ui/components/button";
import { useEndOfDayRecapViewModel } from "../view-models/use-end-of-day-recap-view-model";

/** UAT 7.5: the daily recap email PMCM admins receive, and a way to get today's so far. A plain section of the settings panel. */
export function EndOfDayRecapPanel() {
  const vm = useEndOfDayRecapViewModel();
  return (
    <section aria-labelledby="end-of-day-recap-heading" className="space-y-3">
      <div className="space-y-1">
        <h3 id="end-of-day-recap-heading" className="text-base font-semibold text-foreground">End-of-day recap</h3>
        <p className="text-sm text-muted-foreground">Every day at 6:00 PM, PMCM admins get one email that recaps the day&apos;s activity across all events.</p>
      </div>
      <Button type="button" variant="outline" size="sm" disabled={vm.sending} onClick={() => void vm.sendNow()}>
        {vm.sending ? "Sending…" : "Email me today's recap now"}
      </Button>
      {vm.outcome ? <p role="status" className="text-sm text-muted-foreground">{vm.outcome}</p> : null}
      {vm.error ? <p role="alert" className="text-sm text-destructive">{vm.error}</p> : null}
    </section>
  );
}
