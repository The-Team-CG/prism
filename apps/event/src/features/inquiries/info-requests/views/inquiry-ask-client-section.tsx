"use client";

import { useId, useState } from "react";
import { INQUIRY_ASKABLE_FIELDS, INQUIRY_FIELD_LABELS, type AskInquiryClientInput, type InquiryAskableField, type PrismInquiry, type PrismInquiryInfoRequest } from "@prism/types";
import { Button } from "@prism/ui/components/button";
import { Checkbox } from "@prism/ui/components/checkbox";
import { Textarea } from "@prism/ui/components/textarea";
import { formatPortalDateTime } from "@prism/ui/format-date";
import { OverlaySection } from "@prism/ui/overlay";
import { canCorrectInquiry } from "@/features/inquiries/detail-corrections/model/inquiry-correction-rules";
import { answeredInquiryRequests, openInquiryRequest, suggestedInquiryQuestions } from "../model/inquiry-info-request-rules";
import { errorText } from "@prism/ui/error-text";
import { InlineError } from "@prism/ui/components/error-state";
import { RequirementMark } from "@prism/ui/components/field";

function fieldList(fields: InquiryAskableField[]) {
  return fields.map((field) => INQUIRY_FIELD_LABELS[field].toLowerCase()).join(", ");
}

function AskClientForm({ inquiry, onAsk, onDone }: { inquiry: PrismInquiry; onAsk: (input: AskInquiryClientInput) => Promise<void>; onDone: () => void }) {
  const id = useId();
  const [fields, setFields] = useState<InquiryAskableField[]>(() => suggestedInquiryQuestions(inquiry));
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const empty = fields.length === 0 && !note.trim();

  function toggle(field: InquiryAskableField) {
    setFields((current) => (current.includes(field) ? current.filter((item) => item !== field) : INQUIRY_ASKABLE_FIELDS.filter((item) => item === field || current.includes(item))));
  }

  async function send() {
    setBusy(true);
    setError(null);
    try {
      await onAsk({ fields, note });
      onDone();
    } catch (caught) {
      setError(errorText(caught, "Could not send the questions."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-3">
      <fieldset className="grid gap-2 sm:grid-cols-2">
        <legend className="mb-1 text-xs font-medium text-muted-foreground">Ask about</legend>
        {INQUIRY_ASKABLE_FIELDS.map((field) => (
          <label key={field} htmlFor={`${id}-${field}`} className="flex min-h-9 items-center gap-2 text-sm text-foreground">
            <Checkbox id={`${id}-${field}`} checked={fields.includes(field)} onCheckedChange={() => toggle(field)} />
            {INQUIRY_FIELD_LABELS[field]}
          </label>
        ))}
      </fieldset>
      <div className="grid gap-1">
        <label htmlFor={`${id}-note`} className="text-xs font-medium text-muted-foreground">Anything else to ask<RequirementMark requirement="optional" /></label>
        <Textarea id={`${id}-note`} rows={2} maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} />
      </div>
      <p className="text-xs text-muted-foreground">We&apos;ll email {inquiry.email} a link to answer, and remind them once after two days.</p>
      <InlineError message={error} />
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" disabled={busy || empty} onClick={() => void send()}>{busy ? "Sending…" : "Send questions"}</Button>
        <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={onDone}>Cancel</Button>
      </div>
    </div>
  );
}

function OpenRequest({ request, onCancel }: { request: PrismInquiryInfoRequest; onCancel: (requestId: string) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function withdraw() {
    setBusy(true);
    setError(null);
    try {
      await onCancel(request.id);
    } catch (caught) {
      setError(errorText(caught, "Could not withdraw the questions."));
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-1.5 text-sm">
      <p className="font-semibold text-foreground">Waiting for the client</p>
      <p className="text-muted-foreground">
        {request.askedBy} asked {formatPortalDateTime(request.askedAt)}
        {request.remindedAt ? ` · reminded ${formatPortalDateTime(request.remindedAt)}` : null}
        {` · link open until ${formatPortalDateTime(request.expiresAt)}`}
      </p>
      {request.fields.length ? <p className="text-foreground">Asked about {fieldList(request.fields)}</p> : null}
      {request.note ? <p className="whitespace-pre-wrap text-foreground">&ldquo;{request.note}&rdquo;</p> : null}
      <InlineError message={error} />
      <div><Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void withdraw()}>Withdraw questions</Button></div>
    </div>
  );
}

function AnsweredRequests({ requests }: { requests: PrismInquiryInfoRequest[] }) {
  if (requests.length === 0) return null;
  return (
    <ul className="grid gap-2 text-sm">
      {requests.map((request) => (
        <li key={request.id} className="grid gap-0.5">
          <p className="text-muted-foreground">
            Client answered {request.answeredAt ? formatPortalDateTime(request.answeredAt) : null}
            {request.fields.length ? ` · ${fieldList(request.fields)}` : null}
          </p>
          {request.answerMessage ? <p className="whitespace-pre-wrap text-foreground">&ldquo;{request.answerMessage}&rdquo;</p> : null}
        </li>
      ))}
    </ul>
  );
}

export function InquiryAskClientSection({
  inquiry,
  requests,
  onAsk,
  onCancel,
}: {
  inquiry: PrismInquiry;
  requests: PrismInquiryInfoRequest[];
  onAsk: (input: AskInquiryClientInput) => Promise<void>;
  onCancel: (requestId: string) => Promise<void>;
}) {
  const [asking, setAsking] = useState(false);
  const askable = canCorrectInquiry(inquiry);
  const open = openInquiryRequest(requests);
  const answered = answeredInquiryRequests(requests);
  if (!askable && answered.length === 0) return null;
  const canStart = askable && !open && !asking;
  return (
    <OverlaySection
      title="Ask the client"
      description={canStart ? "Send the client a link to fill in what is missing. Their answers update the inquiry and show under Corrections." : undefined}
      action={canStart ? <Button type="button" size="sm" variant="outline" onClick={() => setAsking(true)}>Ask the client</Button> : undefined}
    >
      {asking && !open ? <AskClientForm inquiry={inquiry} onAsk={onAsk} onDone={() => setAsking(false)} /> : null}
      {open ? <OpenRequest request={open} onCancel={onCancel} /> : null}
      <AnsweredRequests requests={answered} />
    </OverlaySection>
  );
}
