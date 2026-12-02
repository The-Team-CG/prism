"use client";

import { CircleHelp, PencilLine, Scale } from "lucide-react";
import { BILLING_DISCREPANCY_SEVERITIES, BILLING_DISCREPANCY_SEVERITY_LABELS, type PrismBillingStatement, type PrismStatementMilestone } from "@prism/types";
import { Button } from "@prism/ui/components/button";
import { Field, FieldLabel } from "@prism/ui/components/field";
import { Input } from "@prism/ui/components/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@prism/ui/components/select";
import { StatusBadge } from "@prism/ui/components/status-badge";
import { Textarea } from "@prism/ui/components/textarea";
import { ChoiceCards, FormDialog } from "@prism/ui/overlay";
import { formatPeso } from "@prism/ui/payment-track";
import { PrismSection } from "@prism/ui/page-blocks";
import { useState } from "react";
import { formatDayLabel, formatLabel } from "../../shared/tab-ui";
import type { useClientBillingDisputeViewModel } from "../view-models/use-client-billing-dispute-view-model";

type DisputeForm = ReturnType<typeof useClientBillingDisputeViewModel>;

/** Radix selects cannot hold an empty value, so "no related payment" is this sentinel in the list. */
const WHOLE_STATEMENT = "whole-statement";

const SEVERITY_ICON = { typo_correction: PencilLine, amount_discrepancy: Scale } as const;

function DisputeFields({ billing, milestones, disputeForm }: { billing: PrismBillingStatement; milestones: PrismStatementMilestone[]; disputeForm: DisputeForm }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field>
        <FieldLabel htmlFor="client-dispute-milestone">Which payment</FieldLabel>
        <Select value={disputeForm.milestoneId || WHOLE_STATEMENT} onValueChange={(value) => disputeForm.setMilestoneId(value === WHOLE_STATEMENT ? "" : value)}>
          <SelectTrigger id="client-dispute-milestone" className="w-full min-w-0"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={WHOLE_STATEMENT}>Whole statement</SelectItem>
            {milestones.map((milestone) => <SelectItem key={milestone.id} value={milestone.id}>{milestone.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </Field>
      <Field>
        <FieldLabel htmlFor="client-dispute-amount">Amount you question (₱)</FieldLabel>
        <Input id="client-dispute-amount" type="number" min="1" max={billing.totalAmount} value={disputeForm.amount} onChange={(event) => disputeForm.setAmount(event.target.value)} />
      </Field>
      <Field className="sm:col-span-2">
        <FieldLabel>Kind of problem</FieldLabel>
        <ChoiceCards
          label="Kind of problem"
          columns={2}
          value={disputeForm.severity}
          onChange={disputeForm.setSeverity}
          options={BILLING_DISCREPANCY_SEVERITIES.map((severity) => ({ value: severity, label: BILLING_DISCREPANCY_SEVERITY_LABELS[severity], icon: SEVERITY_ICON[severity] }))}
        />
      </Field>
      <Field className="sm:col-span-2">
        <FieldLabel htmlFor="client-dispute-reason">What is wrong</FieldLabel>
        <Textarea id="client-dispute-reason" value={disputeForm.reason} onChange={(event) => disputeForm.setReason(event.target.value)} rows={3} maxLength={1000} />
      </Field>
    </div>
  );
}

/**
 * Charges the client questioned, which payment each is about and where it stands. The heading carries the way to
 * raise a new one, which opens a form; with nothing raised yet, the heading and its line are all there is.
 */
export function BillingDisputes({ billing, milestones, disputeForm }: { billing: PrismBillingStatement; milestones: PrismStatementMilestone[]; disputeForm: DisputeForm }) {
  const [open, setOpen] = useState(false);
  const label = new Map(milestones.map((milestone) => [milestone.id, milestone.label]));
  const raised = disputeForm.disputes;
  const canSubmit = Boolean(disputeForm.amount) && Number(disputeForm.amount) <= billing.totalAmount && Boolean(disputeForm.reason.trim());
  return (
    <PrismSection
      id="client-billing-disputes"
      title="Question a charge"
      count={raised.length || undefined}
      description="PMCM reviews it and holds that amount while they do."
      headerOutside
      bare={raised.length === 0}
      flush
      action={<Button variant="outline" size="sm" onClick={() => setOpen(true)}>Raise a question</Button>}
    >
      {raised.length > 0 ? (
        <ul className="divide-y divide-border">
          {raised.map((dispute) => (
            <li key={dispute.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-foreground">{formatPeso(dispute.amount)} questioned · {dispute.milestoneId ? label.get(dispute.milestoneId) ?? "A payment" : "Whole statement"}</span>
                <span className="block text-xs text-muted-foreground">{BILLING_DISCREPANCY_SEVERITY_LABELS[dispute.severity]} · raised {formatDayLabel(dispute.createdAt)}{dispute.resolvedAt ? ` · closed ${formatDayLabel(dispute.resolvedAt)}` : ""}</span>
              </span>
              <StatusBadge status={dispute.status} label={dispute.status === "open" ? "Under review" : formatLabel(dispute.status)} />
            </li>
          ))}
        </ul>
      ) : null}
      <FormDialog icon={CircleHelp} iconTone="warning"
        open={open}
        onOpenChange={setOpen}
        title="Question a charge"
        description="PMCM holds that amount while they check."
        submitLabel="Send to PMCM"
        success={{ title: "Sent to PMCM", description: "They hold that amount while they check, and reply here." }}
        busyLabel="Sending…"
        busy={disputeForm.submitting}
        canSubmit={canSubmit}
        error={disputeForm.error}
        dirty={Boolean(disputeForm.amount || disputeForm.reason.trim())}
        onSubmit={(event) => { event.preventDefault(); void disputeForm.submit().then((sent) => { if (sent) setOpen(false); }); }}
      >
        <DisputeFields billing={billing} milestones={milestones} disputeForm={disputeForm} />
      </FormDialog>
    </PrismSection>
  );
}
