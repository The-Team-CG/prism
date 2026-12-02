/** @vitest-environment jsdom */
import type { ReactElement } from "react";
import { cleanup, fireEvent, render as renderPlain, screen, within } from "@testing-library/react";
import { PortalQueryProvider } from "@prism/portal-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RequestsPage } from "./requests-page";

const render = (ui: ReactElement) => renderPlain(<PortalQueryProvider actorKey="ops@xperto.test">{ui}</PortalQueryProvider>);

const request = (id: string, over: Record<string, unknown> = {}) => ({
  id, eventId: `evt_${id}`, supplierName: "XPERTO", category: "Digital Registration", message: `Brief for ${id}`,
  confidentialBid: false, status: "submitted", createdAt: "2026-11-01T00:00:00.000Z", dueDate: "2026-11-28T09:00:00.000Z", ...over,
});
const quote = (requestId: string, over: Record<string, unknown> = {}) => ({
  id: `q_${requestId}`, eventId: `evt_${requestId}`, requestId, supplierName: "XPERTO", category: "Digital Registration", amount: 420000, inclusions: [],
  paymentTerms: "50% deposit; balance after event", notes: "", outsideAcceptableRange: false, status: "submitted", revisionNumber: 1, createdAt: "2026-11-10T00:00:00.000Z", ...over,
});

const onSubmitQuote = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
const onUpdateForm = vi.fn();

function renderPage() {
  const quotes = [quote("sent"), quote("lost", { status: "not_selected" })];
  const workspace = {
    supplier: { id: "sup" },
    quoteRequests: [request("open"), request("sent"), request("lost", { status: "closed" })],
    supplierQuotes: quotes,
  };
  const board = { items: [
    { requestId: "open", eventId: "evt_open", eventName: "Harbor Bank Product Launch", eventDate: "2027-06-03", quoteStatus: "sent" },
    { requestId: "sent", eventId: "evt_sent", eventName: "UAT Operations Supplier Booking", eventDate: "2026-12-18", quoteStatus: "sent" },
  ] };
  return render(
    <RequestsPage
      workspace={workspace as never}
      quoteByRequest={new Map(quotes.map((item) => [item.requestId, item])) as never}
      readinessBoard={board as never}
      forms={{}}
      busy={null}
      onUpdateForm={onUpdateForm}
      onSubmitQuote={onSubmitQuote as never}
    />,
  );
}

beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-11-20T04:00:00.000Z")); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.clearAllMocks(); window.history.replaceState(null, "", "/"); });

describe("supplier requests and quotes", () => {
  it("leads with what PMCM picked, then one list filtered to what needs a quote, what is with PMCM, and what PMCM decided", () => {
    renderPage();
    expect(screen.getByText("Selected by PMCM").nextElementSibling?.textContent).toBe("0 of 2 0%");
    const panel = () => screen.getByRole("tabpanel");
    expect(screen.getByRole("tab", { name: "To quote 1" }).getAttribute("aria-selected")).toBe("true");
    expect(within(panel()).getByText("Harbor Bank Product Launch")).toBeTruthy();
    expect(within(panel()).getByText("Due in 8 days")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "With PMCM 1" }));
    expect(within(panel()).getByText("Version 1 sent · ₱420,000")).toBeTruthy();
    expect(within(panel()).getByRole("button", { name: "Update quote" })).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "Decided 1" }));
    expect(within(panel()).getByText(/^Not selected ·/)).toBeTruthy();
    fireEvent.click(within(panel()).getByRole("button", { name: "View quote" }));
    expect(screen.getByRole("dialog", { name: "Digital Registration" })).toBeTruthy();
  });

  it("opens the request's brief and quote form full screen, fills common terms in one tap, and sends the quote", () => {
    renderPage();
    fireEvent.click(within(screen.getByRole("tabpanel")).getByRole("button", { name: "Prepare quote" }));
    const panel = screen.getByRole("dialog", { name: /quote$/ });
    expect(within(panel).getByText(/Harbor Bank Product Launch/)).toBeTruthy();
    expect(within(panel).getByText("Brief for open")).toBeTruthy();
    // The deadline rule is said before anything is sent: free until the deadline, then only when PMCM asks.
    expect(within(panel).getByRole("note").textContent).toBe("You can update your quote until the deadline. After it, your latest version stands unless PMCM asks you to revise it.");
    expect(window.location.hash).toBe("#supplier-work-open");
    fireEvent.click(within(panel).getByRole("button", { name: "Full payment after the event" }));
    expect(onUpdateForm).toHaveBeenCalledWith("open", { paymentTerms: "Full payment after the event" });
    // The form's values live in the workspace view model (mocked here), so submit the form rather than fill it.
    fireEvent.submit(within(panel).getByRole("button", { name: "Send quote to PMCM" }).closest("form")!);
    expect(onSubmitQuote).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ id: "open" }));
  });

  it("opens the request a work link names, as the Today page sends", () => {
    window.history.replaceState(null, "", "/dashboard/requests#supplier-work-sent");
    renderPage();
    const panel = screen.getByRole("dialog", { name: /quote$/ });
    expect(within(panel).getByText(/UAT Operations Supplier Booking/)).toBeTruthy();
    expect(within(panel).getByRole("button", { name: "Send version 2" })).toBeTruthy();
  });
});
