import { describe, expect, it } from "vitest";
import type { PrismAddendum, PrismConformeExecution, PrismPostEventAddendum } from "@prism/types";
import { buildGeneratedDocuments, type GeneratedDocumentLinks } from "./generated-documents";

const links: GeneratedDocumentLinks = {
  conforme: () => "/conforme.pdf",
  addendum: (id) => `/addenda/${id}.pdf`,
  postEventAddendum: (id) => `/post-event/${id}.pdf`,
};

const signed = { status: "completed", createdAt: "2026-11-01T00:00:00Z", completedAt: "2026-11-02T00:00:00Z" } as const;
const waiting = { status: "awaiting_client", createdAt: "2026-11-20T00:00:00Z", completedAt: null } as const;

function addendum(id: string, versionNumber: number, conforme: Partial<NonNullable<PrismAddendum["conforme"]>> | null, status: PrismAddendum["status"] = "pending") {
  return { id, versionNumber, title: `Change ${versionNumber}`, status, conforme } as PrismAddendum;
}

describe("documents P.R.I.S.M. made for an event", () => {
  it("lists the conforme and every sent addendum newest first, with where each signing stands", () => {
    const documents = buildGeneratedDocuments({
      conforme: { id: "cx_1", ...signed } as PrismConformeExecution,
      addenda: [
        addendum("add_1", 1, { ...signed, completedAt: "2026-11-10T00:00:00Z" }, "effective"),
        addendum("add_2", 2, null),
        addendum("add_3", 3, { status: "withdrawn", createdAt: "2026-11-12T00:00:00Z", completedAt: null }, "withdrawn"),
      ],
      postEventAddenda: [
        { id: "pea_1", versionNumber: 1, ...waiting } as PrismPostEventAddendum,
        { id: "pea_0", versionNumber: 1, status: "withdrawn", createdAt: "2026-11-15T00:00:00Z", completedAt: null } as PrismPostEventAddendum,
      ],
    }, links);

    expect(documents.map((document) => [document.name, document.status.label, document.href])).toEqual([
      ["Post-event addendum 1.pdf", "Waiting for the client's signature", "/post-event/pea_1.pdf"],
      ["Change addendum 1.pdf", "Signed by PMCM and the client", "/addenda/add_1.pdf"],
      ["Conforme.pdf", "Signed by PMCM and the client", "/conforme.pdf"],
    ]);
  });

  it("lists nothing before PMCM prepares a conforme or sends an addendum", () => {
    expect(buildGeneratedDocuments({ conforme: null, addenda: [addendum("add_1", 1, null)], postEventAddenda: [] }, links)).toEqual([]);
  });
});
