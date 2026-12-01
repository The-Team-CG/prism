import { describe, expect, it } from "vitest";
import type { PrismAddendum, PrismPostEventAddendum } from "@prism/types";
import { clientAddenda } from "./client-addenda-rules";

function change(id: string, overrides: Partial<PrismAddendum>): PrismAddendum {
  return {
    id, eventId: "evt_1", versionNumber: 2, title: "Lighting", summary: "", status: "pending", documentId: "", documentState: "pending",
    signatureMethod: "scanned_document", comparison: { contract: [], quotes: [] }, financialDelta: 0, issuedAt: "2026-10-19T09:00:00.000Z",
    effectiveAt: null, withdrawnAt: null, withdrawalReason: null, plannedImpacts: null, conforme: null, ...overrides,
  };
}

const sent = (status: "awaiting_client" | "completed" | "withdrawn") => ({
  id: "acx_1", addendumId: "addendum_1", eventId: "evt_1", versionNumber: 2, document: { kind: "text" as const, text: "ADDENDUM" }, documentSha256: "a".repeat(64),
  status, createdAt: "2026-10-19T09:00:00.000Z", completedAt: null, signatures: [],
});

describe("client addenda rules", () => {
  it("asks the client to sign only what PMCM sent and is still waiting, across change and post-event addenda", () => {
    const postEvent = {
      id: "pea_1", eventId: "evt_1", versionNumber: 1, status: "awaiting_client", documentSha256: "b".repeat(64), statementId: null,
      createdAt: "2026-12-11T00:00:00.000Z", completedAt: null, signatures: [], document: {},
    } as unknown as PrismPostEventAddendum;
    const items = clientAddenda([
      change("waiting", { conforme: sent("awaiting_client") }),
      change("not-sent", {}),
      change("withdrawn", { status: "withdrawn", withdrawalReason: "Venue cannot take the rig", conforme: sent("withdrawn") }),
    ], [postEvent]);

    expect(items.map((item) => [item.id, item.awaitsClient])).toEqual([["pea_1", true], ["waiting", true], ["not-sent", false], ["withdrawn", false]]);
    expect(items.find((item) => item.id === "withdrawn")?.status).toBe("Withdrawn by PMCM: Venue cannot take the rig");
    expect(items.find((item) => item.id === "not-sent")?.status).toBe("PMCM is preparing it for your signature.");
  });
});
