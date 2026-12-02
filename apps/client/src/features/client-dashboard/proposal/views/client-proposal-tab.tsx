"use client";

import { formatPortalDate } from "@prism/ui/format-date";
import { CircleCheck, MessageCircle, MessageSquare, Printer, ThumbsUp } from "lucide-react";
import type { PrismIssuedProposalSummary } from "@prism/types";
import { Button } from "@prism/ui/components/button";
import { Checkbox } from "@prism/ui/components/checkbox";
import { ConfirmDialog, FormDialog } from "@prism/ui/overlay";
import { Label } from "@prism/ui/components/label";
import { StatusBadge } from "@prism/ui/components/status-badge";
import { Textarea } from "@prism/ui/components/textarea";
import { ProposalDocument, printProposal } from "@prism/ui/proposal-document";
import type { DetailTab } from "../../workspace/shared";
import { cn } from "@/app/components/ui/utils";
import { CLIENT_PROPOSAL_REVISION_CAP, PROPOSAL_REVISION_AREA_OPTIONS, proposalClientStatus, proposalOptionHighlights } from "../model/proposal-review-rules";
import { useClientProposalTabViewModel, type ClientProposalTabViewModel } from "../view-models/use-client-proposal-tab-view-model";
import { useProposalConversation } from "../view-models/use-proposal-conversation";
import { ProposalReviewItems } from "./proposal-review-items";
import { ClientVenueScouting } from "./client-venue-scouting";
import { ClientPresentationMeeting } from "./client-presentation-meeting";

const peso = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 0 });

function proposalBadge(status: string, packageReady: boolean) {
  if (status === "approved") return { status: "approved", label: "Approved" };
  if (status === "revision_requested") return { status: "pending", label: "Changes requested" };
  if (!packageReady) return { status: "pending", label: "In preparation" };
  return { status: "ready", label: "Ready to review" };
}

const changeRequestsLeft = (count: number) => (count === 1 ? "1 change request left" : `${count} change requests left`);

type ProposalEvent = NonNullable<ClientProposalTabViewModel["selectedEvent"]>;

/** Option A and B as cards to pick from, each with its total and what sets it apart. */
function OptionCards({ vm, proposal }: { vm: ClientProposalTabViewModel; proposal: PrismIssuedProposalSummary }) {
  const highlights = proposalOptionHighlights(proposal.packages);
  return (
    <div role="radiogroup" aria-label="Package" className="grid grid-cols-[minmax(0,1fr)] gap-2">
      {proposal.packages.slice(0, 2).map((pkg, index) => {
        const value = index === 0 ? "A" as const : "B" as const;
        const selected = vm.option === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => vm.setOption(value)}
            className={cn(
              "grid gap-0.5 rounded-xl border px-4 py-3 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              selected ? "border-primary bg-primary-soft shadow-[inset_0_0_0_1px_var(--primary)]" : "border-border bg-card hover:bg-muted/50",
            )}
          >
            <span className="flex items-center justify-between text-sm font-semibold text-foreground">Option {value}{selected ? <CircleCheck aria-hidden className="size-4 text-primary" /> : null}</span>
            <span className="font-heading text-xl font-bold tabular-nums text-foreground">{peso.format(pkg.total)}</span>
            {highlights[index] ? <span className="line-clamp-2 text-xs text-muted-foreground">{highlights[index]}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

/** The client's answer, beside the proposal: pick a package, approve it or ask for changes. */
function DecisionButtons({ vm, proposal }: { vm: ClientProposalTabViewModel; proposal: PrismIssuedProposalSummary }) {
  const approveLabel = vm.hasOptions ? (vm.option ? `Approve Option ${vm.option}` : "Pick an option to approve") : "Approve proposal";
  return (
    <div className="grid gap-2">
      {vm.hasOptions ? <OptionCards vm={vm} proposal={proposal} /> : null}
      <Button type="button" className="mt-1 h-11" disabled={!vm.canApprove || !vm.canConfirmApproval || vm.reviewing} onClick={() => vm.setDialog("approve")}>
        <ThumbsUp className="size-4" /> {approveLabel}
      </Button>
      <Button type="button" variant="outline" disabled={!vm.canRequestRevision || vm.reviewing} onClick={() => vm.setDialog("revise")}>
        Ask for changes
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        {vm.canRequestRevision
          ? `${changeRequestsLeft(vm.remainingRevisions)} · approving leads to the conforme`
          : `You've used all ${CLIENT_PROPOSAL_REVISION_CAP} change requests. Approve this version or message PMCM.`}
      </p>
    </div>
  );
}

/** Questions go to PMCM in Messages; asking never approves or uses a change request. */
function AskPmcm({ eventId }: { eventId: string }) {
  const conversation = useProposalConversation(eventId);
  return (
    <div className="flex items-center gap-3 border-t border-border pt-4">
      <p className="min-w-0 flex-1 text-xs text-muted-foreground">Questions? Asking doesn&apos;t approve it or use a change request.</p>
      <Button type="button" size="sm" variant="outline" disabled={conversation.opening} onClick={() => void conversation.open()}>
        <MessageCircle className="size-4" /> {conversation.opening ? "Opening…" : "Ask PMCM"}
      </Button>
      {conversation.error ? <p role="alert" className="text-xs text-destructive">{conversation.error}</p> : null}
    </div>
  );
}

/**
 * Beside the proposal on wide screens and after it on phones: the decision when it is the reader's turn, otherwise
 * where the proposal stands, then questions and the venue and styling options to review.
 */
function DecisionPanel({ vm, event, proposal, onOpenBriefing }: { vm: ClientProposalTabViewModel; event: ProposalEvent; proposal: PrismIssuedProposalSummary; onOpenBriefing: () => void }) {
  const status = proposalClientStatus(event);
  const deciding = vm.packageReady && vm.isDecider && status === "pending";
  return (
    <aside id="proposal-decision" aria-labelledby="proposal-decision-heading" className="grid grid-cols-[minmax(0,1fr)] content-start gap-4 rounded-2xl border border-border bg-card p-5 @4xl:sticky @4xl:top-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 id="proposal-decision-heading" className="text-lg font-semibold text-foreground">{deciding ? "Your decision" : "Where it stands"}</h2>
        {deciding ? null : <StatusBadge {...proposalBadge(status, vm.packageReady)} />}
      </div>
      {deciding ? <DecisionButtons vm={vm} proposal={proposal} /> : <ProposalStatusBody vm={vm} event={event} status={status} onOpenBriefing={onOpenBriefing} />}
      <AskPmcm eventId={event.id} />
      <ProposalReviewItems eventId={event.id} />
    </aside>
  );
}

/** While PMCM prepares the package: the briefing it is waiting on, or a promise to say when it is ready. */
function PreparingBody({ needsBriefing, onOpenBriefing }: { needsBriefing: boolean; onOpenBriefing: () => void }) {
  if (!needsBriefing) return <p className="text-sm text-muted-foreground">We&apos;ll let you know as soon as it&apos;s ready to review.</p>;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <p className="min-w-0 flex-1 basis-64 text-sm text-muted-foreground">PMCM prices your package from the event briefing. Finish it so they can prepare your proposal.</p>
      <Button type="button" onClick={onOpenBriefing}>Complete briefing</Button>
    </div>
  );
}

/** The sentence under the heading, for where the proposal stands and whose turn it is. */
function ProposalStatusBody({ vm, event, status, onOpenBriefing }: {
  vm: ClientProposalTabViewModel;
  event: ProposalEvent;
  status: ReturnType<typeof proposalClientStatus>;
  onOpenBriefing: () => void;
}) {
  if (status === "approved") {
    const when = event.proposalReviewedAt ? ` on ${formatPortalDate(event.proposalReviewedAt)}` : "";
    return <p className="text-sm text-muted-foreground">Approved by {event.clientName}{when}. PMCM is planning your event with this version. Later changes go through a change request.</p>;
  }
  if (status === "revision_requested") {
    return <p className="text-sm text-muted-foreground">PMCM will send a new version for you to review. {changeRequestsLeft(vm.remainingRevisions)} after that.</p>;
  }
  if (!vm.packageReady) return <PreparingBody needsBriefing={vm.needsBriefing} onOpenBriefing={onOpenBriefing} />;
  if (!vm.isDecider) {
    return (
      <p className="text-sm text-muted-foreground">
        {vm.decider?.name ?? "The primary contact"} is the primary contact on this event and decides on the proposal. You can read it and ask PMCM about it below.
      </p>
    );
  }
  return <p className="text-sm text-muted-foreground">Read it, then approve it or ask for changes.</p>;
}

/** One sentence on where the proposal stands and, when it is the reader's turn, the two ways to answer. */
function ProposalStatusHero({ vm, onOpenBriefing }: { vm: ClientProposalTabViewModel; onOpenBriefing: () => void }) {
  const event = vm.selectedEvent;
  if (!event) return null;
  const status = proposalClientStatus(event);
  const badge = proposalBadge(status, vm.packageReady);
  const ready = vm.proposal && vm.packageReady && status === "pending";
  // The page's lead, not a card: one heading, one sentence and, when it is the reader's turn, the two answers.
  return (
    <section aria-labelledby="proposal-status-heading" className="space-y-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 id="proposal-status-heading" className="text-lg font-semibold text-foreground">{ready ? `Version ${vm.proposal?.versionNumber} is ready to review` : vm.headline}</h2>
        <StatusBadge status={badge.status} label={badge.label} />
      </div>
      <ProposalStatusBody vm={vm} event={event} status={status} onOpenBriefing={onOpenBriefing} />
    </section>
  );
}

/** UAT 4.7: the whole proposal, with a way to print it or keep it as a PDF. */
function ProposalDetails({ proposal, eventName }: { proposal: PrismIssuedProposalSummary; eventName: string }) {
  const content = { title: proposal.title, versionNumber: proposal.versionNumber, issuedAt: proposal.issuedAt, revisionNote: proposal.revisionNote, summary: proposal.summary, packages: proposal.packages };
  return (
    <div className="rounded-2xl bg-muted/60 p-6 max-sm:-mx-4 max-sm:rounded-none max-sm:p-3">
      <div className="mb-3 flex justify-end">
        <Button type="button" variant="outline" size="sm" className="bg-card" onClick={() => printProposal(content, eventName)}>
          <Printer className="size-4" /> Print or save as PDF
        </Button>
      </div>
      <div className="rounded-lg bg-card p-8 shadow-[0_6px_24px_rgba(0,0,0,0.08)] max-sm:p-5">
        <ProposalDocument content={content} />
      </div>
    </div>
  );
}

function ApproveProposalDialog({ vm }: { vm: ClientProposalTabViewModel }) {
  if (!vm.proposal || !vm.selectedEvent) return null;
  const pkg = vm.hasOptions && vm.option ? vm.proposal.packages[vm.option === "A" ? 0 : 1] : null;
  return (
    <ConfirmDialog icon={ThumbsUp} iconTone="success"
      open={vm.dialog === "approve"}
      onOpenChange={(next) => vm.setDialog(next ? "approve" : null)}
      title={pkg ? `Approve Option ${vm.option}, ${peso.format(pkg.total)}?` : `Approve proposal version ${vm.proposal.versionNumber}?`}
      description={`${vm.selectedEvent.eventName} moves into planning and PMCM sends the conforme to sign. Later changes go through a change request.`}
      actionLabel={vm.option ? `Approve Option ${vm.option}` : "Approve proposal"}
      busyLabel="Approving…"
      cancelLabel="Not yet"
      busy={vm.reviewing}
      onAction={() => void vm.approve()}
    />
  );
}

function RequestChangesDialog({ vm }: { vm: ClientProposalTabViewModel }) {
  const after = Math.max(0, vm.remainingRevisions - 1);
  return (
    <FormDialog icon={MessageSquare}
      open={vm.dialog === "revise"}
      onOpenChange={(open) => vm.setDialog(open ? "revise" : null)}
      title="Ask PMCM for changes"
      description={`Uses 1 of your ${vm.remainingRevisions} change requests.${after === 0 ? " After it, you can only approve the next version." : ""}`}
      submitLabel="Send change request"
      success={{ title: "Sent to PMCM", description: "They send a new version to review here." }}
      busyLabel="Sending…"
      busy={vm.reviewing}
      canSubmit={Boolean(vm.revisionNote.trim())}
      dirty={Boolean(vm.revisionNote.trim() || vm.revisionAreas.length)}
      onSubmit={(formEvent) => { formEvent.preventDefault(); void vm.requestRevision(); }}
    >
      <fieldset>
        <legend className="text-sm font-semibold text-foreground">What should change?</legend>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {PROPOSAL_REVISION_AREA_OPTIONS.map((option) => {
            const id = `revision-area-${option.value}`;
            return (
              <div key={option.value} className="flex min-h-9 items-center gap-2">
                <Checkbox id={id} checked={vm.revisionAreas.includes(option.value)} onCheckedChange={(checked) => vm.toggleRevisionArea(option.value, checked === true)} />
                <Label htmlFor={id} className="text-sm font-normal">{option.label}</Label>
              </div>
            );
          })}
        </div>
      </fieldset>
      <div className="space-y-1.5">
        <Label htmlFor="revision-note">Tell PMCM what to change</Label>
        <Textarea
          id="revision-note"
          rows={4}
          value={vm.revisionNote}
          onChange={(changeEvent) => vm.setRevisionNote(changeEvent.target.value)}
          placeholder="For example: fewer tables near the stage, and a lower styling budget."
        />
      </div>
    </FormDialog>
  );
}

export function ClientProposalTab({ setTab }: { setTab: (tab: DetailTab) => void }) {
  const vm = useClientProposalTabViewModel();
  if (!vm.selectedEvent) return null;
  const event = vm.selectedEvent;

  if (!vm.proposal) {
    return (
      <div className="space-y-5">
        <ProposalStatusHero vm={vm} onOpenBriefing={() => setTab("briefing")} />
        <ClientPresentationMeeting eventId={event.id} />
        <ClientVenueScouting eventId={event.id} />
        <div className="max-w-xl"><ProposalReviewItems eventId={event.id} /></div>
      </div>
    );
  }

  return (
    <div className="@container">
      <div className="grid items-start gap-5 @4xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-5">
          {vm.packageReady && vm.isDecider && proposalClientStatus(event) === "pending" ? (
            <a href="#proposal-decision" className="flex items-center gap-3 rounded-xl border border-primary/30 bg-primary-soft px-4 py-3 text-sm @4xl:hidden">
              <ThumbsUp aria-hidden className="size-4 shrink-0 text-primary" />
              <span className="min-w-0 flex-1 text-foreground">{vm.hasOptions ? `${vm.proposal.packages.length} options · ${vm.proposal.packages.map((pkg) => peso.format(pkg.total)).join(" or ")}` : peso.format(vm.proposal.packages[0]?.total ?? 0)}</span>
              <span className="font-semibold text-primary">Decide</span>
            </a>
          ) : null}
          <ProposalDetails proposal={vm.proposal} eventName={event.eventName} />
          <ClientPresentationMeeting eventId={event.id} />
          <ClientVenueScouting eventId={event.id} />
        </div>
        <DecisionPanel vm={vm} event={event} proposal={vm.proposal} onOpenBriefing={() => setTab("briefing")} />
      </div>
      <ApproveProposalDialog vm={vm} />
      <RequestChangesDialog vm={vm} />
    </div>
  );
}
