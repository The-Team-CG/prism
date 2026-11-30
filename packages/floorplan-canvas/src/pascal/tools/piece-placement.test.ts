import { describe, expect, it, vi } from "vitest";
import type { GridEvent } from "@pascal-app/core";

const { gridSnapStep } = vi.hoisted(() => ({ gridSnapStep: { value: 0.5 } }));

vi.mock("@pascal-app/core", () => ({
  emitter: { on: vi.fn(), off: vi.fn() },
  useScene: { getState: () => ({ nodes: {}, readOnly: false }) },
  snapPointToGrid: ([x, z]: [number, number], step: number) => [Math.round(x / step) * step, Math.round(z / step) * step],
}));
vi.mock("@pascal-app/editor", () => ({
  useEditor: Object.assign((select: (state: unknown) => unknown) => select({ toolDefaults: {} }), { getState: () => ({ gridSnapStep: gridSnapStep.value }) }),
  usePlacementPreview: { getState: () => ({ set: vi.fn(), clear: vi.fn() }) },
}));
vi.mock("@pascal-app/viewer", () => ({ useViewer: () => null }));
vi.mock("../event-layout-plugin", () => ({ eventPieceDefaults: () => ({}) }));

import { snappedPosition } from "./piece-placement";

const at = (x: number, z: number) => ({ localPosition: [x, 0, z] }) as unknown as GridEvent;

describe("placing a piece from the Library", () => {
  it("snaps the piece to the editor's grid, so tables line up in rows however the cursor lands", () => {
    expect(snappedPosition(at(18.9375, 7.0625))).toEqual([19, 0, 7]);
    expect(snappedPosition(at(18.7, 7.3))).toEqual([18.5, 0, 7.5]);
  });

  it("follows the grid step the planner picked", () => {
    gridSnapStep.value = 0.25;
    expect(snappedPosition(at(18.9375, 7.0625))).toEqual([19, 0, 7]);
    expect(snappedPosition(at(18.7, 7.3))).toEqual([18.75, 0, 7.25]);
    gridSnapStep.value = 0.5;
  });
});
