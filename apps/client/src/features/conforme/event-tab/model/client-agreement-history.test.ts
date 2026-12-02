import { describe, expect, it } from "vitest";
import type { PrismConformeExecution } from "@prism/types";
import type { ClientAddendum } from "../../../client-dashboard/addenda/model/client-addenda-rules";
import { agreementHistory } from "./client-agreement-history";

const signature = (actorRole: string, signedAt: string) => ({ id: `${actorRole}-${signedAt}`, actorRole, actorName: actorRole, title: null, phone: null, companyAddress: null, mark: null, consentTextVersion: "v1", signedAt });

const execution = (status: PrismConformeExecution["status"]) => ({
  id: "cf_1", inquiryId: "inq_1", eventId: "evt_1", templateVersion: 1, documentSha256: "a".repeat(64), status,
  createdAt: "2026-11-18T01:00:00Z", completedAt: status === "completed" ? "2026-11-20T01:00:00Z" : null,
  signatures: [signature("pmcm", "2026-11-18T01:00:00Z")],
  document: { kind: "quotation", total: 1_400_000 },
}) as unknown as PrismConformeExecution;

const addendum = (overrides: Partial<ClientAddendum>): ClientAddendum => ({
  id: "add", kind: "change", versionNumber: 1, title: "LED wall upgrade", issuedAt: "2026-12-01T00:00:00Z",
  document: { kind: "addendum" } as ClientAddendum["document"], documentSha256: "b".repeat(64),
  signatures: [], awaitsClient: false, status: "", amount: 55_000, ...overrides,
});

describe("agreementHistory", () => {
  it("lists the conforme, then each addendum sent after it oldest first, leaving out ones PMCM has not sent or withdrew", () => {
    const lines = agreementHistory(execution("completed"), [
      addendum({ id: "add_3", versionNumber: 3, title: "50 more guests", issuedAt: "2027-01-03T00:00:00Z", awaitsClient: true, amount: 86_800 }),
      addendum({ id: "add_2", versionNumber: 2, title: "Withdrawn change", issuedAt: "2026-12-20T00:00:00Z" }),
      addendum({ id: "add_draft", versionNumber: 4, document: null, issuedAt: "2027-01-05T00:00:00Z" }),
      addendum({ id: "add_1", issuedAt: "2026-12-01T00:00:00Z", signatures: [signature("client", "2026-12-08T01:00:00Z")] }),
    ]);

    expect(lines.map((line) => [line.title, line.state, line.amount, line.addendumId])).toEqual([
      ["Conforme", "signed", "₱1,400,000", null],
      ["Addendum 1 · LED wall upgrade", "signed", "+₱55,000", "add_1"],
      ["Addendum 3 · 50 more guests", "waiting", "+₱86,800", "add_3"],
    ]);
  });

  it("marks a conforme PMCM sent but the client has not signed as waiting", () => {
    expect(agreementHistory(execution("awaiting_client"), [])).toEqual([expect.objectContaining({ title: "Conforme", state: "waiting", detail: "PMCM signed · waiting for you" })]);
  });
});
