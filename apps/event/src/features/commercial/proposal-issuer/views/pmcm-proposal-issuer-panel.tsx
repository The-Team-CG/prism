"use client";

import { canvaRepository } from "@/features/event-settings/canva/data/canva-repository";
import { OpenInCanvaButton } from "@/features/event-settings/canva/views/open-in-canva-button";
import { useState } from "react";
import { downloadProposalDeck } from "../model/proposal-deck";
import type { PrismPreviousCostEstimate } from "@prism/types";
import { Eye, MessageCircle, Plus, Trash2 } from "lucide-react";
import { FocusPage } from "@prism/ui/overlay";
import { ProposalDocument } from "@prism/ui/proposal-document";
import { Button } from "@prism/ui/components/button";
import { Input } from "@prism/ui/components/input";
import { ESTIMATE_CATEGORY_SUGGESTIONS, estimateLineTotal, formatPeso, parsePesoAmount } from "../model/proposal-issuer-rules";
import { useProposalIssuerViewModel } from "../view-models/use-proposal-issuer-view-model";
import { useProposalConversation } from "../view-models/use-proposal-conversation";

type ProposalIssuerVm = ReturnType<typeof useProposalIssuerViewModel>;

const fieldLabel = "grid gap-1.5 text-sm font-medium";

function PreviousEstimates({ estimates, onUse }: { estimates: PrismPreviousCostEstimate[]; onUse: (estimate: PrismPreviousCostEstimate) => void }) {
  if (estimates.length === 0) return null;
  return (
    <details className="mt-3 border-t border-border pt-3 text-sm">
      <summary className="cursor-pointer font-semibold">Previous estimates for this client ({estimates.length})</summary>
      <ul className="mt-2 space-y-2">
        {estimates.map((estimate) => (
          <li key={estimate.eventId} className="flex flex-wrap items-center justify-between gap-2">
            <span>{estimate.eventName} · {estimate.eventDate} · {formatPeso(estimate.totalAmount)} · {estimate.lines.length} lines</span>
            <Button type="button" variant="outline" size="sm" onClick={() => onUse(estimate)}>Use these lines</Button>
          </li>
        ))}
      </ul>
    </details>
  );
}

export function PmcmProposalIssuerPanel({ eventId }: { eventId: string }) {
  const vm = useProposalIssuerViewModel(eventId);
  const approved = vm.latest?.clientStatus === "approved";

  return (
    <section className="rounded-lg border border-border bg-card p-5">
      <h2 className="text-lg font-semibold">Commercial proposal</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Build the estimate and the wording, then issue a numbered version. The client sees category subtotals; item prices stay with PMCM.
      </p>

      <IssuedProposal proposal={vm.latest} />
      {vm.latest ? (
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <ProposalConversationButton eventId={eventId} />
          <button type="button" onClick={() => { const latest = vm.latest; if (latest) void downloadProposalDeck(latest); }} className="text-xs font-semibold text-primary">Download as PowerPoint</button>
          <OpenInCanvaButton label="Open in Canva" fill={() => canvaRepository.proposal(eventId)} />
        </div>
      ) : null}

      {vm.error ? <p role="alert" className="mt-3 text-sm text-destructive">{vm.error}</p> : null}
      {vm.notice ? <p role="status" className="mt-3 text-sm font-medium text-success">{vm.notice}</p> : null}

      {approved ? (
        <p className="mt-5 text-sm text-muted-foreground">
          The client approved version {vm.latest?.versionNumber}, so it can't be replaced. To change scope or price now, record a scope change in the change register.
        </p>
      ) : (
        // The estimate on the left and, on wide screens, what the client will read on the right, updating as PMCM types.
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <div className="@container min-w-0"><ProposalIssueForm vm={vm} /></div>
          <aside aria-label="What the client reads" className="sticky top-20 hidden max-h-[calc(100vh-6rem)] overflow-y-auto rounded-xl bg-muted/60 p-4 xl:mt-5 xl:block">
            <p className="mb-3 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground"><Eye aria-hidden className="size-3.5" />What the client reads · item prices hidden</p>
            <div className="rounded-lg bg-card p-5 shadow-sm"><ProposalDocument content={vm.preview} /></div>
          </aside>
        </div>
      )}
    </section>
  );
}

/** UAT 4.7: the client's questions about the proposal arrive in one conversation in Messages. */
function ProposalConversationButton({ eventId }: { eventId: string }) {
  const conversation = useProposalConversation(eventId);
  return (
    <>
      <Button type="button" variant="outline" size="sm" disabled={conversation.opening} onClick={() => void conversation.open()}>
        <MessageCircle className="size-4" /> {conversation.opening ? "Opening…" : "Message the client"}
      </Button>
      {conversation.error ? <p role="alert" className="text-xs text-destructive">{conversation.error}</p> : null}
    </>
  );
}

/** FR-62: up to two packages. A briefing with one fixed budget gets one, unless PMCM records why it offers two. */
function PackageOptions({ vm }: { vm: ProposalIssuerVm }) {
  return (
    <div className="space-y-2 border-t border-border pt-3 text-xs">
      <p className="font-semibold">Package options</p>
      {vm.optionB ? (
        <>
          <p>Option B is saved ({formatPeso(vm.optionB.total)}). The lines above are Option A. <button type="button" onClick={vm.clearOptionB} className="font-semibold text-primary">Remove Option B</button></p>
          <label className="block">Reason for two packages <span className="text-muted-foreground">(needed when the briefing names one fixed budget)</span>
            <input value={vm.packageOverrideReason} maxLength={500} onChange={(event) => vm.setPackageOverrideReason(event.target.value)} className="mt-1 block w-full rounded-md border border-border bg-input-background px-2 py-1.5 text-sm" />
          </label>
        </>
      ) : (
        <p className="text-muted-foreground">One package by default. For a budget range or an unconfirmed budget you can offer a second: <button type="button" disabled={vm.busy} onClick={() => void vm.saveAsOptionB()} className="font-semibold text-primary">Save these lines as Option B</button></p>
      )}
    </div>
  );
}

function ProposalIssueForm({ vm }: { vm: ProposalIssuerVm }) {
  // Issuing is permanent for the version and client-visible, so the form asks for a second confirmation first.
  const [confirming, setConfirming] = useState(false);
  const nextVersion = vm.latest ? vm.latest.versionNumber + 1 : 1;

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        setConfirming(true);
      }}
      className="mt-5 grid gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">{vm.latest ? `Version ${nextVersion}` : "Issue the first version"}</h3>
          {vm.startedFrom ? <p className="text-xs text-muted-foreground">Starts from version {vm.startedFrom}. Change what the client asked for, then issue.</p> : null}
        </div>
        <PreviewAsClient vm={vm} />
      </div>

      <BudgetField vm={vm} />

      <fieldset className="grid gap-2">
        <legend className="text-sm font-medium">Estimate lines</legend>
        <datalist id="proposal-estimate-categories">
          {ESTIMATE_CATEGORY_SUGGESTIONS.map((category) => <option key={category} value={category} />)}
        </datalist>
        {vm.lines.map((line, index) => (
          // One row when the form is wide; beside the client preview it wraps the figures under the category and description.
          <div key={line.key} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)] gap-2 border-b border-border pb-2 @3xl:grid-cols-[9rem_minmax(0,1fr)_5rem_8rem_7rem_2.25rem] @3xl:items-center @3xl:border-b-0 @3xl:pb-0">
            <Input required list="proposal-estimate-categories" aria-label={`Line ${index + 1} category`} placeholder="Category" value={line.category} onChange={(event) => vm.updateLine(line.key, { category: event.target.value })} />
            <Input required aria-label={`Line ${index + 1} description`} placeholder="Description" value={line.description} onChange={(event) => vm.updateLine(line.key, { description: event.target.value })} />
            <div className="col-span-2 grid grid-cols-[5rem_8rem_minmax(0,1fr)_2.25rem] items-center gap-2 @3xl:contents">
              <Input required type="number" inputMode="decimal" min={0.01} step="any" aria-label={`Line ${index + 1} quantity`} placeholder="Qty" value={line.quantity} onChange={(event) => vm.updateLine(line.key, { quantity: event.target.value })} />
              <Input required type="number" inputMode="numeric" min={0} step={1} aria-label={`Line ${index + 1} unit amount in PHP`} placeholder="Unit PHP" value={line.unitAmount} onChange={(event) => vm.updateLine(line.key, { unitAmount: event.target.value })} />
              <p className="text-right text-sm tabular-nums">{formatPeso(estimateLineTotal(line))}</p>
              <Button type="button" variant="ghost" size="icon" aria-label={`Remove line ${index + 1}`} disabled={vm.lines.length === 1} onClick={() => vm.removeLine(line.key)}>
                <Trash2 className="size-4" />
              </Button>
            </div>
          </div>
        ))}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button type="button" variant="outline" size="sm" onClick={vm.addLine}>
            <Plus className="size-4" /> Add line
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => void vm.addSelectedQuotes()}>Add selected supplier quotes</Button>
          <EstimateTotal vm={vm} />
        </div>
        <CategorySubtotals vm={vm} />
        <PreviousEstimates estimates={vm.previousEstimates} onUse={vm.applyPreviousEstimate} />
        <PackageOptions vm={vm} />
      </fieldset>

      <label className={fieldLabel}>
        Internal estimate notes <span className="font-normal text-muted-foreground">(PMCM only, optional)</span>
        <textarea rows={2} value={vm.notes} onChange={(event) => vm.setNotes(event.target.value)} className="rounded-md border border-border bg-input-background px-3 py-2 text-sm" />
      </label>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" size="sm" disabled={vm.drafting || vm.busy} onClick={() => void vm.draftWording()}>
          {vm.drafting ? "Drafting…" : "Draft wording with AI"}
        </Button>
        {vm.canUndoDraft ? (
          <Button type="button" variant="ghost" size="sm" disabled={vm.drafting || vm.busy} onClick={vm.undoDraft}>
            Undo AI draft
          </Button>
        ) : null}
        <p className="text-xs text-muted-foreground">
          Writes the title and summary from the estimate above. Undo restores what you had typed. The client&apos;s identity is not shared.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <label className={`${fieldLabel} md:col-span-2`}>
          Proposal title
          <Input required value={vm.title} onChange={(event) => vm.setTitle(event.target.value)} placeholder="e.g. Venue and catering package" />
        </label>
        <label className={`${fieldLabel} md:col-span-2`}>
          What the client sees <span className="font-normal text-muted-foreground">(optional)</span>
          <textarea rows={8} value={vm.summary} onChange={(event) => vm.setSummary(event.target.value)} className="rounded-md border border-border bg-input-background px-3 py-2 text-sm" />
        </label>
        {vm.latest ? (
          <label className={`${fieldLabel} md:col-span-2`}>
            What changed since version {vm.latest.versionNumber} <span className="font-normal text-muted-foreground">(optional)</span>
            <Input value={vm.revisionNote} onChange={(event) => vm.setRevisionNote(event.target.value)} />
          </label>
        ) : null}
      </div>

      {confirming ? (
        <IssueConfirmation
          nextVersion={nextVersion}
          total={vm.total}
          busy={vm.busy}
          onConfirm={() => {
            setConfirming(false);
            void vm.issue();
          }}
          onCancel={() => setConfirming(false)}
        />
      ) : (
        <div>
          <Button type="submit" disabled={vm.busy}>Issue to client</Button>
        </div>
      )}
    </form>
  );
}

/** UAT 4.7: what each category adds up to, as the client will see it. */
function CategorySubtotals({ vm }: { vm: ProposalIssuerVm }) {
  if (vm.categorySubtotals.length < 2) return null;
  return (
    <ul aria-label="Subtotals by category" className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
      {vm.categorySubtotals.map((category) => (
        <li key={category.category}><span className="text-muted-foreground">{category.category}</span> <span className="font-semibold tabular-nums">{formatPeso(category.subtotal)}</span></li>
      ))}
    </ul>
  );
}

/** Shows the draft exactly as the client will read it once issued. */
function PreviewAsClient({ vm }: { vm: ProposalIssuerVm }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {/* Wide screens show the preview beside the form; narrower ones open it full screen. */}
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)} className="xl:hidden"><Eye className="size-4" /> Preview as client</Button>
      <FocusPage icon={Eye} open={open} onClose={() => setOpen(false)} title="Preview as client" context="What the client reads once you issue it; item prices stay hidden">
        <ProposalDocument content={vm.preview} />
      </FocusPage>
    </>
  );
}

function BudgetField({ vm }: { vm: ProposalIssuerVm }) {
  const budget = parsePesoAmount(vm.budgetAmount);
  return (
    <div className="grid max-w-xs gap-1.5">
      <label className={fieldLabel}>
        Client budget (PHP)
        <Input required inputMode="numeric" value={vm.budgetAmount} onChange={(event) => vm.setBudgetAmount(event.target.value)} placeholder="e.g. 500,000" />
      </label>
      <p className="text-xs text-muted-foreground">{Number.isFinite(budget) && budget > 0 ? `Budget ${formatPeso(budget)}` : "Enter the budget in pesos."}</p>
    </div>
  );
}

function EstimateTotal({ vm }: { vm: ProposalIssuerVm }) {
  const budget = parsePesoAmount(vm.budgetAmount);
  const overBudget = Number.isFinite(budget) && budget > 0 && vm.total > budget;
  return (
    <p className="text-sm">
      Total <span className="font-semibold tabular-nums">{formatPeso(vm.total)}</span>
      {overBudget ? <span className="ml-2 font-medium text-attention">{formatPeso(vm.total - budget)} over budget</span> : null}
    </p>
  );
}

function IssueConfirmation({
  nextVersion,
  total,
  busy,
  onConfirm,
  onCancel,
}: {
  nextVersion: number;
  total: number;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div role="region" aria-label="Confirm issue" className="border-t border-border pt-4 text-sm">
      <p className="font-semibold">Issue version {nextVersion} to the client?</p>
      <p className="mt-1 text-muted-foreground">
        The client will see the whole proposal, with a total of {formatPeso(total)}. Check it with Preview as client first. An issued version can't be edited; a correction is a new version.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" disabled={busy} onClick={onConfirm}>
          {busy ? "Issuing…" : "Confirm and issue"}
        </Button>
        <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>
          Keep editing
        </Button>
      </div>
    </div>
  );
}

function IssuedProposal({ proposal }: { proposal: ReturnType<typeof useProposalIssuerViewModel>["latest"] }) {
  return <>
      {proposal ? (
        <article className="mt-4 border-y border-border py-3">
          <p className="text-xs font-semibold text-muted-foreground">
            Issued · version {proposal.versionNumber} · client {proposal.clientStatus.replaceAll("_", " ")}
          </p>
          <h3 className="mt-1 font-semibold">{proposal.title}</h3>
          {proposal.summary ? <p className="mt-1 whitespace-pre-wrap text-sm">{proposal.summary}</p> : null}
          <p className="mt-2 text-sm font-semibold tabular-nums">{formatPeso(proposal.totalAmount)}</p>
        </article>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">No proposal has been issued for this event yet.</p>
      )}

  </>;
}
