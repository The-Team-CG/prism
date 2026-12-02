import type { PrismSupplierReadinessItem } from "@prism/types";
import { daysUntil, manilaCalendarKey, manilaDateKey } from "@prism/ui/format-date";
import { isRequestClosed, quoteWindow } from "./supplier-workspace-rules";
import type { PrismSupplierQuote, PrismSupplierQuoteRequest } from "./supplier-workspace-types";

export type RequestStage = "to-quote" | "sent" | "closed";

export type DeadlineTone = "overdue" | "soon" | "later";

const SOON_DAYS = 3;

export type RequestCardFacts = {
  request: PrismSupplierQuoteRequest;
  quote: PrismSupplierQuote | undefined;
  stage: RequestStage;
  eventName: string;
  eventDate: string | null;
  eventType: string | null;
  coverObjectId: string | null;
  deadline: { label: string; tone: DeadlineTone; days: number } | null;
  status: { owner: string; title: string };
  action: "Prepare quote" | "Revise quote" | "Update quote" | "View quote" | "View request";
  canRevise: boolean;
  asked: boolean;
};

const dayWord = (days: number) => (days === 1 ? "1 day" : `${days} days`);

function daysToDeadline(dueDate: string | null | undefined, now: Date): number | null {
  return dueDate ? daysUntil(manilaCalendarKey(dueDate), manilaDateKey(now)) : null;
}

function deadline(dueDate: string | null | undefined, stage: RequestStage, now: Date): RequestCardFacts["deadline"] {
  if (stage === "closed" || !dueDate) return null;
  const days = daysToDeadline(dueDate, now);
  if (days === null) return null;
  if (days < 0) return { label: `Overdue ${dayWord(-days)}`, tone: "overdue", days };
  if (days === 0) return { label: "Due today", tone: "soon", days };
  return { label: `Due in ${dayWord(days)}`, tone: days <= SOON_DAYS ? "soon" : "later", days };
}

function closedTitle(request: PrismSupplierQuoteRequest, quote: PrismSupplierQuote | undefined) {
  if (quote?.status === "not_selected") return "Not selected";
  if (request.status === "expired") return quote ? "Deadline passed" : "Deadline passed without a quote";
  return "Request closed";
}

function requestStage(closed: boolean, asked: boolean, quote: PrismSupplierQuote | undefined): RequestStage {
  if (closed) return "closed";
  return asked || !quote ? "to-quote" : "sent";
}

function countdownTo(request: PrismSupplierQuoteRequest, quote: PrismSupplierQuote | undefined, asked: boolean, window: ReturnType<typeof quoteWindow>) {
  if (asked) return request.revisionDueAt;
  return quote && window === "closed" ? null : request.dueDate;
}

function cardEventName(request: PrismSupplierQuoteRequest, readiness: PrismSupplierReadinessItem | undefined): string {
  return readiness?.eventName || (request.confidentialBid ? "Confidential event" : "Event details pending");
}

export function requestCardFacts(
  request: PrismSupplierQuoteRequest,
  quote: PrismSupplierQuote | undefined,
  readiness: PrismSupplierReadinessItem | undefined,
  now = new Date(),
): RequestCardFacts {
  const closed = isRequestClosed(request, quote);
  const window = quoteWindow(request, quote, now);
  const asked = !closed && window === "asked";
  const stage = requestStage(closed, asked, quote);
  const canRevise = Boolean(quote) && window !== "closed";
  const dueDate = countdownTo(request, quote, asked, window);
  return {
    request,
    quote,
    stage,
    eventName: cardEventName(request, readiness),
    eventDate: readiness?.eventDate ?? null,
    eventType: readiness?.eventType ?? null,
    coverObjectId: readiness?.coverObjectId ?? null,
    deadline: deadline(dueDate, stage, now),
    canRevise,
    asked,
    ...stageCopy(stage, canRevise, asked, request, quote),
  };
}

function stageCopy(stage: RequestStage, canRevise: boolean, asked: boolean, request: PrismSupplierQuoteRequest, quote: PrismSupplierQuote | undefined): Pick<RequestCardFacts, "status" | "action"> {
  if (asked) return { status: { owner: "PMCM asked for a revised quote", title: "Send your revision" }, action: "Revise quote" };
  if (stage === "to-quote") return { status: { owner: "Your next step", title: "Not quoted yet" }, action: "Prepare quote" };
  if (stage === "sent") {
    return {
      status: { owner: "Sent · waiting for PMCM", title: canRevise ? "You can update it until the deadline" : "PMCM is comparing quotes" },
      action: canRevise ? "Update quote" : "View quote",
    };
  }
  return { status: { owner: "Closed", title: closedTitle(request, quote) }, action: quote ? "View quote" : "View request" };
}

const dueOf = (card: RequestCardFacts) => (card.asked ? card.request.revisionDueAt : card.request.dueDate) ?? "9999";

export function orderRequestCards(cards: RequestCardFacts[]): Record<RequestStage, RequestCardFacts[]> {
  const byDue = (a: RequestCardFacts, b: RequestCardFacts) => dueOf(a).localeCompare(dueOf(b));
  return {
    "to-quote": cards.filter((card) => card.stage === "to-quote").sort(byDue),
    sent: cards.filter((card) => card.stage === "sent").sort(byDue),
    closed: cards.filter((card) => card.stage === "closed").sort((a, b) => byDue(b, a)),
  };
}

export const COMMON_PAYMENT_TERMS = [
  "50% upon confirmation; balance after the event",
  "50% deposit; balance on the event day",
  "Full payment after the event",
] as const;
