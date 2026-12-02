import { describe, expect, it } from "vitest";
import { fileExpiry, fileKind, formatFileSize } from "@prism/ui/file-library";
import type { PrismDocument, PrismFileRequirementItem, PrismStoredObject } from "@prism/types";
import {
  CLIENT_ARCHIVE_WARNING_BYTES,
  buildClientFileLibrary,
  clientArchiveEntries,
  clientArchiveTotalBytes,
  clientFileFilterForView,
  countClientFiles,
  filterClientLibrary,
  isNewClientFile,
  clientAccountFiles,
  clientFilesFromPmcm,
  sortClientLibrary,
} from "./client-file-library";

const doc = (id: string, type: string, fileName = `${id}.pdf`, uploadedAt = "2026-10-28T12:00:00Z"): PrismDocument =>
  ({ id, eventId: "event-a", type, fileName, status: "approved", uploadedAt });
const object = (id: string, patch: Partial<PrismStoredObject> = {}) =>
  ({ id, originalFileName: `${id}.pdf`, usage: "client_document", ownerRecordType: "event", uploaderActorRole: "client", lifecycleState: "stored", storedAt: "2026-11-01T00:00:00Z", createdAt: "2026-11-01T00:00:00Z", ...patch }) as PrismStoredObject;
const requirement = (key: string, patch: Partial<PrismFileRequirementItem> = {}) =>
  ({ key, label: key, ownerRole: "client", origin: "custom", status: "submitted", required: true, overdue: false, ...patch }) as PrismFileRequirementItem;

describe("client file library", () => {
  it("files each record on its shelf and opens named routes on that shelf", () => {
    const files = buildClientFileLibrary([], [doc("permit", "venue_permit"), doc("conforme", "signed_conforme"), doc("statement", "billing_statement"), doc("plan", "other", "main-hall-layout.pdf")], []);
    const counts = countClientFiles(files);

    expect(filterClientLibrary(files, "files-contracts", "").map((file) => file.id)).toEqual(["conforme"]);
    expect(filterClientLibrary(files, "files-invoices-receipts", "").map((file) => file.id)).toEqual(["statement"]);
    expect(filterClientLibrary(files, "files-event-layouts", "").map((file) => file.id)).toEqual(["plan"]);
    expect(counts).toMatchObject({ all: 4, "files-quotations": 0, other: 1 });
    expect(clientFileFilterForView("files-quotations")).toBe("files-quotations");
    expect(clientFileFilterForView("files-all")).toBe("all");
  });

  it("shelves a stored file by what it belongs to when its name says nothing, such as a numbered statement", () => {
    const files = buildClientFileLibrary([
      object("SHW-019", { usage: "event_deliverable", ownerRecordType: "billing_statement", uploaderActorRole: "pmcm-admin" }),
      object("proposal-v1", { usage: "event_deliverable", ownerRecordType: "proposal_version", uploaderActorRole: "pmcm-admin" }),
    ], [], []);
    expect(files.map((file) => [file.name, file.category])).toEqual(expect.arrayContaining([["SHW-019.pdf", "files-invoices-receipts"], ["proposal-v1.pdf", "files-quotations"]]));
  });

  it("shows who added each upload and the review state of the requirement it was sent for", () => {
    const files = buildClientFileLibrary(
      [
        object("obj_permit", { originalFileName: "permit.pdf" }),
        object("obj_rejected", { originalFileName: "insurance.pdf", declaredByteSize: 2_500_000 }),
        object("obj_shared", { originalFileName: "Run-of-show.pdf", usage: "event_deliverable", uploaderActorRole: "pmcm-admin" }),
        object("obj_gone", { lifecycleState: "deleted" }),
      ],
      [],
      [
        requirement("Venue permit", { uploadedObjectId: "obj_permit" }),
        requirement("Insurance", {
          uploadedObjectId: "obj_rejected",
          status: "missing",
          validationStatus: "rejected",
          reviewReason: "Policy has expired",
          versions: [{ documentId: "d2", objectId: "obj_rejected", fileName: "insurance.pdf", uploadedAt: "2026-11-02T00:00:00Z", status: "rejected" }],
        }),
      ],
    );
    const byId = new Map(files.map((file) => [file.id, file]));

    expect(byId.has("obj_gone")).toBe(false);
    expect(byId.get("obj_permit")).toMatchObject({ addedBy: "You", status: "In review", requirementLabel: "Venue permit", objectId: "obj_permit" });
    expect(byId.get("obj_rejected")).toMatchObject({ status: "Not accepted", tone: "urgent", reviewReason: "Policy has expired", replaceable: true, requirementKey: "Insurance" });
    expect(byId.get("obj_rejected")?.versions).toHaveLength(1);
    expect(formatFileSize(byId.get("obj_rejected")?.size)).toBe("2.4 MB");
    expect(byId.get("obj_permit")).not.toHaveProperty("reviewReason", expect.anything());
    expect(byId.get("obj_shared")).toMatchObject({ addedBy: "PMCM", status: "Shared with you" });
  });

  it("lists a PMCM record once when its file is also stored, keeps newest first, and searches by name or requirement", () => {
    const files = buildClientFileLibrary(
      [
        object("obj_conforme", { originalFileName: "Signed-Conforme.pdf", usage: "signed_conforme", storedAt: "2026-10-01T00:00:00Z" }),
        object("obj_proposal", { originalFileName: "proposal-v3.pdf", usage: "event_deliverable", uploaderActorRole: "pmcm-admin", storedAt: "2026-09-01T00:00:00Z" }),
      ],
      [
        doc("doc_conforme", "signed_conforme", "signed-conforme.pdf"),
        doc("doc_statement", "billing_statement", "statement.pdf", "2026-11-05T00:00:00Z"),
        // An issued proposal names its record after the package and its PDF after the version.
        { ...doc("doc_proposal", "proposal", "Proposal v3 - Garden package.pdf"), generatedFileName: "proposal-v3.pdf" },
      ],
      [requirement("Guest list", { uploadedObjectId: "obj_conforme" })],
    );

    expect(files.map((file) => file.id)).toEqual(["doc_statement", "obj_conforme", "obj_proposal"]);
    // The proposal shows under its record's name and downloads its stored PDF.
    expect(files[2]).toMatchObject({ name: "Proposal v3 - Garden package.pdf", objectId: "obj_proposal" });
    expect(files[2].category).toBe("files-quotations");
    expect(files[1].category).toBe("files-contracts");
    expect(filterClientLibrary(files, "all", "guest").map((file) => file.id)).toEqual(["obj_conforme"]);
  });

  it("tells file types apart for icons and preview, and sorts by name or date", () => {
    expect([fileKind("plan.PDF"), fileKind("photo", "image/jpeg"), fileKind("guests.xlsx"), fileKind("brief.docx"), fileKind("walkthrough.mov"), fileKind("archive.zip")])
      .toEqual(["pdf", "image", "sheet", "document", "video", "other"]);

    const files = buildClientFileLibrary([], [doc("b", "other", "file-10.pdf", "2026-10-01T00:00:00Z"), doc("a", "other", "file-9.pdf", "2026-10-02T00:00:00Z")], []);
    expect(sortClientLibrary(files, { key: "name", direction: "asc" }).map((file) => file.name)).toEqual(["file-9.pdf", "file-10.pdf"]);
    expect(sortClientLibrary(files, { key: "date", direction: "asc" }).map((file) => file.id)).toEqual(["b", "a"]);
  });

  it("marks only what someone else added since the previous visit, and nothing on a first visit", () => {
    const shared = { addedBy: "PMCM", addedAt: "2026-11-10T00:00:00Z" };
    expect(isNewClientFile(shared, "2026-11-09T00:00:00.000Z")).toBe(true);
    expect(isNewClientFile(shared, "2026-11-11T00:00:00.000Z")).toBe(false);
    expect(isNewClientFile({ ...shared, addedBy: "You" }, "2026-11-09T00:00:00.000Z")).toBe(false);
    expect(isNewClientFile(shared, null)).toBe(false);
  });

  it("names each account-wide result's event, newest first, and files downloads under their shelf", () => {
    const results = clientAccountFiles(
      [
        object("o1", { eventId: "a", originalFileName: "Venue-Permit.pdf", storedAt: "2026-10-01T00:00:00Z" }),
        object("o2", { eventId: "b", originalFileName: "permit-2027.pdf", storedAt: "2026-11-01T00:00:00Z" }),
        object("o3", { eventId: "gone", originalFileName: "old.pdf", lifecycleState: "deleted" }),
      ],
      new Map([["a", "Gala"], ["b", "Summit"]]),
    );
    expect(results.map((file) => [file.name, file.eventId, file.eventName])).toEqual([["permit-2027.pdf", "b", "Summit"], ["Venue-Permit.pdf", "a", "Gala"]]);

    const library = buildClientFileLibrary(
      [object("o4", { originalFileName: "Signed-Contract.pdf", declaredByteSize: 200 * 1024 * 1024 }), object("o5", { originalFileName: "Walkthrough.mp4", declaredByteSize: 150 * 1024 * 1024 })],
      [doc("d1", "billing_statement", "statement.pdf")],
      [],
    );
    const entries = clientArchiveEntries(library);
    expect(entries.map(({ objectId, folder }) => [objectId, folder])).toEqual([["o4", "Contracts"], ["o5", "Other"]]);
    expect(clientArchiveTotalBytes(entries)).toBeGreaterThan(CLIENT_ARCHIVE_WARNING_BYTES);
    expect(clientArchiveTotalBytes(entries.slice(1))).toBeLessThan(CLIENT_ARCHIVE_WARNING_BYTES);
  });

  it("carries each file's expiry, warns a month ahead, and marks an expired document", () => {
    const [permit] = buildClientFileLibrary([object("o1", { expiresAt: "2026-11-30T00:00:00.000Z" })], [], []);
    expect(permit?.expiresAt).toBe("2026-11-30T00:00:00.000Z");

    const now = new Date("2026-11-14T00:00:00Z");
    expect(fileExpiry(null, now)).toBeNull();
    expect(fileExpiry("2027-03-01T00:00:00.000Z", now)).toEqual({ label: "Valid until 2027-03-01", tone: "neutral", expired: false });
    expect(fileExpiry("2026-11-30T00:00:00.000Z", now)).toEqual({ label: "Expires 2026-11-30", tone: "attention", expired: false });
    expect(fileExpiry("2026-11-01T00:00:00.000Z", now)).toEqual({ label: "Expired 2026-11-01", tone: "urgent", expired: true });
    // Valid until 25 Nov (stored as midnight UTC): 9am Manila on the 25th is still valid; 00:30 Manila on the 26th is not.
    expect(fileExpiry("2026-11-25T00:00:00.000Z", new Date("2026-11-25T01:00:00Z"))).toEqual({ label: "Expires 2026-11-25", tone: "attention", expired: false });
    expect(fileExpiry("2026-11-25T00:00:00.000Z", new Date("2026-11-25T16:30:00Z"))).toEqual({ label: "Expired 2026-11-25", tone: "urgent", expired: true });
  });

  it("labels an earlier upload that a newer file replaced, keeping PMCM's reason for it", () => {
    const files = buildClientFileLibrary(
      [object("obj_v1", { originalFileName: "guest-list.pdf" }), object("obj_v2", { originalFileName: "guest-list-final.pdf" })],
      [],
      [requirement("Guest list", {
        uploadedObjectId: "obj_v2",
        versions: [
          { documentId: "d2", objectId: "obj_v2", fileName: "guest-list-final.pdf", uploadedAt: "2026-11-02T00:00:00Z", status: "submitted" },
          { documentId: "d1", objectId: "obj_v1", fileName: "guest-list.pdf", uploadedAt: "2026-11-01T00:00:00Z", status: "rejected", reviewReason: "Missing dietary column" },
        ],
      })],
    );
    const byId = new Map(files.map((file) => [file.id, file]));
    expect(byId.get("obj_v2")).toMatchObject({ status: "In review", requirementLabel: "Guest list", replaceable: true });
    expect(byId.get("obj_v1")).toMatchObject({ status: "Replaced", tone: "neutral", requirementLabel: "Guest list", reviewReason: "Missing dietary column" });
    expect(byId.get("obj_v1")?.replaceable).toBeUndefined();
  });

  it("lists what PMCM sent across events with each one's event, newest first, without the client's own uploads", () => {
    const files = clientFilesFromPmcm(
      [
        object("SHW-019", { eventId: "event-a", ownerRecordType: "billing_statement", uploaderActorRole: "pmcm-admin", storedAt: "2026-11-05T00:00:00Z" }),
        object("logo", { eventId: "event-b", uploaderActorRole: "client" }),
      ],
      [doc("conforme", "signed_conforme", "conforme.pdf", "2026-10-12T00:00:00Z"), { ...doc("photos", "event_photos"), eventId: "event-b" }],
      new Map([["event-a", "HIMAP Party"], ["event-b", "Oktoberfest"]]),
    );
    expect(files.map((file) => [file.name, file.eventName])).toEqual([
      ["SHW-019.pdf", "HIMAP Party"],
      ["photos.pdf", "Oktoberfest"],
      ["conforme.pdf", "HIMAP Party"],
    ]);
  });
});
