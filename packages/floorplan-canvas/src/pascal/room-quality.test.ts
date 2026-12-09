/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, renderHook } from "@testing-library/react";

type Quality = "low" | "medium" | "high";
type ViewerState = { renderQualityChoice: Quality | "auto"; detectedRenderQuality: Quality; renderQuality: Quality; setRenderQuality(choice: Quality | "auto"): void };

const stores = vi.hoisted(() => {
  const listeners = new Set<() => void>();
  const viewer = {
    state: {} as ViewerState,
    setState(partial: Partial<ViewerState>) {
      viewer.state = { ...viewer.state, ...partial };
      for (const listener of [...listeners]) listener();
    },
    reset(choice: Quality | "auto") {
      listeners.clear();
      viewer.state = {
        renderQualityChoice: choice,
        detectedRenderQuality: "medium",
        renderQuality: choice === "auto" ? "medium" : choice,
        setRenderQuality: (next) => viewer.setState({ renderQualityChoice: next, renderQuality: next === "auto" ? viewer.state.detectedRenderQuality : next }),
      };
    },
  };
  return { viewer, listeners, scene: { nodes: {} as Record<string, unknown> } };
});

vi.mock("@pascal-app/viewer", () => ({
  useViewer: {
    getState: () => stores.viewer.state,
    setState: (partial: Partial<ViewerState>) => stores.viewer.setState(partial),
    subscribe: (listener: () => void) => {
      stores.listeners.add(listener);
      return () => stores.listeners.delete(listener);
    },
  },
}));
vi.mock("@pascal-app/core", () => ({ useScene: (select: (state: unknown) => unknown) => select(stores.scene) }));

const { tableSeats, useLargeRoomQuality } = await import("./room-quality");

const tables = (count: number, seats = 10) =>
  Object.fromEntries(Array.from({ length: count }, (_, index) => [`t${index}`, { id: `t${index}`, type: "prism-table", seats, visible: true }]));

afterEach(cleanup);

describe("large-room render quality", () => {
  it("counts seats at visible tables only", () => {
    expect(tableSeats({ ...tables(3), hidden: { type: "prism-table", seats: 10, visible: false }, block: { type: "prism-seating-block", rows: 20, columns: 20 } })).toBe(30);
  });

  it("drops an automatic quality to low in a room of 400 table seats and restores it when the room shrinks", () => {
    stores.viewer.reset("auto");
    stores.scene.nodes = tables(40);
    const hook = renderHook(() => useLargeRoomQuality());
    expect(stores.viewer.state.renderQuality).toBe("low");

    stores.viewer.setState({ detectedRenderQuality: "high", renderQuality: "high" });
    expect(stores.viewer.state.renderQuality).toBe("low");

    stores.scene.nodes = tables(39);
    hook.rerender();
    expect(stores.viewer.state.renderQuality).toBe("high");
  });

  it("leaves smaller rooms and a quality the person chose alone", () => {
    stores.viewer.reset("auto");
    stores.scene.nodes = tables(30);
    renderHook(() => useLargeRoomQuality());
    expect(stores.viewer.state.renderQuality).toBe("medium");
    cleanup();

    stores.viewer.reset("high");
    stores.scene.nodes = tables(60);
    renderHook(() => useLargeRoomQuality());
    expect(stores.viewer.state.renderQuality).toBe("high");
  });
});
