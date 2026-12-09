/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CameraPose } from "@pascal-app/core";

const host = vi.hoisted(() => ({
  scene: "3d" as "2d" | "3d" | "split",
  pose: null as CameraPose | null,
  poseListeners: new Set<(pose: CameraPose) => void>(),
  zoomBy: vi.fn(),
  fit: vi.fn(),
  nodes: {} as Record<string, unknown>,
}));

vi.mock("@pascal-app/editor", () => ({
  useEditor: (select: (state: unknown) => unknown) => select({ scene: host.scene }),
  visibleScene: () => host.scene,
  floorplanZoom: { subscribe: () => () => undefined, percent: () => 80, attached: () => true, zoomBy: host.zoomBy, fit: host.fit },
  subscribeCameraPose: (listener: (pose: CameraPose) => void) => {
    if (host.pose) listener(host.pose);
    host.poseListeners.add(listener);
    return () => host.poseListeners.delete(listener);
  },
}));

vi.mock("@pascal-app/core", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useScene: { getState: () => ({ nodes: host.nodes }) },
}));

const { emitter } = await import("@pascal-app/core");
const { NavigationBar, RoomOffScreenPrompt } = await import("./navigation-bar");
const { roomOffScreen } = await import("./camera-navigation");

const wall = (id: string, start: [number, number], end: [number, number]) => ({ id, type: "wall", start, end, parentId: "level_1" });
const ROOM = { w1: wall("w1", [0, 0], [20, 0]), w2: wall("w2", [20, 0], [20, 15]), w3: wall("w3", [20, 15], [0, 15]), w4: wall("w4", [0, 15], [0, 0]) };
const looking = (target: [number, number, number], distance: number): CameraPose => ({ position: [target[0] + distance, distance, target[2] + distance], target, projection: "perspective", fov: 50 });
const room = { min: [0, 0] as [number, number], max: [20, 15] as [number, number], center: [10, 7.5] as [number, number], size: [20, 15] as [number, number] };

const emitted: Array<[string, unknown]> = [];
const record = (type: string) => (payload: unknown) => emitted.push([type, payload]);
const watched = ["camera-controls:fit-scene", "camera-controls:orbit-ccw", "camera-controls:apply-pose", "camera-controls:top-view"] as const;
const handlers = watched.map((type) => [type, record(type)] as const);

beforeEach(() => {
  host.scene = "3d";
  host.pose = null;
  host.nodes = ROOM;
  emitted.length = 0;
  for (const [type, handler] of handlers) emitter.on(type, handler);
});

afterEach(() => {
  for (const [type, handler] of handlers) emitter.off(type, handler);
  host.poseListeners.clear();
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("moving around the floor plan", () => {
  it("in 3D, turns the view, zooms toward what's in the middle, and frames the whole room", () => {
    host.pose = looking([10, 0, 7.5], 20);
    render(<NavigationBar />);
    fireEvent.click(screen.getByRole("button", { name: "Turn left" }));
    fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    fireEvent.click(screen.getByRole("button", { name: "Fit room" }));
    expect(emitted.map(([type]) => type)).toEqual(["camera-controls:orbit-ccw", "camera-controls:apply-pose", "camera-controls:fit-scene"]);
    expect((emitted[1]![1] as CameraPose).position).toEqual([26, 16, 23.5]);
    expect(emitted[2]![1]).toEqual({ bounds: room });
  });

  it("in 2D, zooms and fits the plan, and explains the plan's own mouse moves", () => {
    host.scene = "2d";
    render(<NavigationBar />);
    expect(screen.getByText("80%")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Turn left" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Fit room" }));
    expect(host.fit).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "How to move around" }));
    expect(screen.getByRole("dialog", { name: "How to move around" }).textContent).toContain("Turn the planRight-drag");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("offers to bring the room back only after someone has moved it out of view", () => {
    vi.useFakeTimers();
    host.pose = looking([60, 0, 50], 12);
    render(<RoomOffScreenPrompt />);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.queryByRole("status")).toBeNull();

    act(() => {
      emitter.emit("camera-controls:interaction-start", undefined);
      for (const listener of host.poseListeners) listener(looking([60, 0, 50], 12));
      vi.advanceTimersByTime(1000);
    });
    fireEvent.click(screen.getByRole("button", { name: "Bring it back" }));
    expect(emitted).toEqual([["camera-controls:fit-scene", { bounds: room }]]);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it.each([
    ["looking at a table inside the room, close up", looking([5, 0, 5], 3), false],
    ["looking at empty floor far from the room", looking([60, 0, 50], 12), true],
    ["just past the wall with the room still filling the view", looking([23, 0, 7.5], 25), false],
  ])("counts the room as off screen only when %s says so", (_case, pose, expected) => {
    expect(roomOffScreen(pose, room)).toBe(expected);
  });
});
