"use client";

import { useState } from "react";
import type { PrismAdditionalBilling, PrismBillingStatement, PrismPostEventAddendum, PrismUrgentIssue } from "@prism/types";
import { Button } from "@prism/ui/components/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@prism/ui/components/select";
import { ConformeDocument } from "@prism/ui/conforme-document";
import { money } from "@/features/pmcm-kit";
import { SignAndSendDialog } from "@/features/conforme/approval/views/sign-and-send-dialog";
import { chargeStatusLabel, postEventAddendumStatusLabel } from "../model/billing-adjustment-rules";
import type { useBillingAdjustmentsPanel } from "../view-models/use-billing-adjustments-panel";

type Vm = ReturnType<typeof useBillingAdjustmentsPanel>;
const NO_ISSUE = "__none__";
const fieldClass = "mt-1 block w-full rounded-md border border-border bg-white px-3 py-2 text-sm";

/**
 * UAT CON-4: extra charges and waivers after the event. PMCM records them, then signs and sends them together as a
 * post-event addendum; the client's signature bills the charges on a supplementary statement.
 */
export function PostEventChargesSection({ vm, urgentIssues, statements }: { vm: Vm; urgentIssues: PrismUrgentIssue[]; statements: PrismBillingStatement[] }) {
  const [adding, setAdding] = useState(false);
  const [sending, setSending] = useState(false);
  const issueTitle = (id: string | null) => urgentIssues.find((issue) => issue.id === id)?.title ?? null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-foreground">After the event</h2>
          <p className="text-xs text-muted-foreground">Extra charges and waivers go to the client together on a post-event addendum. Once they sign it, the statement is issued and sent to them.</p>
        </div>
        <div className="flex gap-2">
          <Button type="button" size="sm" variant="outline" aria-expanded={adding} onClick={() => setAdding((open) => !open)}>
            {adding ? "Close form" : "Add a charge"}
          </Button>
          {vm.openCharges.length ? (
            <Button type="button" size="sm" disabled={vm.busy} onClick={() => setSending(true)}>
              Sign and send addendum ({vm.openCharges.length})
            </Button>
          ) : null}
        </div>
      </div>

      {adding ? <AddChargeForm vm={vm} urgentIssues={urgentIssues} onDone={() => setAdding(false)} /> : null}
      {vm.additionalBillings.length && !vm.openCharges.length ? <p className="text-xs text-muted-foreground">Nothing waiting to go on an addendum.</p> : null}

      {vm.additionalBillings.length === 0 ? <p className="text-xs text-muted-foreground">No charges or waivers after the event.</p> : (
        <ul className="divide-y divide-border border-y border-border">
          {vm.additionalBillings.map((charge) => <ChargeRow key={charge.id} charge={charge} vm={vm} issueTitle={issueTitle(charge.urgentIssueId)} addenda={vm.postEventAddenda} />)}
        </ul>
      )}

      {vm.postEventAddenda.length ? (
        <div className="space-y-2">
          <h4 className="text-xs font-semibold text-foreground">Post-event addenda</h4>
          <ul className="divide-y divide-border border-y border-border">
            {vm.postEventAddenda.map((addendum) => <AddendumRow key={addendum.id} addendum={addendum} statements={statements} pdfUrl={vm.postEventAddendumPdfUrl(addendum.id)} />)}
          </ul>
        </div>
      ) : null}

      {sending ? (
        <SignAndSendDialog
          title="Sign and send the post-event addendum"
          description={`${vm.openCharges.length} open ${vm.openCharges.length === 1 ? "item goes" : "items go"} on it. A version still waiting for the client is replaced.`}
          busy={vm.busy}
          onSend={(approver) => vm.sendPostEventAddendum(approver)}
          onClose={() => setSending(false)}
        >
          <ul className="divide-y divide-border border-y border-border text-sm">
            {vm.openCharges.map((charge) => (
              <li key={charge.id} className="flex justify-between gap-3 py-2">
                <span>{charge.description}</span>
                <span className={charge.status === "waived" ? "text-muted-foreground line-through" : "tabular-nums"}>{money.format(charge.amount)}</span>
              </li>
            ))}
          </ul>
        </SignAndSendDialog>
      ) : null}
    </div>
  );
}

function ChargeRow({ charge, vm, issueTitle, addenda }: { charge: PrismAdditionalBilling; vm: Vm; issueTitle: string | null; addenda: PrismPostEventAddendum[] }) {
  const canWaive = charge.status === "pending" && !charge.addendumId;
  return (
    <li className="space-y-2 py-3 text-sm">
      <div className="flex flex-wrap justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold text-foreground">{charge.description}</p>
          <p className="text-xs text-muted-foreground">
            {chargeStatusLabel(charge, addenda)}{issueTitle ? ` · from issue: ${issueTitle}` : ""}{charge.waiverReason ? ` · ${charge.waiverReason}` : ""}
          </p>
        </div>
        <span className={charge.status === "waived" ? "text-muted-foreground line-through" : "tabular-nums text-foreground"}>{money.format(charge.amount)}</span>
      </div>
      {canWaive ? (
        <div className="flex gap-2">
          <input
            className="block w-full rounded-md border border-border bg-white px-3 py-1.5 text-sm"
            aria-label={`Waiver reason for ${charge.description}`}
            placeholder="Waiver reason"
            value={vm.waiverReasons[charge.id] ?? ""}
            onChange={(event) => vm.setWaiverReasons({ ...vm.waiverReasons, [charge.id]: event.target.value })}
          />
          <Button size="sm" type="button" variant="outline" disabled={vm.busy || !(vm.waiverReasons[charge.id] ?? "").trim()} onClick={() => void vm.waiveAdditionalBilling(charge.id)}>Waive</Button>
        </div>
      ) : null}
    </li>
  );
}

function AddendumRow({ addendum, statements, pdfUrl }: { addendum: PrismPostEventAddendum; statements: PrismBillingStatement[]; pdfUrl: string }) {
  const { document } = addendum;
  return (
    <li className="py-3 text-sm">
      <div className="flex flex-wrap justify-between gap-3">
        <div>
          <p className="font-semibold text-foreground">{document.number}</p>
          <p className="text-xs text-muted-foreground">{postEventAddendumStatusLabel(addendum, statements)}</p>
        </div>
        <div className="text-right">
          <span className="tabular-nums text-foreground">{money.format(document.total)}</span>
          {document.vatAmount > 0 ? <p className="text-xs tabular-nums text-muted-foreground">{money.format(document.subtotal)} + {Math.round(document.vatRate * 100)}% VAT {money.format(document.vatAmount)}</p> : null}
        </div>
      </div>
      <details className="mt-2">
        <summary className="cursor-pointer text-xs font-semibold text-primary">View the addendum</summary>
        <a href={pdfUrl} className="mt-2 inline-block text-xs font-semibold text-primary hover:underline">Download PDF</a>
        <ConformeDocument
          className="mt-3"
          document={addendum.document}
          approver={addendum.signatures.find((signature) => signature.actorRole === "pmcm")}
          client={addendum.signatures.find((signature) => signature.actorRole === "client")}
        />
      </details>
    </li>
  );
}

function AddChargeForm({ vm, urgentIssues, onDone }: { vm: Vm; urgentIssues: PrismUrgentIssue[]; onDone: () => void }) {
  return (
    <form
      className="grid gap-3 border-t border-border pt-3 sm:grid-cols-2"
      onSubmit={(event) => { event.preventDefault(); void vm.submitAdditionalBilling().then((saved) => { if (saved) onDone(); }); }}
    >
      <label className="block text-xs font-semibold sm:col-span-2">What the charge is for
        <input className={fieldClass} value={vm.additionalDraft.description} onChange={(event) => vm.setAdditionalDraft({ ...vm.additionalDraft, description: event.target.value })} placeholder="Extra hour of lights and sound" />
      </label>
      <label className="block text-xs font-semibold">Amount (PHP, before VAT)
        <input className={fieldClass} inputMode="numeric" value={vm.additionalDraft.amount} onChange={(event) => vm.setAdditionalDraft({ ...vm.additionalDraft, amount: event.target.value })} />
      </label>
      <div className="block text-xs font-semibold">
        <span>Urgent issue behind it (optional)</span>
        <Select value={vm.additionalDraft.urgentIssueId || NO_ISSUE} onValueChange={(next) => vm.setAdditionalDraft({ ...vm.additionalDraft, urgentIssueId: next === NO_ISSUE ? "" : next })}>
          <SelectTrigger aria-label="Urgent issue behind it" className="mt-1 h-9 w-full text-sm"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={NO_ISSUE}>None</SelectItem>
            {urgentIssues.map((issue) => <SelectItem key={issue.id} value={issue.id}>{issue.title}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="sm:col-span-2">
        <Button size="sm" type="submit" disabled={vm.busy || !vm.additionalDraft.description.trim() || !vm.additionalDraft.amount.trim()}>Add charge</Button>
      </div>
    </form>
  );
}
