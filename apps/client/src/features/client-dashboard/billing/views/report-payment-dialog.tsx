"use client";

import { Landmark, ReceiptText, Smartphone, Wallet } from "lucide-react";

import { PAYMENT_RECEIPT_EVIDENCE_ACCEPT, PAYMENT_RECEIPT_EVIDENCE_HINT, PAYMENT_RECEIPT_METHODS, type PrismStatementMilestone } from "@prism/types";
import { DatePicker } from "@prism/ui/components/date-picker";
import { Field, FieldLabel } from "@prism/ui/components/field";
import { Input } from "@prism/ui/components/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@prism/ui/components/select";
import { Textarea } from "@prism/ui/components/textarea";
import { AmountHero, ChoiceCards, FileDrop, FormDialog } from "@prism/ui/overlay";
import { formatPeso } from "@prism/ui/payment-track";
import { owedNow } from "../model/client-money-rules";
import type { ReportPaymentViewModel } from "../view-models/use-report-payment-view-model";

/** Radix selects cannot hold an empty value, so "not sure which payment" is this sentinel. */
const ANY_PAYMENT = "any-payment";

const METHOD_ICON = { "Bank Transfer": Landmark, GCash: Smartphone, Cheque: ReceiptText } as const;

/** "I've paid": the client tells PMCM about a transfer, with proof, so PMCM can check it and apply it. */
export function ReportPaymentDialog({ vm, milestones }: { vm: ReportPaymentViewModel; milestones: PrismStatementMilestone[] }) {
  const open = milestones.filter((milestone) => owedNow(milestone) > 0);
  const { draft, update } = vm;
  const chosen = open.find((milestone) => milestone.id === draft.milestoneId);
  const owed = chosen ? owedNow(chosen) : open.reduce((sum, milestone) => sum + owedNow(milestone), 0);
  return (
    <FormDialog
      open={vm.open}
      onOpenChange={vm.setOpen}
      icon={Wallet}
      iconTone="success"
      title="Tell PMCM you paid"
      description="PMCM checks it against their statement, then applies it."
      hero={<AmountHero amount={formatPeso(owed)} label={chosen ? `${chosen.label} left` : "left to pay"} />}
      submitLabel="Send to PMCM"
      busyLabel="Sending…"
      busy={vm.submitting}
      error={vm.error}
      dirty={Boolean(draft.amount || draft.referenceNumber || draft.proof || draft.note)}
      success={{ title: "Sent to PMCM", description: "It shows as being checked until PMCM applies it." }}
      nativeValidation
      onSubmit={(event) => {
        event.preventDefault();
        void vm.submit();
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field className="sm:col-span-2">
          <FieldLabel htmlFor="report-payment-for">Payment</FieldLabel>
          <Select value={draft.milestoneId || ANY_PAYMENT} onValueChange={(value) => update("milestoneId", value === ANY_PAYMENT ? "" : value)}>
            <SelectTrigger id="report-payment-for" className="w-full min-w-0"><SelectValue /></SelectTrigger>
            <SelectContent>
              {open.map((milestone) => <SelectItem key={milestone.id} value={milestone.id}>{milestone.label} · {formatPeso(owedNow(milestone))} left</SelectItem>)}
              <SelectItem value={ANY_PAYMENT}>Not sure, let PMCM decide</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <Field>
          <FieldLabel htmlFor="report-payment-amount">Amount sent (₱)</FieldLabel>
          <Input id="report-payment-amount" inputMode="numeric" value={draft.amount} onChange={(event) => update("amount", event.target.value)} required />
        </Field>
        <Field>
          <FieldLabel htmlFor="report-payment-date">Date sent</FieldLabel>
          <DatePicker id="report-payment-date" aria-label="Date sent" value={draft.paidDate} onValueChange={(value) => update("paidDate", value)} />
        </Field>
        <Field className="sm:col-span-2">
          <FieldLabel>Paid by</FieldLabel>
          <ChoiceCards
            label="Paid by"
            value={draft.method}
            onChange={(value) => update("method", value)}
            options={PAYMENT_RECEIPT_METHODS.map((method) => ({ value: method, label: method === "Bank Transfer" ? "Bank transfer" : method, icon: METHOD_ICON[method] }))}
          />
        </Field>
        <Field className="sm:col-span-2">
          <FieldLabel htmlFor="report-payment-reference">Reference number</FieldLabel>
          <Input id="report-payment-reference" value={draft.referenceNumber} onChange={(event) => update("referenceNumber", event.target.value)} required />
        </Field>
        <div className="sm:col-span-2">
          <FileDrop id="report-payment-proof" label="Proof of payment" accept={PAYMENT_RECEIPT_EVIDENCE_ACCEPT} file={draft.proof} onFile={(file) => update("proof", file)} hint={PAYMENT_RECEIPT_EVIDENCE_HINT} required />
        </div>
        <Field className="sm:col-span-2">
          <FieldLabel htmlFor="report-payment-note">Note for PMCM (optional)</FieldLabel>
          <Textarea id="report-payment-note" rows={2} maxLength={500} value={draft.note} onChange={(event) => update("note", event.target.value)} />
        </Field>
      </div>
    </FormDialog>
  );
}
