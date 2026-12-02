"use client";

import { useId, useState } from "react";
import { Plus, X } from "lucide-react";
import { createBillingSourceSchema, type CreateBillingSourceInput, type PrismBillingSource, type PrismBillingStatement, type PrismDocument } from "@prism/types";
import { Button } from "@prism/ui/components/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@prism/ui/components/select";
import { sourcesWaitingToBill } from "@/features/finance/workspace/model/event-statements";
import { money } from "@/features/pmcm-kit";
import { DEFAULT_MILESTONES, MAX_PAYMENT_MILESTONES, MIN_DOWNPAYMENT_PERCENT, checkPaymentTerms, type MilestoneDraft, type PaymentTermsCheck } from "../model/payment-terms-form";

const fieldClass = "h-10 rounded-md border border-border bg-white px-3 text-sm font-normal text-foreground";
/** Radix Select cannot hold an empty-string item, so "none" stands for "no proposal document chosen yet". */
const NO_DOCUMENT = "none";
const labelClass = "grid gap-1 text-xs font-semibold text-muted-foreground";

/**
 * Billing anything not on a signed conforme or post-event addendum: list what to bill, approve it, then issue its
 * statement, which then joins the statements above.
 */
function CreateHint({ canCreate, busy }: { canCreate: boolean; busy: boolean }) {
  if (canCreate || busy) return null;
  return <p className="text-xs text-muted-foreground">Add a name, what to bill with amounts, and a proposal to continue.</p>;
}

type LineDraft = { label: string; amount: string };

interface BillingSourceDraft {
  sourceLabel: string;
  lines: LineDraft[];
  sourceDocumentId: string;
  evidenceOverrideReason: string;
  totalOverrideReason: string;
  termsOverrideReason: string;
}

/** Blank optional fields are left out; an empty amount is sent as NaN so the schema reports it as missing. */
function parseBillingSourceDraft(draft: BillingSourceDraft, terms: PaymentTermsCheck) {
  return createBillingSourceSchema.safeParse({
    sourceLabel: draft.sourceLabel.trim(),
    lineItems: draft.lines.map((line) => ({ label: line.label.trim(), amount: line.amount.trim() === "" ? Number.NaN : Number(line.amount) })),
    paymentSchedule: terms.schedule,
    paymentTermsPolicy: terms.needsOverride ? "repeat_client_override" : undefined,
    paymentTermsOverrideReason: terms.needsOverride ? draft.termsOverrideReason.trim() || undefined : undefined,
    sourceDocumentId: draft.sourceDocumentId || undefined,
    evidenceOverrideReason: draft.evidenceOverrideReason.trim() || undefined,
    totalOverrideReason: draft.totalOverrideReason.trim() || undefined,
  });
}

function PaymentTermsFields({
  milestones,
  onChange,
  terms,
  overrideReason,
  onOverrideReasonChange,
}: {
  milestones: MilestoneDraft[];
  onChange: (update: (current: MilestoneDraft[]) => MilestoneDraft[]) => void;
  terms: PaymentTermsCheck;
  overrideReason: string;
  onOverrideReasonChange: (value: string) => void;
}) {
  function updateMilestone(index: number, patch: Partial<MilestoneDraft>) {
    onChange((current) => current.map((row, position) => (position === index ? { ...row, ...patch } : row)));
  }

  return (
    <fieldset className="grid gap-2 rounded-md border border-border bg-background px-3 py-2">
      <legend className="px-1 text-sm font-semibold text-foreground">Payment terms</legend>
      <p className="text-xs text-muted-foreground">Up to {MAX_PAYMENT_MILESTONES} milestones totalling 100%. The first is at least {MIN_DOWNPAYMENT_PERCENT}% unless this is a repeat client.</p>
      {milestones.map((row, index) => (
        <div key={index} className="grid grid-cols-[minmax(0,1fr)_110px_auto] items-end gap-2">
          <label className={labelClass}>
            {"Milestone " + (index + 1) + " name"}
            <input value={row.label} onChange={(event) => updateMilestone(index, { label: event.target.value })} className={fieldClass} />
          </label>
          <label className={labelClass}>
            {"Milestone " + (index + 1) + " percent"}
            <input value={row.percentage} onChange={(event) => updateMilestone(index, { percentage: event.target.value })} inputMode="decimal" className={fieldClass} />
          </label>
          <Button type="button" variant="outline" size="sm" disabled={milestones.length <= 1} onClick={() => onChange((current) => current.filter((_, position) => position !== index))} aria-label={"Remove milestone " + (index + 1)}>Remove</Button>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" size="sm" disabled={milestones.length >= MAX_PAYMENT_MILESTONES} onClick={() => onChange((current) => [...current, { label: "", percentage: "" }])}>Add milestone</Button>
        <p role="status" className={"text-xs " + (terms.problem ? "text-danger" : "text-muted-foreground")}>{terms.problem ?? "Terms total 100%."}</p>
      </div>
      {terms.needsOverride ? (
        <label className={labelClass}>
          Repeat-client reason for a downpayment under {MIN_DOWNPAYMENT_PERCENT}%
          <input value={overrideReason} onChange={(event) => onOverrideReasonChange(event.target.value)} className={fieldClass} />
        </label>
      ) : null}
    </fieldset>
  );
}

const MAX_LINE_ITEMS = 20;

/** The amounts the statement will bill, one row each. The first row keeps the plain labels; later rows are numbered. */
function LineItemFields({ lines, onChange, invalid }: { lines: LineDraft[]; onChange: (update: (current: LineDraft[]) => LineDraft[]) => void; invalid: boolean }) {
  const total = lines.reduce((sum, line) => sum + (Number(line.amount) || 0), 0);
  const update = (index: number, patch: Partial<LineDraft>) => onChange((current) => current.map((row, position) => (position === index ? { ...row, ...patch } : row)));
  return (
    <fieldset className="grid gap-2">
      <legend className="sr-only">Line items</legend>
      {lines.map((line, index) => {
        const suffix = index === 0 ? "" : ` ${index + 1}`;
        return (
          <div key={index} className="grid grid-cols-[minmax(0,1fr)_160px_auto] items-end gap-2">
            <label className={labelClass}>
              {`Line item${suffix}`}
              <input value={line.label} onChange={(event) => update(index, { label: event.target.value })} className={fieldClass} />
            </label>
            <label className={labelClass}>
              {`Amount${suffix} (PHP)`}
              <input value={line.amount} onChange={(event) => update(index, { amount: event.target.value })} type="number" inputMode="numeric" min={1} step={1} aria-invalid={invalid} className={fieldClass} />
            </label>
            <Button type="button" variant="ghost" size="icon" disabled={lines.length <= 1} aria-label={`Remove line item ${index + 1}`} onClick={() => onChange((current) => current.filter((_, position) => position !== index))}><X className="size-4" /></Button>
          </div>
        );
      })}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button type="button" variant="outline" size="sm" disabled={lines.length >= MAX_LINE_ITEMS} onClick={() => onChange((current) => [...current, { label: "", amount: "" }])}><Plus className="size-3.5" /> Add line item</Button>
        <p className="text-sm font-semibold tabular-nums text-foreground">Total {money.format(total)}</p>
      </div>
    </fieldset>
  );
}

function BillingSourceItem({
  source,
  busy,
  generateBlockedReason,
  onApprove,
  onGenerate,
}: {
  source: PrismBillingSource;
  busy: boolean;
  generateBlockedReason?: string | null;
  onApprove: (sourceId: string) => Promise<void>;
  onGenerate: (sourceId: string) => Promise<void>;
}) {
  return (
    <li aria-label={`Billing source ${source.sourceLabel}`} className="rounded-md border border-border bg-background p-4 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-semibold">{source.sourceLabel}</p>
          <p className="mt-1 text-muted-foreground">{money.format(source.totalAmount)} · {source.lineItems.length} {source.lineItems.length === 1 ? "item" : "items"}</p>
        </div>
        <span className="text-xs font-semibold text-attention">{source.status === "approved" ? "Approved, statement not issued" : "Waiting for approval"}</span>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {source.status === "approved" ? (
          <Button type="button" size="sm" disabled={busy || Boolean(generateBlockedReason)} title={generateBlockedReason ?? undefined} onClick={() => void onGenerate(source.id)}>Issue statement</Button>
        ) : (
          <Button type="button" size="sm" disabled={busy} onClick={() => void onApprove(source.id)}>Approve</Button>
        )}
      </div>
    </li>
  );
}

export function BillingSourcePanel({
  eventName,
  billingSources,
  statements = [],
  proposalDocuments,
  busy,
  generateBlockedReason,
  onCreate,
  onApprove,
  onGenerate,
}: {
  eventName: string;
  billingSources: PrismBillingSource[];
  /** Issued statements; a statement with no source is reported as such instead of telling PMCM to create one. */
  statements?: PrismBillingStatement[];
  proposalDocuments: PrismDocument[];
  busy: boolean;
  /** Why a statement cannot be issued yet, such as no payment details; the button stays off and says why. */
  generateBlockedReason?: string | null;
  /** Resolves true when the source was created; on failure the entered values stay for correction. */
  onCreate: (input: CreateBillingSourceInput) => Promise<boolean>;
  onApprove: (sourceId: string) => Promise<void>;
  onGenerate: (sourceId: string) => Promise<void>;
}) {
  const [sourceLabel, setSourceLabel] = useState(`${eventName} approved proposal`);
  const [lines, setLines] = useState<LineDraft[]>([{ label: "Approved event package", amount: "" }]);
  const [sourceDocumentId, setSourceDocumentId] = useState("");
  const [evidenceOverrideReason, setEvidenceOverrideReason] = useState("");
  const [totalOverrideReason, setTotalOverrideReason] = useState("");
  const [milestones, setMilestones] = useState<MilestoneDraft[]>(DEFAULT_MILESTONES);
  const [termsOverrideReason, setTermsOverrideReason] = useState("");
  const terms = checkPaymentTerms(milestones);
  const evidenceId = useId();
  const parsed = parseBillingSourceDraft(
    { sourceLabel, lines, sourceDocumentId, evidenceOverrideReason, totalOverrideReason, termsOverrideReason },
    terms,
  );
  const canCreate = !busy && parsed.success && terms.problem === null;
  const amountInvalid = lines.some((line) => line.amount.trim() !== "") && !parsed.success && parsed.error.issues.some((issue) => issue.path.at(-1) === "amount");
  // A source bills once: those with a statement are shown as statements, so only the rest are listed here.
  const waiting = sourcesWaitingToBill(billingSources, statements);

  async function create() {
    if (!parsed.success || !(await onCreate(parsed.data))) return;
    setLines((current) => current.map((line) => ({ ...line, amount: "" })));
    setEvidenceOverrideReason("");
    setTotalOverrideReason("");
    setMilestones(DEFAULT_MILESTONES);
    setTermsOverrideReason("");
  }

  return (
    <section aria-labelledby="billing-source-title" className="grid gap-3">
      {waiting.length ? (
        <>
          <h3 id="billing-source-title" className="text-sm font-semibold text-foreground">Waiting to be billed</h3>
          <ul className="grid gap-3" aria-label="Waiting to be billed">
            {waiting.map((source) => (
              <BillingSourceItem key={source.id} source={source} busy={busy} generateBlockedReason={generateBlockedReason} onApprove={onApprove} onGenerate={onGenerate} />
            ))}
          </ul>
        </>
      ) : <h3 id="billing-source-title" className="sr-only">Bill something else</h3>}

      <details>
        <summary className="cursor-pointer text-sm font-semibold text-foreground">Bill something else</summary>
        <p className="mt-1 text-xs text-muted-foreground">For anything not on a signed conforme or post-event addendum: list what to bill, approve it, then issue its statement.</p>
      <div className="mt-3 grid gap-3">
        <label className={labelClass}>
          Name
          <input value={sourceLabel} onChange={(event) => setSourceLabel(event.target.value)} className={fieldClass} />
        </label>
        <LineItemFields lines={lines} onChange={setLines} invalid={amountInvalid} />
        {amountInvalid ? <p role="alert" className="text-xs text-danger">Enter a whole peso amount from 1 to 2,147,483,647.</p> : null}
        {/* A select nested in its label would include the chosen option in its name, so it is labelled by id. */}
        <div className={labelClass}>
          <span id={`${evidenceId}-label`}>Proposal evidence</span>
          <Select value={sourceDocumentId || NO_DOCUMENT} onValueChange={(next) => setSourceDocumentId(next === NO_DOCUMENT ? "" : next)}>
            <SelectTrigger id={evidenceId} aria-labelledby={`${evidenceId}-label`} className={`${fieldClass} w-full min-w-0`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_DOCUMENT}>Select a proposal document</SelectItem>
              {proposalDocuments.map((document) => <SelectItem key={document.id} value={document.id}>{document.fileName}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <PaymentTermsFields
          milestones={milestones}
          onChange={setMilestones}
          terms={terms}
          overrideReason={termsOverrideReason}
          onOverrideReasonChange={setTermsOverrideReason}
        />
        <details className="border-t border-border pt-2">
          <summary className="cursor-pointer text-sm font-semibold text-foreground">Override reasons</summary>
          <p className="mt-2 text-xs text-muted-foreground">
            Only when PMCM deliberately bills against an older proposal version or a total that differs from the proposal. A different total needs approval by another PMCM admin.
          </p>
          <div className="mt-2 grid gap-3">
            <label className={labelClass}>
              Reason for citing an older proposal version
              <input value={evidenceOverrideReason} onChange={(event) => setEvidenceOverrideReason(event.target.value)} className={fieldClass} />
            </label>
            <label className={labelClass}>
              Reason the total differs from the proposal
              <input value={totalOverrideReason} onChange={(event) => setTotalOverrideReason(event.target.value)} className={fieldClass} />
            </label>
          </div>
        </details>
        <Button type="button" disabled={!canCreate} onClick={() => void create()}>Add to bill</Button>
        <CreateHint canCreate={canCreate} busy={busy} />
      </div>
      </details>
    </section>
  );
}
