"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { LoadingState } from "@prism/ui/components/loading-state";
import { formatPortalDate } from "@prism/ui/format-date";
import { cn } from "@/app/components/ui/utils";
import type { ClientInquiryStatus } from "../model/client-inquiry-status";
import { useClientInquiriesViewModel } from "../view-models/use-client-inquiries-view-model";
import { InlineError } from "@prism/ui/components/error-state";

const TONE_DOT: Record<ClientInquiryStatus["tone"], string> = {
  waiting: "bg-attention",
  accepted: "bg-success",
  closed: "bg-muted-foreground/50",
};

export function ClientInquiriesList() {
  const { rows, loading, loadError } = useClientInquiriesViewModel();
  return (
    <section aria-label="Your requests" className="rounded-xl border border-border bg-card p-4 shadow-xs sm:p-5">
      <h2 className="mb-2 flex items-baseline gap-2 text-base font-semibold text-foreground">
        Your requests{rows.length ? <span className="text-sm font-normal tabular-nums text-muted-foreground">{rows.length}</span> : null}
      </h2>
      {loading ? <LoadingState label="Loading your requests…" shape="list" rows={3} /> : null}
      <InlineError message={loadError} />
      {!loading && !loadError && !rows.length ? (
        <p className="py-2 text-sm text-muted-foreground">No requests yet. Requests you send to PMCM, here or from the inquiry page, are listed here with PMCM&apos;s answer.</p>
      ) : null}
      {rows.length ? (
        <ul className="divide-y divide-border">
          {rows.map(({ inquiry, status }) => {
            const body = (
              <>
                <span aria-hidden className={cn("mt-1.5 size-2 shrink-0 rounded-full", TONE_DOT[status.tone])} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-foreground">{inquiry.eventName}</span>
                  <span className="block text-xs text-muted-foreground">
                    Event on {formatPortalDate(inquiry.eventDate)} · sent {formatPortalDate(inquiry.sentAt)}
                  </span>
                  <span className="mt-1 block text-xs text-muted-foreground">{status.detail}</span>
                </span>
                <span className="shrink-0 text-xs font-semibold text-foreground">{status.label}</span>
                {status.eventHref ? <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" /> : null}
              </>
            );
            return (
              <li key={inquiry.id}>
                {status.eventHref ? (
                  <Link href={status.eventHref} className="flex items-start gap-3 rounded-lg px-2 py-3 hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{body}</Link>
                ) : (
                  <div className="flex items-start gap-3 px-2 py-3">{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
