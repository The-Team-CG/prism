/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PrismFloorPlanDraft } from "@prism/types";
import { venueRoomScene } from "@prism/floorplan-scene";
import { EventFloorplansTab } from "./event-floorplans-tab";

vi.mock("../view-models/use-floorplan-snapshot-history-view-model", () => ({
  useFloorplanSnapshotHistoryViewModel: () => ({ history: [], loading: false, error: null, load: vi.fn() }),
}));

afterEach(cleanup);

function draft(partial: Partial<PrismFloorPlanDraft> & Pick<PrismFloorPlanDraft, "id" | "name" | "status" | "sourceType">): PrismFloorPlanDraft {
  return { eventId: "evt_1", floorPlanId: "fp_1", isActive: false, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", ...partial } as PrismFloorPlanDraft;
}

describe("EventFloorplansTab", () => {
  it("leads with the approved official plan, separates client preferences, and keeps older versions in history", () => {
    const onOpenDraft = vi.fn();
    const v2 = draft({ id: "v2", name: "Official layout v2", status: "approved", sourceType: "template", isActive: true, createdByRole: "pmcm-admin", approvedSnapshotAt: "2026-05-02T02:00:00.000Z" });
    render(
      <EventFloorplansTab
        event={{ id: "evt_1", floorPlanStatus: "approved" } as never}
        drafts={[
          draft({ id: "v1", name: "Official layout v1", status: "approved", sourceType: "template", createdByRole: "pmcm-admin", approvedSnapshotAt: "2026-04-01T00:00:00.000Z" }),
          v2,
          draft({ id: "pref", name: "Client preference v2", status: "client_submitted", sourceType: "client_preference", createdByRole: "client", clientPreference: { seatingStyle: "Cabaret", stagePreference: "East" } as never }),
        ]}
        floorPlanTemplates={[]}
        onCreateTemplateDraft={vi.fn()}
        onOpenDraft={onOpenDraft}
        onSubmitDraft={vi.fn()}
        onApproveDraft={vi.fn()}
        ocularVisit={{ cleared: true, onOpenOverview: vi.fn() }}
      />,
    );

    const headings = screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent);
    expect(headings[0]).toBe("Official floorplan");
    expect(headings.indexOf("Client layout ideas1")).toBeGreaterThan(0);
    expect(headings.some((heading) => heading?.startsWith("Drafts in progress"))).toBe(false);
    expect(headings.indexOf("Start a PMCM draft")).toBe(headings.length - 1);

    const official = screen.getByRole("region", { name: "Official floorplan" });
    expect(official.textContent).toContain("Official layout v2");
    expect(official.textContent).toContain("PMCM administrator");
    expect(official.textContent).not.toContain("pmcm-admin");

    const preferences = screen.getByRole("region", { name: /Client layout ideas/ });
    expect(preferences.textContent).toContain("Cabaret");
    expect(preferences.textContent).not.toContain("Open / Edit");

    const history = screen.getByText("Official layout v1").closest("details");
    expect(history?.open).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Open official plan" }));
    expect(onOpenDraft).toHaveBeenCalledWith(expect.objectContaining({ id: "evt_1" }), v2);
  });

  it("says plainly when no official plan is approved yet", () => {
    render(
      <EventFloorplansTab
        event={{ id: "evt_1" } as never}
        drafts={[draft({ id: "d1", name: "Draft", status: "pmcm_draft", sourceType: "template" })]}
        floorPlanTemplates={[]}
        onCreateTemplateDraft={vi.fn()}
        onOpenDraft={vi.fn()}
        onSubmitDraft={vi.fn()}
        onApproveDraft={vi.fn()}
        ocularVisit={{ cleared: true, onOpenOverview: vi.fn() }}
      />,
    );
    expect(screen.getByRole("region", { name: "Official floorplan" }).textContent).toContain("No official floorplan has been approved yet. 1 PMCM draft is in progress below.");
    expect(screen.getByRole("button", { name: "Submit" })).toBeTruthy();
  });

  it("disables every draft-creation tile with the reason until the ocular visit is completed or waived", () => {
    const onCreateBlankDraft = vi.fn();
    const onCreateTemplateDraft = vi.fn();
    const onOpenOverview = vi.fn();
    const template = { id: "tpl_gala", name: "Gala room", description: "Round tables", venue: "Hall A" } as never;
    const renderTab = (cleared: boolean) => (
      <EventFloorplansTab
        event={{ id: "evt_1" } as never}
        drafts={[]}
        floorPlanTemplates={[template]}
        onCreateTemplateDraft={onCreateTemplateDraft}
        onCreateBlankDraft={onCreateBlankDraft}
        onOpenDraft={vi.fn()}
        onSubmitDraft={vi.fn()}
        onApproveDraft={vi.fn()}
        ocularVisit={{ cleared, onOpenOverview }}
      />
    );

    const { rerender } = render(renderTab(false));
    const blank = screen.getByRole("button", { name: /Blank layout/ }) as HTMLButtonElement;
    const gala = screen.getByRole("button", { name: /Gala room/ }) as HTMLButtonElement;
    expect(blank.disabled).toBe(true);
    expect(gala.disabled).toBe(true);
    expect(screen.getByRole("region", { name: "Official floorplan" }).textContent).toContain("A PMCM draft can start once the ocular visit is completed or waived.");
    fireEvent.click(screen.getByRole("button", { name: "Go to the ocular visit" }));
    expect(onOpenOverview).toHaveBeenCalledTimes(1);

    rerender(renderTab(true));
    expect((screen.getByRole("button", { name: /Blank layout/ }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByRole("region", { name: "Official floorplan" }).textContent).not.toContain("ocular visit");
    fireEvent.click(screen.getByRole("button", { name: /Blank layout/ }));
    expect(onCreateBlankDraft).toHaveBeenCalledTimes(1);
    expect(onCreateTemplateDraft).not.toHaveBeenCalled();
  });
  it("offers every saved template with its room drawn, size and guest count, and starts a draft from the one picked", () => {
    const onCreateTemplateDraft = vi.fn();
    const pavilion = venueRoomScene({ name: "Pavilion", outline: [[4, 0], [12, 0], [16, 4], [16, 12], [12, 16], [4, 16], [0, 12], [0, 4]], wallHeightM: 4, openings: [{ kind: "glass", wall: 1, at: 0.5, width: 4 }] });
    const templates = ["Ballroom", "Function room", "Garden hall", "Exhibition hall"].map((name, index) => ({ id: `tpl_${index}`, name, description: `${name} notes`, widthM: 20, heightM: 12, pax: 150, scene: null, createdAt: 0 }));
    const rooftop = { id: "tpl_rooftop", name: "Rooftop pavilion", description: "Glass on six sides", widthM: 16, heightM: 16, pax: 192, scene: pavilion, createdAt: 0 };
    render(
      <EventFloorplansTab
        event={{ id: "evt_1" } as never}
        drafts={[]}
        floorPlanTemplates={[...templates, rooftop]}
        onCreateTemplateDraft={onCreateTemplateDraft}
        onCreateBlankDraft={vi.fn()}
        onOpenDraft={vi.fn()}
        onSubmitDraft={vi.fn()}
        onApproveDraft={vi.fn()}
        ocularVisit={{ cleared: true, onOpenOverview: vi.fn() }}
      />,
    );

    for (const template of templates) expect(screen.getByRole("button", { name: new RegExp(template.name) })).toBeTruthy();
    const pick = screen.getByRole("button", { name: /Rooftop pavilion/ });
    expect(pick.textContent).toContain("16 × 16 m · up to 192 guests");
    expect(pick.querySelector("svg polygon")?.getAttribute("points")?.split(" ")).toHaveLength(8);
    expect(screen.queryByText(/No saved templates yet/)).toBeNull();
    fireEvent.click(pick);
    expect(onCreateTemplateDraft).toHaveBeenCalledWith(rooftop);
  });
});
