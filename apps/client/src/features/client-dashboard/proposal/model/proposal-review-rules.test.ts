import { describe, expect, it } from "vitest";
import type { PrismEvent } from "@prism/types";
import {
  canApproveProposal,
  canRequestProposalRevision,
  proposalOptionHighlights,
  remainingProposalRevisions,
  retainProposalDecisionKey,
} from "./proposal-review-rules";

const event = (overrides: Partial<PrismEvent> = {}): PrismEvent =>
  ({
    id: "evt_1",
    inquiryId: "inq_1",
    clientName: "Ayala",
    eventName: "Forum",
    eventDate: "2026-06-18",
    status: "planning",
    clientPortalStatus: "unlocked",
    readiness: "ready",
    archived: false,
    floorPlanStatus: "not_started",
    ...overrides,
  }) as PrismEvent;

describe("proposal-review-rules", () => {
  it("blocks approve after the primary contact already approved", () => {
    expect(canApproveProposal(event(), true, true)).toBe(true);
    expect(canApproveProposal(event({ proposalClientStatus: "approved" }), true, true)).toBe(false);
  });

  it("gives the decision only to the primary contact", () => {
    expect(canApproveProposal(event(), true, false)).toBe(false);
    expect(canRequestProposalRevision(event(), true, false)).toBe(false);
  });

  it("caps revisions at three", () => {
    expect(remainingProposalRevisions(event({ proposalRevisionCount: 2 }))).toBe(1);
    expect(canRequestProposalRevision(event({ proposalRevisionCount: 3 }), true, true)).toBe(false);
  });

  it("keeps the same key after a lost response, including equivalent trimmed notes", () => {
    const input = { eventId: 'event_1', proposalId: 'proposal_v1', action: 'request_revision' as const, revisionNote: ' Adjust scope ', revisionAreas: ['venue', 'budget'] as const };
    const pending = retainProposalDecisionKey(null, { ...input, revisionAreas: [...input.revisionAreas] }, () => 'first-key');
    const retry = retainProposalDecisionKey(pending, { ...input, revisionNote: 'Adjust scope', revisionAreas: ['budget', 'venue'] }, () => 'must-not-be-used');
    expect(retry.key).toBe('first-key');
    expect(retry.revisionNote).toBe('Adjust scope');
  });

  it.each([
    { eventId: 'event_2' }, { proposalId: 'proposal_v2' },
    { action: 'approve' as const }, { option: 'B' as const }, { revisionNote: 'Different decision' }, { revisionAreas: ['styling' as const] },
  ])("uses a new key for a different decision identity: %j", (change) => {
    const input = { eventId: 'event_1', proposalId: 'proposal_v1', action: 'request_revision' as const, revisionNote: 'Adjust scope', revisionAreas: ['venue' as const] };
    const pending = retainProposalDecisionKey(null, input, () => 'first-key');
    expect(retainProposalDecisionKey(pending, { ...input, ...change }, () => 'new-key').key).toBe('new-key');
  });

  it("denies client actions after locking or archive", () => {
    expect(canApproveProposal(event({ archived: true }), true, true)).toBe(false);
    expect(canRequestProposalRevision(event({ clientPortalStatus: 'locked' }), true, true)).toBe(false);
  });

  it("names what sets each option apart, from its largest categories first", () => {
    const pkg = (total: number, categories: Array<[string, number, string[]]>) => ({ total, categories: categories.map(([category, subtotal, items]) => ({ category, subtotal, items: items.map((description) => ({ description, quantity: 1 })) })) });
    const optionA = pkg(956_000, [["Lights", 195_000, ["Speakers", "LED wall"]], ["Catering", 471_000, ["Plated dinner"]], ["Registration", 45_000, ["QR check-in"]]]);
    const optionB = pkg(784_000, [["Lights", 160_000, ["Speakers", "Two LED screens"]], ["Catering", 386_000, ["Buffet"]], ["Registration", 37_000, ["QR check-in"]]]);
    expect(proposalOptionHighlights([optionA, optionB])).toEqual(["Plated dinner · LED wall", "Buffet · Two LED screens"]);
    expect(proposalOptionHighlights([optionA])).toEqual([""]);
  });
});
