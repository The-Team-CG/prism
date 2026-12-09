"use client";

import { useState, type ReactNode } from "react";
import { Mail, Phone, TriangleAlert } from "lucide-react";
import { INQUIRY_FIELD_LABELS, inquiryAskLines, type CorrectInquiryDetailInput, type InquiryCorrectableField, type PrismInquiry, type PrismInquiryDetailChange } from "@prism/types";
import { Button } from "@prism/ui/components/button";
import { formatPortalDate, formatPortalDateTime } from "@prism/ui/format-date";
import { OverlaySection } from "@prism/ui/overlay";
import { InquiryDetailCorrectionForm } from "@/features/inquiries/detail-corrections/views/inquiry-detail-correction-form";
import { canCorrectInquiry } from "@/features/inquiries/detail-corrections/model/inquiry-correction-rules";
import { inquiryChecks, inquiryClientNotes, inquiryOriginals, inquiryReplyBy, telHref } from "../model/inquiry-review-rules";

type Originals = Partial<Record<InquiryCorrectableField, string>>;

function shownValue(field: InquiryCorrectableField, value: string) {
  if (!value) return "not given";
  return field === "eventDate" ? formatPortalDate(value) : value;
}

function AskRow({ label, field, originals, children }: { label: string; field?: InquiryCorrectableField; originals: Originals; children: ReactNode }) {
  const original = field ? originals[field] : undefined;
  return (
    <div className="grid grid-cols-[8rem_minmax(0,1fr)] gap-3 py-1.5 text-sm max-sm:grid-cols-1 max-sm:gap-0.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words text-foreground">
        {children}
        {field && original !== undefined ? <span className="block text-xs text-muted-foreground">Client sent {shownValue(field, original)}</span> : null}
      </dd>
    </div>
  );
}

const ASK_FIELDS: Record<string, InquiryCorrectableField> = {
  Guests: "expectedGuests",
  Venue: "venueCity",
  Budget: "budgetRange",
};

export function InquiryReplyByLine({ inquiry }: { inquiry: PrismInquiry }) {
  if (inquiry.waitingForClientSince) return <p className="text-sm text-foreground">Waiting for the client since {formatPortalDateTime(inquiry.waitingForClientSince)}</p>;
  const replyBy = inquiryReplyBy(inquiry);
  if (!replyBy) return null;
  const when = formatPortalDateTime(replyBy.dueAt.toISOString());
  return (
    <p className={replyBy.overdue ? "text-sm font-semibold text-danger" : "text-sm text-foreground"}>
      {replyBy.overdue ? `Reply was due ${when}` : `Reply by ${when}`}
      <span className="font-normal text-muted-foreground"> · {replyBy.priority.toLowerCase()} request</span>
    </p>
  );
}

export function InquiryChecksList({ inquiry }: { inquiry: PrismInquiry }) {
  const checks = inquiryChecks(inquiry);
  if (checks.length === 0) return null;
  return (
    <section aria-label="Check before replying" className="grid gap-1.5 border-l-2 border-attention pl-3">
      {checks.map((check) => (
        <p key={check} className="flex items-start gap-2 text-sm text-foreground">
          <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-attention" />{check}
        </p>
      ))}
    </section>
  );
}

function setupLine(inquiry: PrismInquiry) {
  return [inquiry.seatingArrangement, inquiry.stagePosition ? `stage ${inquiry.stagePosition.toLowerCase()}` : null, inquiry.setupNotes].filter(Boolean).join(" · ");
}

export function InquiryAskSection({ inquiry, history }: { inquiry: PrismInquiry; history: PrismInquiryDetailChange[] }) {
  const originals = inquiryOriginals(history);
  const notes = inquiryClientNotes(inquiry.message ?? "");
  const setup = setupLine(inquiry);
  const flexibility = inquiry.dateFlexibility ? ` · ${inquiry.dateFlexibility.toLowerCase()}` : "";
  return (
    <OverlaySection title="The ask">
      <dl className="divide-y divide-border">
        <AskRow label="Event date" field="eventDate" originals={originals}>{formatPortalDate(inquiry.eventDate)}{flexibility}</AskRow>
        <AskRow label="Event type" field="eventType" originals={originals}>{inquiry.eventType || "Not given"}</AskRow>
        {inquiryAskLines(inquiry).filter((line) => line.label !== "Date flexibility").map((line) => (
          <AskRow key={line.label} label={line.label} field={ASK_FIELDS[line.label]} originals={originals}>{line.value}</AskRow>
        ))}
        {setup ? <AskRow label="Setup" originals={originals}>{setup}</AskRow> : null}
      </dl>
      <div>
        <p className="text-xs font-medium text-muted-foreground">In the client&apos;s words</p>
        <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-foreground">{notes || "No notes from the client."}</p>
      </div>
    </OverlaySection>
  );
}

export function InquiryContactSection({ inquiry, history }: { inquiry: PrismInquiry; history: PrismInquiryDetailChange[] }) {
  const originalPhone = inquiryOriginals(history).phone;
  return (
    <OverlaySection title="Contact">
      <div className="grid gap-1 text-sm">
        <p className="font-semibold text-foreground">{inquiry.clientName}{inquiry.companyName ? <span className="font-normal text-muted-foreground"> · {inquiry.companyName}</span> : null}</p>
        <p className="text-muted-foreground">{[inquiry.clientType, inquiry.email, inquiry.phone].filter(Boolean).join(" · ")}</p>
        {originalPhone !== undefined ? <p className="text-xs text-muted-foreground">Client sent phone {originalPhone || "not given"}</p> : null}
      </div>
      <div className="flex flex-wrap gap-2">
        {inquiry.phone ? (
          <Button asChild size="sm" variant="outline"><a href={telHref(inquiry.phone)}><Phone aria-hidden className="size-3.5" />Call {inquiry.clientName.split(" ")[0]}</a></Button>
        ) : null}
        <Button asChild size="sm" variant="outline"><a href={`mailto:${inquiry.email}?subject=${encodeURIComponent(`Your inquiry: ${inquiry.eventName}`)}`}><Mail aria-hidden className="size-3.5" />Email</a></Button>
      </div>
    </OverlaySection>
  );
}

export function InquiryCorrectionsSection({
  inquiry,
  history,
  onCorrect,
}: {
  inquiry: PrismInquiry;
  history: PrismInquiryDetailChange[];
  onCorrect: (input: CorrectInquiryDetailInput) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const correctable = canCorrectInquiry(inquiry);
  if (!correctable && history.length === 0) return null;
  return (
    <OverlaySection
      title="Corrections"
      description={correctable ? "Fix a detail the client confirmed with you. What they first sent stays on record." : undefined}
      action={correctable && !editing ? <Button type="button" size="sm" variant="outline" onClick={() => setEditing(true)}>Correct a detail</Button> : undefined}
    >
      {editing ? <InquiryDetailCorrectionForm inquiry={inquiry} onCorrect={onCorrect} onDone={() => setEditing(false)} /> : null}
      {history.length ? (
        <ul className="grid gap-1.5 text-xs text-muted-foreground">
          {history.map((change) => (
            <li key={change.id}>
              <span className="font-medium text-foreground">{INQUIRY_FIELD_LABELS[change.field]}</span> {shownValue(change.field, change.fromValue)} → {shownValue(change.field, change.toValue)} · {change.reason} · {change.changedBy}, {formatPortalDateTime(change.changedAt)}
            </li>
          ))}
        </ul>
      ) : null}
    </OverlaySection>
  );
}

export function InquiryMetaLine({ inquiry }: { inquiry: PrismInquiry }) {
  const statusUpdatedAt = inquiry.acceptedAt || inquiry.pendingAt || inquiry.declinedAt;
  const parts = [
    `Received ${formatPortalDateTime(inquiry.createdAt)}`,
    inquiry.source ? `via ${inquiry.source}${inquiry.channel ? ` (${inquiry.channel})` : ""}` : null,
    inquiry.loggedByName ? `logged by ${inquiry.loggedByName}` : null,
    statusUpdatedAt ? `status updated ${formatPortalDateTime(statusUpdatedAt)}` : null,
  ].filter(Boolean);
  return <p className="text-xs text-muted-foreground">{parts.join(" · ")}</p>;
}
