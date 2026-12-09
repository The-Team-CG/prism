"use client";

import { Button } from "@prism/ui/components/button";
import { LoadingState } from "@prism/ui/components/loading-state";
import { DatePicker } from "@prism/ui/components/date-picker";
import { impactHeadline } from "../model/impact-rules";
import { useDateImpactViewModel } from "../view-models/use-date-impact-view-model";
import { ApprovedSection, PaymentsSection, PlanSection, SuppliersSection } from "./impact-sections";
import { InlineError } from "@prism/ui/components/error-state";
import { RequirementMark } from "@prism/ui/components/field";

export function DateImpactPanel({ eventId }: { eventId: string }) {
  const vm = useDateImpactViewModel(eventId);
  const { impact } = vm;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1.5 text-sm font-semibold text-foreground">
          <span>New date to check<RequirementMark requirement="optional" /></span>
          <span className="font-normal"><DatePicker value={vm.draftDate} onValueChange={vm.setDraftDate} aria-label="New date to check" className="h-10 w-56" /></span>
        </label>
        <Button variant="outline" className="rounded-lg font-semibold" onClick={vm.check}>{vm.draftDate ? "Check this date" : "Review the current date"}</Button>
        {vm.checkedDate ? <Button variant="ghost" onClick={vm.reset}>Clear</Button> : null}
      </div>
      <p className="text-xs text-muted-foreground">
        Pick a date being considered to see what it would touch before recording it. Leave it empty after a date change was recorded
        to see what still follows the old date.
      </p>
      <InlineError message={vm.loadError} />
      <InlineError message={vm.error} />
      {impact ? (
        <div className="space-y-4">
          <p className="text-sm font-semibold text-foreground">{impactHeadline(impact)}</p>
          <PlanSection impact={impact} vm={vm} />
          <SuppliersSection impact={impact} />
          <PaymentsSection impact={impact} />
          <ApprovedSection impact={impact} />
        </div>
      ) : vm.loadError ? null : <LoadingState label="Working out what the new date affects…" shape="detail" rows={3} />}
    </div>
  );
}
