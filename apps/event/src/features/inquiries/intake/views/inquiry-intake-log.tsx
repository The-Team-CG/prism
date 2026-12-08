"use client";

import { useRef, useState } from "react";
import { useListFilter } from "@/features/pmcm-kit";

import { buildPublicInquiryLink, portalUrlFor, type PrismInquiry } from "@prism/types";
import { portalUrlsFromEnvironment } from "@/lib/portal-urls";
import {
  AWAITING_REVIEW,
  compareIntakeInquiries,
  initialLogForm,
  inquiryMatchesIntakeFilters,
  toLogInquiryInput,
  type LogInquiryOnBehalfInput,
} from "../model/inquiry-intake-rules";
import {
  InquiryDeclineDialog,
  InquiryDetailDrawer,
  InquiryIntakeFilters,
  InquiryIntakeHeader,
  InquiryIntakeList,
  InquiryLogOnBehalfForm,
} from "./inquiry-intake-sections";
import { Card } from "@prism/ui/components/card";
import { errorText } from "@prism/ui/error-text";

export type { LogInquiryOnBehalfInput };

export function InquiryIntakeLog({
  inquiries,
  onAccept,
  onPend,
  onDecline,
  onMerge,
  onLogOnBehalf,
  onDetailsChanged,
  reviewMeetingHref,
  busy,
}: {
  inquiries: PrismInquiry[];
  onAccept: (inquiry: PrismInquiry) => Promise<void>;
  onPend: (inquiry: PrismInquiry) => Promise<void>;
  onDecline: (inquiry: PrismInquiry, reason?: string, detail?: string) => Promise<void>;
  reviewMeetingHref?: (inquiryId: string) => string | null;
  onMerge: (primary: PrismInquiry, input: { sourceInquiryId: string; reason: string }) => Promise<void>;
  onLogOnBehalf: (input: LogInquiryOnBehalfInput) => Promise<void>;
  onDetailsChanged?: () => void;
  busy: boolean;
}) {
  const [query, setQuery] = useListFilter("q");
  const unreviewedCount = inquiries.filter((inquiry) => inquiry.status === "new").length;
  const [status, setStatus] = useListFilter("inquiryStatus", unreviewedCount > 0 ? AWAITING_REVIEW : "all");
  const [source, setSource] = useListFilter("inquirySource", "all");
  const [clientType, setClientType] = useListFilter("clientType", "all");
  const [dateRange, setDateRange] = useListFilter("dateRange", "all");
  const [openedId, setOpenedId] = useState<string | null>(null);
  const opened = inquiries.find((inquiry) => inquiry.id === openedId);
  const [declining, setDeclining] = useState<PrismInquiry | null>(null);
  const [declineReason, setDeclineReason] = useState("");
  const [declineDetail, setDeclineDetail] = useState("");
  const [loggingOnBehalf, setLoggingOnBehalf] = useState(false);
  const [logForm, setLogForm] = useState(initialLogForm);
  const [logPhase, setLogPhase] = useState<"idle" | "submitting" | "error">("idle");
  const [logError, setLogError] = useState<string | null>(null);
  const [copyLinkState, setCopyLinkState] = useState<"idle" | "copied" | "error">("idle");
  const todayIso = new Date().toISOString().slice(0, 10);
  const logFormFirstFieldRef = useRef<HTMLInputElement>(null);

  const clientTypes = Array.from(new Set(inquiries.map((inquiry) => inquiry.clientType).filter(Boolean))).sort();
  const filtered = inquiries
    .filter((inquiry) => inquiryMatchesIntakeFilters(inquiry, { query, status, source, clientType, dateRange }))
    .sort(compareIntakeInquiries);

  async function copyInquiryLink() {
    const origin = portalUrlFor("client", portalUrlsFromEnvironment());
    try {
      await navigator.clipboard.writeText(buildPublicInquiryLink(origin));
      setCopyLinkState("copied");
      window.setTimeout(() => setCopyLinkState("idle"), 2000);
    } catch {
      setCopyLinkState("error");
    }
  }

  async function confirmDecline() {
    if (!declining) return;
    await onDecline(declining, declineReason || undefined, declineReason === "Other" ? declineDetail.trim() : undefined);
    setDeclining(null);
    setDeclineReason("");
    setDeclineDetail("");
  }

  function closeLogForm() {
    setLoggingOnBehalf(false);
    setLogForm(initialLogForm);
    setLogPhase("idle");
    setLogError(null);
  }

  async function submitLogOnBehalf() {
    setLogPhase("submitting");
    setLogError(null);
    try {
      await onLogOnBehalf(toLogInquiryInput(logForm));
      closeLogForm();
    } catch (err) {
      setLogError(errorText(err, "Failed to log inquiry"));
      setLogPhase("error");
    }
  }

  return (
    <Card className="gap-0 block min-w-0 rounded-lg border border-border bg-card">
      <InquiryIntakeHeader
        unreviewedCount={unreviewedCount}
        onLog={() => setLoggingOnBehalf(true)}
        onCopyInquiryLink={() => void copyInquiryLink()}
        copyLinkState={copyLinkState}
      />
      <InquiryIntakeFilters
        query={query}
        status={status}
        source={source}
        clientType={clientType}
        dateRange={dateRange}
        clientTypes={clientTypes}
        onQuery={setQuery}
        onStatus={setStatus}
        onSource={setSource}
        onClientType={setClientType}
        onDateRange={setDateRange}
      />
      <InquiryIntakeList
        inquiries={filtered}
        hasInquiries={inquiries.length > 0}
        onOpen={(inquiry) => setOpenedId(inquiry.id)}
        onClearFilters={() => {
          setQuery("");
          setStatus("all");
          setSource("all");
          setClientType("all");
          setDateRange("all");
        }}
      />
      {opened && (
        <InquiryDetailDrawer
          inquiry={opened}
          busy={busy}
          onClose={() => setOpenedId(null)}
          onAccept={() => onAccept(opened)}
          onPend={() => onPend(opened)}
          onDecline={() => {
            setDeclining(opened);
            setOpenedId(null);
          }}
          allInquiries={inquiries}
          reviewMeetingHref={reviewMeetingHref}
          onDetailsChanged={onDetailsChanged}
          onMerge={async (primary, reason) => {
            await onMerge(primary, { sourceInquiryId: opened.id, reason });
            setOpenedId(null);
          }}
        />
      )}
      {declining && (
        <InquiryDeclineDialog
          clientName={declining.clientName}
          clientEmail={declining.email}
          declineReason={declineReason}
          declineDetail={declineDetail}
          busy={busy}
          onReason={setDeclineReason}
          onDetail={setDeclineDetail}
          onCancel={() => {
            setDeclining(null);
            setDeclineReason("");
            setDeclineDetail("");
          }}
          onConfirm={confirmDecline}
        />
      )}
      {loggingOnBehalf && (
        <InquiryLogOnBehalfForm
          logForm={logForm}
          setLogForm={setLogForm}
          logPhase={logPhase}
          logError={logError}
          todayIso={todayIso}
          firstFieldRef={logFormFirstFieldRef}
          onClose={closeLogForm}
          onSubmit={submitLogOnBehalf}
        />
      )}
    </Card>
  );
}
