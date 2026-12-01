"use client";

import { formatPortalDate } from "@prism/ui/format-date";
import { MessageSquare, Package, Printer, ThumbsUp } from "lucide-react";
import type { PrismIssuedProposalSummary } from "@prism/types";
import { Button } from "@prism/ui/components/button";
import { Checkbox } from "@prism/ui/components/checkbox";
import { ChoiceCards, ConfirmDialog, FormDialog } from "@prism/ui/overlay";
import { Label } from "@prism/ui/components/label";
import { StatusBadge } from "@prism/ui/components/status-badge";
import { Textarea } from "@prism/ui/components/textarea";
import { ProposalDocument, printProposal } from "@prism/ui/proposal-document";
import type { DetailTab } from "../../workspace/shared";
import { CLIENT_PROPOSAL_REVISION_CAP, PROPOSAL_REVISION_AREA_OPTIONS, proposalClientStatus } from "../model/proposal-review-rules";
import { useClientProposalTabViewModel, type ClientProposalTabViewModel } from "../view-models/use-client-proposal-tab-view-model";
import { ProposalConversationCard } from "./proposal-conversation-card";
import { ClientVenueStylingReview } from "./client-venue-styling-review";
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

/** Approve and Ask for changes, with how many change requests are left. Shown after the proposal, once it has been read. */
function DecisionButtons({ vm, event }: { vm: ClientProposalTabViewModel; event: ProposalEvent }) {
  return (
    <section aria-labelledby="proposal-decision-heading" className="space-y-3 rounded-lg border border-border bg-card p-5">
      <h2 id="proposal-decision-heading" className="text-lg font-semibold text-foreground">Your decision</h2>
      <p className="text-sm text-muted-foreground">Approving moves {event.eventName} into planning with this proposal.</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" disabled={!vm.canApprove || vm.reviewing} onClick={() => vm.setDialog("approve")}>
          <ThumbsUp className="size-4" /> Approve proposal
        </Button>
        <Button type="button" variant="outline" disabled={!vm.canRequestRevision || vm.reviewing} onClick={() => vm.setDialog("revise")}>
          Ask for changes
        </Button>
        <span className="text-xs text-muted-foreground">
          {vm.canRequestRevision
            ? `${vm.remainingRevisions} of ${CLIENT_PROPOSAL_REVISION_CAP} change requests left`
            : `You've used all ${CLIENT_PROPOSAL_REVISION_CAP} change requests. Approve this version or message PMCM.`}
        </span>
      </div>
    </section>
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
  return <p className="text-sm text-muted-foreground">Read it below, then approve it or ask for changes at the end.</p>;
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
    <div className="space-y-3 rounded-lg border border-border bg-card p-5 sm:p-6">
      <div className="flex justify-end">
        <Button type="button" variant="outline" size="sm" onClick={() => printProposal(content, eventName)}>
          <Printer className="size-4" /> Print or save as PDF
        </Button>
      </div>
      <ProposalDocument content={content} />
    </div>
  );
}

function ApproveProposalDialog({ vm }: { vm: ClientProposalTabViewModel }) {
  if (!vm.proposal || !vm.selectedEvent) return null;
  const open = vm.dialog === "approve";
  const onOpenChange = (next: boolean) => vm.setDialog(next ? "approve" : null);
  const title = `Approve proposal version ${vm.proposal.versionNumber}?`;
  if (!vm.hasOptions) {
    return (
      <ConfirmDialog icon={ThumbsUp} iconTone="success"
        open={open}
        onOpenChange={onOpenChange}
        title={title}
        description={`${vm.selectedEvent.eventName} moves into planning; later changes go through a change request.`}
        actionLabel="Approve proposal"
        busyLabel="Approving…"
        cancelLabel="Not yet"
        busy={vm.reviewing}
        onAction={() => void vm.approve()}
      />
    );
  }
  return (
    <FormDialog icon={ThumbsUp} iconTone="success"
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description="Pick a package; PMCM then sends its conforme to sign."
      submitLabel="Approve proposal"
      busyLabel="Approving…"
      cancelLabel="Not yet"
      busy={vm.reviewing}
      canSubmit={vm.canConfirmApproval}
      onSubmit={(event) => { event.preventDefault(); void vm.approve(); }}
    >
      <ChoiceCards
        label="Package"
        columns={2}
        value={vm.option}
        onChange={vm.setOption}
        options={vm.proposal.packages.slice(0, 2).map((pkg, index) => ({ value: index === 0 ? "A" as const : "B" as const, label: `Option ${index === 0 ? "A" : "B"}`, icon: Package, description: peso.format(pkg.total) }))}
      />
    </FormDialog>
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

  return (
    <div className="space-y-5">
      <ProposalStatusHero vm={vm} onOpenBriefing={() => setTab("briefing")} />
      {vm.proposal ? <ProposalDetails proposal={vm.proposal} eventName={vm.selectedEvent.eventName} /> : null}
      {vm.proposal && vm.packageReady && vm.isDecider && proposalClientStatus(vm.selectedEvent) === "pending" ? <DecisionButtons vm={vm} event={vm.selectedEvent} /> : null}
      {vm.proposal ? <ProposalConversationCard eventId={vm.selectedEvent.id} /> : null}
      <ClientPresentationMeeting eventId={vm.selectedEvent.id} />
      <ClientVenueScouting eventId={vm.selectedEvent.id} />
      <ClientVenueStylingReview eventId={vm.selectedEvent.id} />
      <ApproveProposalDialog vm={vm} />
      <RequestChangesDialog vm={vm} />
    </div>
  );
}
