import { describe, expect, it } from "vitest";
import {
  buildFileRequirementCreate,
  buildFileRequirementUpdate,
  dueDateToIso,
  draftFromFileRequirementItem,
  fileRequestAudience,
  fileRequestAwaited,
  fileRequestDue,
  fileRequestOwner,
  fileRequestUploads,
  fileRequestStatus,
  fileRequestSummary,
  fileRequirementKey,
  requestedFiles,
  sortFileRequirementItems,
  supplierProgress,
} from "./file-requirements-matrix-rules";
import type { PrismFileRequirementItem } from "@prism/types";

const derived = {
  key: "signed_conforme",
  label: "Signed conforme",
  ownerRole: "pmcm-admin",
  visibleToRoles: ["pmcm-admin", "client"],
  sourceWorkflow: "client_onboarding",
  status: "missing",
  required: true,
  overdue: false,
  origin: "derived",
  revision: 2,
  auditCategory: "documents",
  detail: "Not uploaded.",
} as PrismFileRequirementItem;

describe("file-requirements-matrix-rules", () => {
  it("lists only the files PMCM asked for, overdue and not-yet-sent first, and says who PMCM is waiting on", () => {
    const items = requestedFiles([
      derived,
      { key: "b", label: "Guest list", ownerRole: "client", status: "submitted", overdue: false, origin: "custom" },
      { key: "a", label: "Speaker IDs", ownerRole: "client", status: "missing", overdue: false, origin: "custom" },
      { key: "c", label: "Venue permit", ownerRole: "client", status: "missing", overdue: true, origin: "custom" },
      { key: "d", label: "Insurance", ownerRole: "supplier", status: "missing", overdue: false, origin: "custom" },
    ] as PrismFileRequirementItem[]);
    expect(sortFileRequirementItems(items).map((item) => item.key)).toEqual(["c", "d", "a", "b"]);
    expect(fileRequestSummary(items)).toBe("2 waiting on the client, 1 on suppliers · 1 to review · 1 overdue");
    expect(fileRequestSummary([{ ...items[0], status: "approved" }])).toBe("All 1 file approved");
  });

  it("says who sends a file, who else sees it and where it stands", () => {
    const supplierFile = {
      ownerRole: "supplier", visibleToRoles: ["pmcm-admin", "supplier", "coordinator"], targetSupplierIds: ["s1", "s2"], status: "missing",
      supplierFulfilments: [{ supplierName: "Atlas Sound", status: "submitted" }, { supplierName: "Bravo Lights", status: "missing" }],
    } as PrismFileRequirementItem;
    expect(fileRequestOwner(supplierFile)).toBe("Atlas Sound and Bravo Lights send this");
    expect(fileRequestOwner({ ...supplierFile, targetSupplierIds: [] })).toBe("Each booked supplier sends this");
    expect(fileRequestOwner({ ownerRole: "client" })).toBe("The client sends this");
    expect(fileRequestAudience(supplierFile)).toBe("Also shown to Coordinator");
    expect(fileRequestAudience({ ownerRole: "client", visibleToRoles: ["pmcm-admin", "client"] })).toBeNull();
    expect(supplierProgress(supplierFile)).toBe("1 of 2 suppliers sent theirs");
    expect([
      fileRequestStatus({ status: "missing" }),
      fileRequestStatus({ status: "missing", reviewReason: "Unsigned" }),
      fileRequestStatus({ status: "submitted" }),
      fileRequestStatus({ status: "approved" }),
    ].map((status) => status.label)).toEqual(["Not sent yet", "Rejected, waiting for a new file", "To review", "Approved"]);
  });

  it("asks for a file due some days before the event, with what to send, and switches between that and a date", () => {
    const create = buildFileRequirementCreate({ ...draftFromFileRequirementItem(derived), key: "", label: "Guest list", dueDate: "2026-10-25", dueOffsetDays: "14", instructions: " As a spreadsheet " });
    expect(create).toMatchObject({ dueOffsetDays: 14, instructions: "As a spreadsheet" });
    expect(create).not.toHaveProperty("dueAt");

    const following = { ...derived, origin: "custom", label: "Guest list", dueDate: "2026-11-17T15:59:59.000Z", dueOffsetDays: 14 } as PrismFileRequirementItem;
    expect(fileRequestDue(following)).toBe("due Nov 17, 2026 · 14 days before the event");
    expect(buildFileRequirementUpdate(following, { ...draftFromFileRequirementItem(following), dueOffsetDays: "7" })).toEqual({ dueOffsetDays: 7, expectedRevision: 2 });
    expect(buildFileRequirementUpdate(following, { ...draftFromFileRequirementItem(following), dueOffsetDays: "", dueDate: "2026-11-20" }))
      .toEqual({ dueOffsetDays: null, dueAt: dueDateToIso("2026-11-20"), expectedRevision: 2 });
  });

  it("offers a review for each sent file and a reminder while someone still owes it", () => {
    const supplierFile = {
      status: "missing",
      supplierFulfilments: [
        { supplierId: "s1", supplierName: "Atlas Sound", status: "submitted", uploadedObjectId: "obj_atlas" },
        { supplierId: "s2", supplierName: "Bravo Lights", status: "missing" },
      ],
    } as PrismFileRequirementItem;
    expect(fileRequestUploads(supplierFile)).toEqual([{ objectId: "obj_atlas", label: "Atlas Sound", toReview: true }]);
    expect(fileRequestAwaited(supplierFile)).toBe(true);
    const approved = { status: "approved", uploadedObjectId: "obj_permit" } as PrismFileRequirementItem;
    expect(fileRequestUploads(approved)).toEqual([{ objectId: "obj_permit", label: "", toReview: false }]);
    expect(fileRequestAwaited(approved)).toBe(false);
  });

  it("makes a file's key from its name", () => {
    expect(fileRequirementKey("Venue permit (signed)")).toBe("venue_permit_signed");
    expect(fileRequirementKey("2026 insurance")).toBe("file_2026_insurance");
    expect(buildFileRequirementCreate({ ...draftFromFileRequirementItem(derived), key: "", label: "Guest list" }).key).toBe("guest_list");
  });

  it("sends only changed fields with the revision the edit was based on", () => {
    const draft = { ...draftFromFileRequirementItem(derived), required: false, visibleToRoles: ["pmcm-admin", "client", "coordinator"] };
    expect(buildFileRequirementUpdate(derived, draft)).toEqual({
      required: false,
      visibleToRoles: ["pmcm-admin", "client", "coordinator"],
      expectedRevision: 2,
    });
  });

  it("returns no update when the draft still matches the item, ignoring role order and derived labels", () => {
    const draft = { ...draftFromFileRequirementItem(derived), label: "Renamed label", visibleToRoles: ["client", "pmcm-admin"] };
    expect(buildFileRequirementUpdate(derived, draft)).toBeNull();
  });

  it("clears a due date as null and only sends a label change for custom requirements", () => {
    const withDue = { ...derived, dueDate: "2026-10-25T23:59:59.000Z" } as PrismFileRequirementItem;
    expect(buildFileRequirementUpdate(withDue, { ...draftFromFileRequirementItem(withDue), dueDate: "" })).toEqual({ dueAt: null, expectedRevision: 2 });

    const custom = { ...derived, key: "venue_permit", origin: "custom", label: "Venue permit" } as PrismFileRequirementItem;
    expect(buildFileRequirementUpdate(custom, { ...draftFromFileRequirementItem(custom), label: " Venue licence " })).toEqual({ label: "Venue licence", expectedRevision: 2 });
  });

  it("builds a custom create input whose due date is the end of the chosen day", () => {
    const input = buildFileRequirementCreate({
      key: " venue_permit ", label: "Venue permit", ownerRole: "client", visibleToRoles: ["client", "pmcm-admin"], required: true, dueDate: "2026-10-25", dueOffsetDays: "", notes: "  ", instructions: "",
    });
    expect(input).toMatchObject({ key: "venue_permit", label: "Venue permit", sourceWorkflow: "custom", required: true, notes: undefined });
    expect(input.dueAt).toBe(dueDateToIso("2026-10-25"));
    expect(new Date(input.dueAt as string).getDate()).toBe(new Date("2026-10-25T12:00:00").getDate());
  });
});
