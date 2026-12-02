/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const approve = vi.fn();
const pkg = (total: number, dinner: string) => ({ total, categories: [{ category: "Catering", subtotal: total, items: [{ description: dinner, quantity: 1 }] }] });

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("./proposal-review-items", () => ({ ProposalReviewItems: () => null }));
vi.mock("./client-presentation-meeting", () => ({ ClientPresentationMeeting: () => null }));
vi.mock("./client-venue-scouting", () => ({ ClientVenueScouting: () => null }));
vi.mock("../view-models/use-client-proposal-tab-view-model", () => ({
  useClientProposalTabViewModel: () => {
    const [option, setOption] = useState<"A" | "B" | null>(null);
    const [dialog, setDialog] = useState<"approve" | "revise" | null>(null);
    return {
      selectedEvent: { id: "evt_1", eventName: "Solaris Forum", clientName: "Ana", proposalClientStatus: "pending", clientPortalStatus: "limited", archived: false },
      proposal: { id: "p1", eventId: "evt_1", versionNumber: 1, title: "Solaris proposal", summary: "", revisionNote: "", issuedAt: "2026-11-24T02:00:00.000Z", packages: [pkg(956_000, "Plated dinner"), pkg(784_000, "Buffet")] },
      packageReady: true, isDecider: true, hasOptions: true, option, setOption, dialog, setDialog,
      canApprove: true, canRequestRevision: true, canConfirmApproval: option !== null, remainingRevisions: 3, reviewing: false,
      revisionNote: "", setRevisionNote: vi.fn(), revisionAreas: [], toggleRevisionArea: vi.fn(), approve, requestRevision: vi.fn(),
    };
  },
}));

import { ClientProposalTab } from "./client-proposal-tab";

afterEach(cleanup);

describe("ClientProposalTab", () => {
  it("asks for a package before approving, and approves the one picked", () => {
    render(<ClientProposalTab setTab={vi.fn()} />);

    expect((screen.getByRole("button", { name: "Pick an option to approve" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole("radio", { name: /Option B.*Buffet/ })).toBeTruthy();

    fireEvent.click(screen.getByRole("radio", { name: /Option B/ }));
    fireEvent.click(screen.getByRole("button", { name: "Approve Option B" }));
    expect(screen.getByRole("dialog", { name: "Approve Option B, ₱784,000?" })).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "Approve Option B" }).at(-1)!);
    expect(approve).toHaveBeenCalledTimes(1);
  });
});
