/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { planSheet } from "@prism/floorplan-canvas/sheet";
import { roomWalls, sceneWith, tablePiece } from "@/features/floorplan/scene-fixture";
import { ClientFloorplanReviewPanel } from "./client-floorplan-review-panel";

const { getReview, decide, annotate } = vi.hoisted(() => ({ getReview: vi.fn(), decide: vi.fn(), annotate: vi.fn() }));
vi.mock("../data/client-floorplan-review-repository", () => ({
  clientFloorplanReviewRepository: {
    get: getReview,
    decide,
    annotate,
  },
}));

const details = { planName: "Official layout" };
const headTableScene = sceneWith([...roomWalls(20, 10), tablePiece("table-1", { x: 4, y: 3, width: 4, depth: 2, label: "Head table" })]);

/** Where plan point (x, y) metres lands in a 420 × 297 px box showing the head table's plan sheet. */
function screenPoint(x: number, y: number) {
  const { plan } = planSheet(headTableScene, details);
  return { clientX: plan.x + x * plan.scale, clientY: plan.y + y * plan.scale };
}
const sheetBox = () => ({ left: 0, top: 0, width: 420, height: 297, right: 420, bottom: 297, x: 0, y: 0, toJSON: () => ({}) });

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("ClientFloorplanReviewPanel", () => {
  it("shows loading, then an actionable error, and retries the selected floorplan", async () => {
    let rejectInitialLoad!: (reason: Error) => void;
    const initialLoad = new Promise<never>((_resolve, reject) => { rejectInitialLoad = reject; });
    getReview.mockReturnValueOnce(initialLoad).mockResolvedValueOnce({
      draftId: "draft-1",
      snapshotHash: "abcdef1234567890",
      snapshot: { scene: headTableScene },
      decisions: [],
      annotations: [],
    });

    render(createElement(ClientFloorplanReviewPanel, { eventId: "event-1", draftId: "draft-1", details }));
    expect(screen.getByText("Loading current floorplan…")).toBeTruthy();

    await act(async () => rejectInitialLoad(new Error("Review service unavailable")));
    expect(screen.getByRole("alert").textContent).toBe("Review service unavailable");
    expect(screen.queryByText("Loading current floorplan…")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Retry loading floorplan" }));
    expect(await screen.findByTestId("floorplan-review-canvas")).toBeTruthy();
    expect(getReview).toHaveBeenCalledTimes(2);
    expect(getReview).toHaveBeenLastCalledWith("event-1", "draft-1");
    expect(screen.getByRole("button", { name: "Approve this version" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Request revision" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Add annotation" })).toBeTruthy();
  });

  it("pins a note to the element clicked on the plan and sends its anchor with the comment", async () => {
    getReview.mockResolvedValue({ draftId: "draft-1", snapshotHash: "abcdef1234567890abcdef1234567890", snapshot: { scene: headTableScene }, decisions: [], annotations: [] });
    annotate.mockResolvedValue({});
    render(createElement(ClientFloorplanReviewPanel, { eventId: "event-1", draftId: "draft-1", details }));
    const canvas = await screen.findByTestId("floorplan-review-canvas");
    canvas.getBoundingClientRect = sheetBox;

    expect(screen.getByText("Click the plan to pin your note (optional).")).toBeTruthy();
    fireEvent.click(canvas, screenPoint(3, 3));
    expect(screen.getByText("Pinned to Head table.")).toBeTruthy();
    expect(screen.getByTestId("pending-pin")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Floorplan annotation"), { target: { value: "Move this closer to the stage" } });
    fireEvent.click(screen.getByRole("button", { name: "Add annotation" }));
    await screen.findByText("Click the plan to pin your note (optional).");

    expect(annotate).toHaveBeenCalledWith("event-1", "draft-1", expect.objectContaining({ comment: "Move this closer to the stage", objectId: "table-1", anchorX: expect.closeTo(0.15, 6), anchorY: expect.closeTo(0.3, 6) }));
  });

  it("does not offer pinning once a decision exists", async () => {
    getReview.mockResolvedValue({ draftId: "draft-1", snapshotHash: "abcdef1234567890abcdef1234567890", snapshot: { scene: headTableScene }, decisions: [{ id: "d1", action: "approve" }], annotations: [] });
    render(createElement(ClientFloorplanReviewPanel, { eventId: "event-1", draftId: "draft-1", details }));
    const canvas = await screen.findByTestId("floorplan-review-canvas");
    canvas.getBoundingClientRect = sheetBox;

    fireEvent.click(canvas, screenPoint(3, 3));

    expect(screen.queryByTestId("pending-pin")).toBeNull();
  });

  it("sends a revision request as one decision and hands the new state to the workspace instead of reloading the review", async () => {
    getReview.mockResolvedValue({ draftId: "draft-1", snapshotHash: "abcdef1234567890abcdef1234567890", snapshot: {}, decisions: [], annotations: [] });
    decide.mockResolvedValue({ id: "decision-1" });
    const onDecided = vi.fn(async () => undefined);

    render(createElement(ClientFloorplanReviewPanel, { eventId: "event-1", draftId: "draft-1", details, onDecided }));
    fireEvent.change(await screen.findByLabelText("Revision comment"), { target: { value: "Add a registration desk" } });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Request revision" })); });

    expect(decide).toHaveBeenCalledTimes(1);
    expect(decide).toHaveBeenCalledWith("event-1", "draft-1", expect.objectContaining({ action: "request_revision", comment: "Add a registration desk", snapshotHash: "abcdef1234567890abcdef1234567890" }));
    expect(onDecided).toHaveBeenCalledTimes(1);
    expect(getReview).toHaveBeenCalledTimes(1);
  });
});
