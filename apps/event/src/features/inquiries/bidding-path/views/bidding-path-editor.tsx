"use client";

import { useEffect, useState } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@prism/ui/components/select";
import { INQUIRY_BID_STATUSES, parseContract, setInquiryIntakePathSchema, type PrismInquiry } from "@prism/types";
import { biddingPathRepository } from "../data/bidding-path-repository";
import { portalHref } from "@prism/ui/portal-path";
import { errorText } from "@prism/ui/error-text";
import { RequirementMark } from "@prism/ui/components/field";
import { Checkbox } from "@prism/ui/components/checkbox";
import { DatePicker } from "@prism/ui/components/date-picker";

type BidStatus = (typeof INQUIRY_BID_STATUSES)[number];
const field = "mt-1 block w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm";

export function BiddingPathEditor({ inquiry }: { inquiry: PrismInquiry }) {
  const [bidding, setBidding] = useState(inquiry.intakePath === "bidding");
  const [status, setStatus] = useState<BidStatus>(inquiry.bidStatus ?? "preparing");
  const [dueAt, setDueAt] = useState(inquiry.bidDueAt?.slice(0, 10) ?? "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    setBidding(inquiry.intakePath === "bidding");
    setStatus(inquiry.bidStatus ?? "preparing");
    setDueAt(inquiry.bidDueAt?.slice(0, 10) ?? "");
  }, [inquiry.id, inquiry.intakePath, inquiry.bidStatus, inquiry.bidDueAt]);

  async function openWorkspace() {
    setBusy(true);
    setMessage(null);
    try {
      const { eventId } = await biddingPathRepository.workspace(inquiry.id);
      window.location.assign(portalHref(`/dashboard/events/${encodeURIComponent(eventId)}/overview`));
    } catch (caught) {
      setMessage(errorText(caught, "Could not open the bid workspace."));
      setBusy(false);
    }
  }

  async function save(nextBidding: boolean) {
    setBusy(true);
    setMessage(null);
    try {
      const input = nextBidding ? { intakePath: "bidding" as const, bidStatus: status, ...(dueAt ? { bidDueAt: dueAt } : {}) } : { intakePath: "standard" as const };
      const saved = await biddingPathRepository.set(inquiry.id, parseContract(setInquiryIntakePathSchema, input, "Inquiry path"));
      setBidding(saved.intakePath === "bidding");
      setMessage(saved.intakePath !== "bidding" ? "Standard inquiry path" : saved.bidStatus === "won" ? "Bid won: the inquiry is accepted and the conforme was sent" : `Bid ${saved.bidStatus}`);
    } catch (caught) {
      setMessage(errorText(caught, "Could not save the inquiry path."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2 py-3 text-xs">
      <label className="flex items-center gap-2 font-semibold text-foreground">
        <Checkbox checked={bidding} disabled={busy} onCheckedChange={(checked) => { setBidding(checked === true); if (checked !== true) void save(false); }} />
        Bidding path (pitch against other agencies)
      </label>
      {bidding ? (
        <div className="flex flex-wrap items-end gap-2">
          <div className="grid gap-1">
            <span>Bid status</span>
            <Select value={status} onValueChange={(value) => { const next = INQUIRY_BID_STATUSES.find((candidate) => candidate === value); if (next) setStatus(next); }}>
              <SelectTrigger aria-label="Bid status" className="w-full min-w-0">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {INQUIRY_BID_STATUSES.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <label><span>Bid due<RequirementMark requirement="required" /></span><DatePicker value={dueAt} onValueChange={setDueAt} className={field} /></label>
          <button type="button" disabled={busy} onClick={() => void save(true)} className="rounded-md border border-border px-3 py-1.5 font-semibold">{busy ? "Saving…" : "Save bid"}</button>
          {!inquiry.conformeSignedAt && inquiry.status !== "declined" ? (
            <button type="button" disabled={busy} onClick={() => void openWorkspace()} className="rounded-md bg-primary px-3 py-1.5 font-semibold text-primary-foreground">Open bid workspace</button>
          ) : null}
        </div>
      ) : null}
      {bidding ? <p className="text-muted-foreground">The bid workspace holds the TOR and bid documents, confidential supplier quotes and the cost estimate. Marking the bid won accepts the inquiry and sends the conforme; the workspace becomes the event when the client signs.</p> : null}
      {message ? <p role="status" className="text-muted-foreground">{message}</p> : null}
    </div>
  );
}
