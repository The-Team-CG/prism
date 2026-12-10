/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PortalQueryProvider } from "@prism/portal-query";
import { PmcmProposalIssuerPanel } from "./pmcm-proposal-issuer-panel";

const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
const repo = vi.hoisted(() => ({ latest: vi.fn(), draftSource: vi.fn(), openConversation: vi.fn(), createEstimate: vi.fn(), issue: vi.fn(), draftWording: vi.fn(), selectedQuoteLines: vi.fn(async (): Promise<unknown[]> => []), previousEstimates: vi.fn(async (): Promise<unknown[]> => []), downloadPdf: vi.fn(), canvaDesign: vi.fn() }));
vi.mock("../data/proposal-issuer-repository", () => ({ proposalIssuerRepository: repo }));
const canvaStatus = vi.hoisted(() => vi.fn());
vi.mock("@/features/event-settings/canva/data/canva-repository", async () => {
  const { defineResource } = await import("@prism/portal-query");
  return { canvaConnection: defineResource({ name: "test.canva-connection", fetch: () => canvaStatus() }), canvaRepository: {} };
});
const saveFile = vi.hoisted(() => vi.fn());
vi.mock("@prism/ui/save-file", () => ({ saveFile }));

const withPortalQuery = ({ children }: { children: ReactNode }) => <PortalQueryProvider actorKey="pmcm@test">{children}</PortalQueryProvider>;
const renderPanel = () => render(<PmcmProposalIssuerPanel eventId="evt_1" />, { wrapper: withPortalQuery });

afterEach(cleanup);

beforeEach(() => {
  repo.latest.mockResolvedValue({ proposal: null });
  repo.draftSource.mockResolvedValue({ draft: null });
  repo.createEstimate.mockResolvedValue({ id: "est_1" });
  repo.issue.mockResolvedValue({ versionNumber: 1 });
  canvaStatus.mockResolvedValue({ configured: true, connected: false, connectedAt: null, templates: { proposal: true, testimonial: false } });
});

const issued = { id: "p1", eventId: "evt_1", versionNumber: 1, title: "Gala package", summary: "", totalAmount: 100000, alternativeTotalAmount: null, revisionNote: "", issuedAt: "2026-11-20T00:00:00.000Z", clientStatus: "pending", decider: { name: "Ana", isYou: false }, packages: [], pdfObjectId: "obj_proposal_v1" };

describe("PmcmProposalIssuerPanel", () => {
  it("starts the next version from the last one, and previews it as the client reads it, without item prices", async () => {
    repo.latest.mockResolvedValue({ proposal: { id: "p2", eventId: "evt_1", versionNumber: 2, title: "Gala package", summary: "Executive Summary\nA warm evening.", totalAmount: 130000, alternativeTotalAmount: null, revisionNote: "", issuedAt: "2026-11-20T00:00:00.000Z", clientStatus: "revision_requested", decider: { name: "Ana", isYou: false }, packages: [] } });
    repo.draftSource.mockResolvedValue({ draft: {
      versionNumber: 2, title: "Gala package", summary: "Executive Summary\nA warm evening.", budgetAmount: 150000, notes: "Margin 15%", optionB: null, packageOverrideReason: null,
      lines: [{ category: "Venue", description: "Ballroom", quantity: 1, unitAmount: 100000 }, { category: "Styling", description: "Centerpieces", quantity: 20, unitAmount: 1500 }],
    } });
    renderPanel();

    expect(await screen.findByText("Starts from version 2. Change what the client asked for, then issue.")).toBeTruthy();
    expect((screen.getByLabelText("Line 2 description") as HTMLInputElement).value).toBe("Centerpieces");
    expect((screen.getByLabelText("Client budget (PHP)") as HTMLInputElement).value).toBe("150000");
    expect((screen.getByLabelText("Proposal title") as HTMLInputElement).value).toBe("Gala package");
    expect(within(screen.getByRole("list", { name: "Subtotals by category" })).getByText("₱30,000")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Preview as client" }));
    const preview = await screen.findByRole("article", { name: "Proposal" });
    expect(within(preview).getByRole("heading", { name: "Executive Summary" })).toBeTruthy();
    expect(within(preview).getByText("× 20")).toBeTruthy();
    expect(within(preview).getByText("₱130,000")).toBeTruthy();
    expect(within(preview).queryByText(/1,500/)).toBeNull();
  });

  it("downloads the issued version's PDF, and offers Canva only when Canva is connected", async () => {
    repo.latest.mockResolvedValue({ proposal: issued });
    const pdf = { blob: new Blob(["%PDF-"]), fileName: "proposal-v1.pdf", contentType: "application/pdf" };
    repo.downloadPdf.mockResolvedValue(pdf);
    const { unmount } = renderPanel();

    fireEvent.click(await screen.findByRole("button", { name: "Download PDF" }));
    await waitFor(() => expect(saveFile).toHaveBeenCalledWith(pdf));
    expect(repo.downloadPdf).toHaveBeenCalledWith("obj_proposal_v1");
    expect(screen.queryByRole("button", { name: "Open in Canva" })).toBeNull();
    unmount();

    canvaStatus.mockResolvedValue({ configured: true, connected: true, connectedAt: "2026-11-01T00:00:00.000Z", templates: { proposal: true, testimonial: false } });
    renderPanel();
    expect(await screen.findByRole("button", { name: "Open in Canva" })).toBeTruthy();
  });

  it("opens the event's proposal conversation with the client in Messages", async () => {
    repo.latest.mockResolvedValue({ proposal: issued });
    repo.openConversation.mockResolvedValue({ threadId: "thread_proposal" });
    renderPanel();

    fireEvent.click(await screen.findByRole("button", { name: "Message the client" }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith(expect.stringMatching(/messages.*thread_proposal/)));
    expect(repo.openConversation).toHaveBeenCalledWith("evt_1");
  });

  it("consolidates selected supplier quotes and a returning client's previous estimate into the lines", async () => {
    repo.selectedQuoteLines.mockResolvedValue([{ category: "Production", description: "SoundLine quote", quantity: 1, unitAmount: 85000 }]);
    repo.previousEstimates.mockResolvedValue([{ eventId: "evt_0", eventName: "Gala 2025", eventDate: "2025-12-01", totalAmount: 120000, lines: [{ category: "Venue", description: "Ballroom", quantity: 1, unitAmount: 120000 }] }]);
    renderPanel();
    await screen.findByText("No proposal has been issued for this event yet.");

    fireEvent.click(screen.getByRole("button", { name: "Add selected supplier quotes" }));
    await waitFor(() => expect((screen.getByLabelText("Line 1 description") as HTMLInputElement).value).toBe("SoundLine quote"));
    expect(screen.queryByLabelText("Line 2 description")).toBeNull();

    fireEvent.click(await screen.findByRole("button", { name: "Use these lines" }));
    expect((screen.getByLabelText("Line 2 description") as HTMLInputElement).value).toBe("Ballroom");
  });

  it("does not issue the immutable version until the PMCM user confirms it", async () => {
    renderPanel();
    await screen.findByText("No proposal has been issued for this event yet.");

    expect((screen.getByLabelText("Client budget (PHP)") as HTMLInputElement).value).toBe("");
    expect((screen.getByLabelText("Proposal title") as HTMLInputElement).value).toBe("");
    fireEvent.change(screen.getByLabelText("Client budget (PHP)"), { target: { value: "500,000" } });
    expect(screen.getByText("Budget ₱500,000")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Line 1 category"), { target: { value: "Venue" } });
    fireEvent.change(screen.getByLabelText("Line 1 description"), { target: { value: "Event delivery" } });
    fireEvent.change(screen.getByLabelText("Line 1 unit amount in PHP"), { target: { value: "500000" } });
    fireEvent.change(screen.getByLabelText("Proposal title"), { target: { value: "Venue package" } });

    fireEvent.click(screen.getByRole("button", { name: "Issue to client" }));
    expect(repo.createEstimate).not.toHaveBeenCalled();

    const confirm = screen.getByRole("region", { name: "Confirm issue" });
    expect(within(confirm).getByText("Issue version 1 to the client?")).toBeTruthy();
    expect(within(confirm).getByText(/₱500,000/)).toBeTruthy();

    fireEvent.click(within(confirm).getByRole("button", { name: "Confirm and issue" }));
    await waitFor(() => expect(repo.issue).toHaveBeenCalledTimes(1));
    expect(repo.createEstimate).toHaveBeenCalledTimes(1);
  });

  it("fills the wording from the estimate for PMCM to edit and issues nothing", async () => {
    repo.draftWording.mockResolvedValue({
      draft: { title: "Garden gala package", summary: "A warm summary.", revisionNote: "", highlights: [], sections: { executiveSummary: "A garden gala.", eventConcept: "An evening outdoors.", servicePackageSummary: "Venue.", investmentSummary: "PHP 300,000.", paymentSchedule: "Downpayment 50%; balance 50%." } },
      requestId: "req_1",
      modelVersion: "claude-sonnet-5-5",
    });
    renderPanel();
    await screen.findByText("No proposal has been issued for this event yet.");

    fireEvent.change(screen.getByLabelText("Client budget (PHP)"), { target: { value: "500,000" } });
    fireEvent.change(screen.getByLabelText("Line 1 category"), { target: { value: "Venue" } });
    fireEvent.change(screen.getByLabelText("Line 1 description"), { target: { value: "Garden venue" } });
    fireEvent.change(screen.getByLabelText("Line 1 unit amount in PHP"), { target: { value: "300000" } });
    fireEvent.click(screen.getByRole("button", { name: "Draft wording with AI" }));

    await waitFor(() => expect((screen.getByLabelText("Proposal title") as HTMLInputElement).value).toBe("Garden gala package"));
    expect(repo.draftWording).toHaveBeenCalledWith({
      eventId: "evt_1",
      budgetAmount: 500000,
      notes: "",
      lines: [{ category: "Venue", description: "Garden venue", quantity: 1, unitAmount: 300000 }],
      paymentSchedule: [{ label: "Downpayment", percentage: 50 }, { label: "Balance before the event", percentage: 50 }],
    });
    expect((screen.getByLabelText(/What the client sees/) as HTMLTextAreaElement).value).toMatch(/^Executive Summary\nA garden gala\.\n\nEvent Concept\n/);
    expect(screen.getByText("Draft wording added. Review and edit it before you issue.")).toBeTruthy();
    expect(repo.createEstimate).not.toHaveBeenCalled();
    expect(repo.issue).not.toHaveBeenCalled();
  });

  it("restores the wording PMCM had typed when the AI draft is undone", async () => {
    repo.draftWording.mockResolvedValue({
      draft: { title: "AI title", summary: "AI summary", revisionNote: "", highlights: [], sections: { executiveSummary: "A garden gala.", eventConcept: "An evening outdoors.", servicePackageSummary: "Venue.", investmentSummary: "PHP 300,000.", paymentSchedule: "Downpayment 50%; balance 50%." } },
      requestId: "req_1",
      modelVersion: "claude-sonnet-5-5",
    });
    renderPanel();
    await screen.findByText("No proposal has been issued for this event yet.");
    fireEvent.change(screen.getByLabelText("Client budget (PHP)"), { target: { value: "500,000" } });
    fireEvent.change(screen.getByLabelText("Line 1 category"), { target: { value: "Venue" } });
    fireEvent.change(screen.getByLabelText("Line 1 description"), { target: { value: "Garden venue" } });
    fireEvent.change(screen.getByLabelText("Line 1 unit amount in PHP"), { target: { value: "300000" } });
    fireEvent.change(screen.getByLabelText("Proposal title"), { target: { value: "My own title" } });

    fireEvent.click(screen.getByRole("button", { name: "Draft wording with AI" }));
    await waitFor(() => expect((screen.getByLabelText("Proposal title") as HTMLInputElement).value).toBe("AI title"));

    fireEvent.click(screen.getByRole("button", { name: "Undo AI draft" }));
    expect((screen.getByLabelText("Proposal title") as HTMLInputElement).value).toBe("My own title");
    expect(screen.queryByRole("button", { name: "Undo AI draft" })).toBeNull();
  });

  it("shows the server's reason when drafting is unavailable and keeps typed text", async () => {
    repo.draftWording.mockRejectedValue(new Error("AI drafting is not available: no AI provider is configured."));
    renderPanel();
    await screen.findByText("No proposal has been issued for this event yet.");

    fireEvent.change(screen.getByLabelText("Client budget (PHP)"), { target: { value: "500,000" } });
    fireEvent.change(screen.getByLabelText("Line 1 category"), { target: { value: "Venue" } });
    fireEvent.change(screen.getByLabelText("Line 1 description"), { target: { value: "Garden venue" } });
    fireEvent.change(screen.getByLabelText("Line 1 unit amount in PHP"), { target: { value: "300000" } });
    fireEvent.change(screen.getByLabelText("Proposal title"), { target: { value: "My own title" } });
    fireEvent.click(screen.getByRole("button", { name: "Draft wording with AI" }));

    expect((await screen.findByRole("alert")).textContent).toContain("no AI provider is configured");
    expect((screen.getByLabelText("Proposal title") as HTMLInputElement).value).toBe("My own title");
  });
});
