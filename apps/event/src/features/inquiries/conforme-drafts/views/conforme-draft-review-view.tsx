"use client";
import { formatPortalDateTime } from "@prism/ui/format-date";

import type { PrismInquiry } from '@prism/types';
import { Button } from '@prism/ui/components/button';
import { canOfferConformeDraft, CONFORME_DRAFT_DELAY_MS, isCurrentConformeDraftWindow } from '../model/conforme-draft-review';
import { useConformeDraftReviewViewModel } from '../view-models/use-conforme-draft-review-view-model';
import { LoadingState } from "@prism/ui/components/loading-state";
import { InlineError } from "@prism/ui/components/error-state";
import { RequirementMark } from "@prism/ui/components/field";

function displayTimestamp(value: string | null | undefined) {
  if (!value) return 'No reminder recorded';
  return formatPortalDateTime(value, 'Reminder date unavailable');
}

type DraftModel = ReturnType<typeof useConformeDraftReviewViewModel>;

function DraftStatus({ model, currentWindowDraft }: { model: DraftModel; currentWindowDraft: boolean }) {
  if (model.status === 'loading') return <LoadingState label="Loading draft status…" shape="detail" rows={3} />;
  if (model.status === 'starting' || model.status === 'generating') {
    return (
      <div className="flex items-center gap-3" role="status" aria-live="polite">
        <span className="text-sm text-muted-foreground">
          {model.status === 'starting' ? 'Starting draft…' : 'Generating draft…'}
        </span>
        <Button type="button" variant="secondary" onClick={model.cancelGeneration}>Cancel</Button>
      </div>
    );
  }
  if (model.status === 'cancelling') {
    return <p role="status" aria-live="polite" className="text-sm text-muted-foreground">Cancelling draft…</p>;
  }
  if (model.status === 'approved') {
    return currentWindowDraft
      ? <span className="text-sm font-medium text-success">Approved and queued for delivery</span>
      : <span className="text-sm text-muted-foreground">Previous reminder draft was approved</span>;
  }
  if (model.status === 'cancelled') {
    return <span className="text-sm text-muted-foreground">{currentWindowDraft ? 'Draft cancelled' : 'Previous reminder draft was cancelled'}</span>;
  }
  return null;
}

function DraftEditor({ model }: { model: DraftModel }) {
  if (model.status !== 'pending' && model.status !== 'editing') return null;
  return (
    <div className="mt-4 grid gap-3">
      <label className="grid gap-1 text-sm font-medium">
        <span>Subject<RequirementMark requirement="required" /></span>
        <input
          value={model.subject}
          onChange={(event) => model.setSubject(event.target.value)}
          className="min-h-10 rounded-md border border-input bg-background px-3 py-2 font-normal"
          maxLength={180}
        />
      </label>
      <label className="grid gap-1 text-sm font-medium">
        <span>Message<RequirementMark requirement="required" /></span>
        <textarea
          value={model.body}
          onChange={(event) => model.setBody(event.target.value)}
          className="min-h-36 resize-y rounded-md border border-input bg-background px-3 py-2 font-normal"
          maxLength={8000}
        />
      </label>
    </div>
  );
}

function canStartDraft(model: DraftModel, eligible: boolean, currentWindowDraft: boolean, stalePendingDraft: boolean) {
  return eligible && !stalePendingDraft &&
    (model.status === 'idle' || model.status === 'unavailable' || Boolean(model.draft && !currentWindowDraft));
}

function DraftStartActions({ model, eligible, currentWindowDraft, stalePendingDraft, availableAt }: {
  model: DraftModel;
  eligible: boolean;
  currentWindowDraft: boolean;
  stalePendingDraft: boolean;
  availableAt: string;
}) {
  const canStart = canStartDraft(model, eligible, currentWindowDraft, stalePendingDraft);
  return (
    <>
      {canStart && (
        <>
          <Button type="button" onClick={model.generate}>
            {model.status === 'unavailable' ? 'Retry AI draft' : 'Generate AI draft'}
          </Button>
          <Button type="button" variant="secondary" onClick={model.startManualWriting}>Write manually</Button>
        </>
      )}
      {!eligible && model.status !== 'loading' && model.status !== 'pending' && (
        <p className="self-center text-sm text-muted-foreground">Draft review opens {availableAt}.</p>
      )}
    </>
  );
}

function DraftReviewActions({ model, currentWindowDraft, stalePendingDraft }: {
  model: DraftModel;
  currentWindowDraft: boolean;
  stalePendingDraft: boolean;
}) {
  return (
    <>
      {model.status === 'pending' && (
        <p id="conforme-draft-cancel-warning" className="basis-full text-sm text-muted-foreground">
          Canceling permanently rejects this draft for its reminder window. It cannot be reopened or regenerated for that same window.
        </p>
      )}
      {model.status === 'editing' && (
        <>
          <Button type="button" onClick={model.saveManual}>Save manual draft</Button>
          <Button type="button" variant="secondary" onClick={model.cancelManualWriting}>Cancel writing</Button>
        </>
      )}
      {model.status === 'pending' && currentWindowDraft && (
        <>
          <Button type="button" onClick={model.approve}>Approve and queue for delivery</Button>
          <Button type="button" variant="secondary" aria-describedby="conforme-draft-cancel-warning" onClick={model.cancelDraft}>Cancel draft</Button>
        </>
      )}
      {stalePendingDraft && (
        <>
          <p className="self-center text-sm text-muted-foreground">This pending draft belongs to an earlier reminder window and cannot be approved.</p>
          <Button type="button" variant="secondary" aria-describedby="conforme-draft-cancel-warning" onClick={model.cancelDraft}>Cancel previous draft</Button>
        </>
      )}
      {model.status === 'unavailable' && model.draft && currentWindowDraft && (
        <Button type="button" variant="secondary" onClick={model.startManualWriting}>Write manually</Button>
      )}
      {model.status === 'saving' && <p role="status" className="self-center text-sm text-muted-foreground">Saving…</p>}
    </>
  );
}

function ConformeDraftCard({ inquiry }: { inquiry: PrismInquiry }) {
  const model = useConformeDraftReviewViewModel(inquiry);
  const eligible = canOfferConformeDraft(inquiry);
  const currentWindowDraft = isCurrentConformeDraftWindow(model.draft, inquiry);
  const stalePendingDraft = Boolean(model.draft && !currentWindowDraft && model.status === 'pending');
  const reminderWindowBaseAt = inquiry.lastConformeReminderAt ?? inquiry.conformeSentAt;
  const availableAt = reminderWindowBaseAt
    ? formatPortalDateTime(new Date(Date.parse(reminderWindowBaseAt) + CONFORME_DRAFT_DELAY_MS).toISOString())
    : 'after the conforme is sent';
  return (
    <article className="rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-foreground">{inquiry.eventName}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{inquiry.clientName} · {inquiry.email}</p>
          <p className="mt-1 text-xs text-muted-foreground">Conforme sent: {displayTimestamp(inquiry.conformeSentAt)}</p>
          <p className="text-xs text-muted-foreground">
            Last reminder: {displayTimestamp(model.draft?.lastConformeReminderAt ?? inquiry.lastConformeReminderAt)}
          </p>
        </div>
        <DraftStatus model={model} currentWindowDraft={currentWindowDraft} />
      </div>

      {model.draft && (
        <p className="mt-3 text-xs text-muted-foreground">
          {model.draft.source === 'manual' ? 'PMCM-written draft' : 'AI-assisted draft'} · {model.draft.status.replaceAll('_', ' ')}
        </p>
      )}

      <DraftEditor model={model} />

      <InlineError message={model.errorMessage} className="mt-3" />

      <div className="mt-4 flex flex-wrap gap-2">
        <DraftStartActions
          model={model}
          eligible={eligible}
          currentWindowDraft={currentWindowDraft}
          stalePendingDraft={stalePendingDraft}
          availableAt={availableAt}
        />
        <DraftReviewActions model={model} currentWindowDraft={currentWindowDraft} stalePendingDraft={stalePendingDraft} />
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        A message enters the notification outbox only after PMCM approval. Delivery follows the existing notification gate.
      </p>
    </article>
  );
}

export function ConformeDraftReviewView({ inquiries }: { inquiries: PrismInquiry[] }) {
  const candidates = inquiries.filter((inquiry) =>
    inquiry.status === 'accepted' && Boolean(inquiry.conformeSentAt) && !inquiry.conformeSignedAt,
  );

  return (
    <section className="mt-6 space-y-4" aria-labelledby="conforme-draft-review-title">
      <div>
        <h2 id="conforme-draft-review-title" className="text-lg font-semibold text-foreground">Conforme follow-up drafts</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Review a follow-up after five days. The inquiry remains the record key before an event exists.
        </p>
      </div>
      {candidates.length ? (
        <div className="grid gap-3">
          {candidates.map((inquiry) => <ConformeDraftCard key={inquiry.id} inquiry={inquiry} />)}
        </div>
      ) : (
        <p className="rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">
          No accepted inquiries have an unsigned conforme.
        </p>
      )}
    </section>
  );
}
