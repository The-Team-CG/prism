import { describe, expect, it } from "vitest";
import type { PrismFileRequirementTemplate } from "@prism/types";
import { checklistInput, checklistItemSummary, checklistKinds, checklistLabel, checklistRows, emptyChecklistRow } from "./file-checklist-rules";

const corporate: PrismFileRequirementTemplate = {
  id: "frt_1", eventType: "corporate event", revision: 1, updatedAt: "2026-11-01T00:00:00.000Z",
  requirements: [{ key: "guest_list", label: "Guest list", ownerRole: "client", visibleToRoles: ["pmcm-admin", "client"], required: true, dueOffsetDays: 14 }],
};

describe("file checklists", () => {
  it("offers every kind of event from the inquiry form, then any other kind a checklist was kept for", () => {
    const kinds = checklistKinds([corporate, { ...corporate, id: "frt_2", eventType: "awards night", requirements: [] }]);
    expect(kinds[0]).toEqual({ eventType: "corporate event", label: "Corporate event", count: 1 });
    expect(kinds.map((kind) => kind.label)).toEqual(["Corporate event", "Conference", "Gala", "Product launch", "Private celebration", "Training or workshop", "Awards night"]);
    expect(checklistLabel("corporate event")).toBe("Corporate event");
  });

  it("saves named files with a key, a due rule and what to send, keeping saved keys and dropping blank rows", () => {
    const rows = [
      ...checklistRows(corporate).map((row) => ({ ...row, label: "Final guest list" })),
      { ...emptyChecklistRow(), label: "Guest list", ownerRole: "supplier" as const, dueOffsetDays: "7", instructions: "  PDF, signed  " },
      emptyChecklistRow(),
    ];
    expect(checklistInput("Corporate event", rows)).toEqual({
      eventType: "corporate event",
      requirements: [
        { key: "guest_list", label: "Final guest list", ownerRole: "client", visibleToRoles: ["pmcm-admin", "client"], required: true, dueOffsetDays: 14 },
        { key: "guest_list_2", label: "Guest list", ownerRole: "supplier", visibleToRoles: ["pmcm-admin", "supplier"], required: true, dueOffsetDays: 7, instructions: "PDF, signed" },
      ],
    });
  });

  it("describes a checklist file in one line", () => {
    expect(checklistItemSummary(corporate.requirements[0]!)).toBe("Guest list · the client · 14 days before the event");
  });
});
