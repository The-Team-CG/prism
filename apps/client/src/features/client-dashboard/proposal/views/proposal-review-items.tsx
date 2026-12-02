"use client";

import { useState } from "react";
import { Check, MapPin, MessageSquare, Palette } from "lucide-react";
import { BUDGET_EXPECTATION_LABELS, type PrismClientReviewItem } from "@prism/types";
import { Button } from "@prism/ui/components/button";
import { Field, FieldLabel } from "@prism/ui/components/field";
import { RadioGroup, RadioGroupItem } from "@prism/ui/components/radio-group";
import { Textarea } from "@prism/ui/components/textarea";
import { ChecklistRow } from "@prism/ui/event-page";
import { ChoiceCards, FormDialog } from "@prism/ui/overlay";
import { useClientReviewItems } from "../view-models/use-client-review-items";
import { StylingMoodboard } from "./styling-moodboard";

type BudgetExpectation = keyof typeof BUDGET_EXPECTATION_LABELS;
type Answer = "approve" | "request_revision";

/** Only the newest version of each option is reviewed; an older one has been replaced by it. */
function latestItems(items: PrismClientReviewItem[]) {
  const newest = new Map<string, number>();
  for (const item of items) newest.set(item.kind, Math.max(newest.get(item.kind) ?? 0, item.version));
  return items.filter((item) => item.version === newest.get(item.kind));
}

function itemState(item: PrismClientReviewItem) {
  if (item.clientDecision?.action === "approve") return { detail: "Approved by you", tone: "success" as const, done: true };
  if (item.clientDecision) return { detail: "You asked for changes", tone: "neutral" as const, done: true };
  return { detail: "Your review needed", tone: "warning" as const, done: false };
}

/**
 * The venue and styling options PMCM sent alongside the proposal, one row each with its own review. Answering one
 * never approves the proposal.
 */
export function ProposalReviewItems({ eventId }: { eventId: string }) {
  const { items, error, busyItemId, decide } = useClientReviewItems(eventId);
  const [open, setOpen] = useState<PrismClientReviewItem | null>(null);
  const rows = latestItems(items);
  if (rows.length === 0 && !error) return null;
  return (
    <section aria-labelledby="proposal-review-items-heading" className="border-t border-border pt-4">
      <h3 id="proposal-review-items-heading" className="text-sm font-semibold text-foreground">Also to review</h3>
      {error && !open ? <p role="alert" className="mt-2 text-sm text-destructive">{error}</p> : null}
      <ul className="mt-1">
        {rows.map((item) => {
          const state = itemState(item);
          return (
            <ChecklistRow
              key={item.id}
              icon={item.kind === "venue" ? MapPin : Palette}
              tone={state.tone}
              title={item.title}
              detail={`${item.kind === "venue" ? "Venue" : "Styling"} · ${state.detail}`}
              trailing={state.done
                ? <Check aria-label="Answered" className="size-4 shrink-0 text-success" />
                : <Button type="button" size="sm" variant="outline" onClick={() => setOpen(item)}>Review</Button>}
            />
          );
        })}
      </ul>
      {open ? (
        <ReviewItemDialog
          key={open.id}
          item={open}
          busy={busyItemId === open.id}
          error={error}
          onClose={() => setOpen(null)}
          onDecide={async (answer, comment, budget) => { if (await decide(open, answer, comment, budget)) setOpen(null); }}
        />
      ) : null}
    </section>
  );
}

/** Approving needs nothing more; asking for changes says what should change, and for styling how to handle the budget. */
function canSubmitReview(answer: Answer | null, comment: string, styling: boolean, budget: BudgetExpectation | ""): boolean {
  if (answer === "approve") return true;
  if (answer !== "request_revision" || !comment.trim()) return false;
  return !styling || Boolean(budget);
}

function BudgetExpectationField({ budget, onChange }: { budget: BudgetExpectation | ""; onChange: (budget: BudgetExpectation) => void }) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-semibold text-foreground">How should PMCM handle the budget?</legend>
      <RadioGroup value={budget} onValueChange={(next) => onChange(next as BudgetExpectation)}>
        {(Object.keys(BUDGET_EXPECTATION_LABELS) as BudgetExpectation[]).map((key) => (
          <div key={key} className="flex items-center gap-2">
            <RadioGroupItem id={`budget-expectation-${key}`} value={key} />
            <FieldLabel htmlFor={`budget-expectation-${key}`} className="font-normal">{BUDGET_EXPECTATION_LABELS[key]}</FieldLabel>
          </div>
        ))}
      </RadioGroup>
    </fieldset>
  );
}

function ReviewNoteField({ itemId, asking, comment, onChange }: { itemId: string; asking: boolean; comment: string; onChange: (comment: string) => void }) {
  return (
    <Field>
      <FieldLabel htmlFor={`review-note-${itemId}`}>{asking ? "What should change?" : "Note for PMCM (optional)"}</FieldLabel>
      <Textarea id={`review-note-${itemId}`} value={comment} onChange={(event) => onChange(event.target.value)} maxLength={4000} rows={3} />
    </Field>
  );
}

function ReviewItemDialog({ item, busy, error, onClose, onDecide }: {
  item: PrismClientReviewItem;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onDecide: (answer: Answer, comment: string, budget?: BudgetExpectation) => Promise<void>;
}) {
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [comment, setComment] = useState("");
  const [budget, setBudget] = useState<BudgetExpectation | "">("");
  const styling = item.kind === "styling";
  const asking = answer === "request_revision";
  const canSubmit = canSubmitReview(answer, comment, styling, budget);
  return (
    <FormDialog
      open
      onOpenChange={(next) => { if (!next) onClose(); }}
      icon={styling ? Palette : MapPin}
      title={`${styling ? "Styling" : "Venue"}: ${item.title}`}
      description={`Version ${item.version}${item.budgetRange ? ` · ${item.budgetRange}` : ""}`}
      submitLabel={asking ? "Send to PMCM" : "Approve"}
      busyLabel="Sending…"
      busy={busy}
      error={error}
      canSubmit={canSubmit}
      dirty={Boolean(comment.trim())}
      footerHint="This doesn't approve the proposal."
      onSubmit={(event) => { event.preventDefault(); if (answer) void onDecide(answer, comment, budget || undefined); }}
    >
      <p className="whitespace-pre-wrap text-sm leading-6 text-foreground">{item.summary}</p>
      {styling ? <StylingMoodboard eventId={item.eventId} itemId={item.id} /> : null}
      <ChoiceCards
        label="Your answer"
        columns={2}
        value={answer}
        onChange={setAnswer}
        options={[
          { value: "approve", label: "Approve", icon: Check, description: "PMCM goes ahead with it." },
          { value: "request_revision", label: "Ask for changes", icon: MessageSquare, description: "PMCM sends a new version." },
        ]}
      />
      {asking && styling ? <BudgetExpectationField budget={budget} onChange={setBudget} /> : null}
      {answer ? <ReviewNoteField itemId={item.id} asking={asking} comment={comment} onChange={setComment} /> : null}
    </FormDialog>
  );
}
