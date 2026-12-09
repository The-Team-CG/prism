/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { sceneFromPlan } from "@prism/floorplan-scene";
import type { FloorPlanCanvasObject, FloorplanSceneDocument } from "@prism/types";
import { PrismFloorplanProvider, type PrismFloorplanContextValue } from "../editor-context";
import { layerGroups } from "./layer-groups";

const store = vi.hoisted(() => ({ nodes: {} as Record<string, unknown>, updateNode: vi.fn(), setSelection: vi.fn() }));

vi.mock("@pascal-app/core", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useScene: Object.assign((select: (state: unknown) => unknown) => select({ nodes: store.nodes, rootNodeIds: [] }), {
    getState: () => ({ updateNode: store.updateNode }),
  }),
}));
vi.mock("@pascal-app/viewer", () => ({
  useViewer: Object.assign((select: (state: unknown) => unknown) => select({ selection: { selectedIds: [] } }), { getState: () => ({ setSelection: store.setSelection }) }),
}));

const { LayersPanel } = await import("./layers-panel");

function legacy(fields: Partial<FloorPlanCanvasObject> & Pick<FloorPlanCanvasObject, "id" | "name" | "kind" | "category">): FloorPlanCanvasObject {
  return { x: 4, y: 6, w: 1.8, h: 1.8, rotation: 0, fill: "#fff", stroke: "#000", strokeWidth: 0.04, locked: false, hidden: false, ...fields };
}

const converted = sceneFromPlan(
  {
    name: "Ballroom",
    widthM: 20,
    heightM: 15,
    objects: [legacy({ id: "table_a", name: "Round Banquet (10pax)", kind: "ellipse", category: "furniture", seats: 10, assignedGuestIds: ["g1"] })],
  },
  "1.1.6",
);

const typeOf = (scene: FloorplanSceneDocument, id: string) => scene.nodes[id]?.type;

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("the Layers list", () => {
  it("groups a converted plan's walls under Venue and its tables under Tables, leaving empty groups out", () => {
    const groups = layerGroups(converted);
    expect(groups.map((group) => group.label)).toEqual(["Venue", "Tables"]);
    expect(groups[0]!.nodeIds.map((id) => typeOf(converted, id))).toEqual(["wall", "wall", "wall", "wall"]);
    expect(groups[1]!.nodeIds.map((id) => typeOf(converted, id))).toEqual(["prism-table"]);
    const numbered = { ...converted, nodes: { ...converted.nodes, b: { ...converted.nodes[groups[1]!.nodeIds[0]!]!, id: "b", number: 9 }, a: { ...converted.nodes[groups[1]!.nodeIds[0]!]!, id: "a", number: 2 } } };
    expect(layerGroups(numbered)[1]!.nodeIds.slice(0, 2)).toEqual(["a", "b"]);
  });

  it("lists doors and windows with the walls they sit in, under Venue", () => {
    const wallId = layerGroups(converted)[0]!.nodeIds[0]!;
    const opening = (id: string, type: string) => ({ id, type, parentId: wallId, visible: true, wallId });
    const withOpenings = { ...converted, nodes: { ...converted.nodes, d1: opening("d1", "door"), w1: opening("w1", "window") } };
    const venue = layerGroups(withOpenings)[0]!;
    expect(venue.label).toBe("Venue");
    expect(venue.nodeIds).toEqual(expect.arrayContaining(["d1", "w1"]));
  });

  it("keeps a seated table visible and says why, and offers no hide for the venue", () => {
    store.nodes = converted.nodes;
    const context: PrismFloorplanContextValue = {
      readOnly: false,
      guests: [],
      suppliers: [],
      seating: { allowed: true, reason: null },
      guestCount: 0,
      saveState: "saved",
      onRetrySave: () => undefined,
      onReload: () => undefined,
    };
    render(
      <PrismFloorplanProvider value={context}>
        <LayersPanel />
      </PrismFloorplanProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: /^Hide / }));
    expect(screen.getByRole("alert").textContent).toBe("Unseat guests to hide this table");
    expect(store.updateNode).not.toHaveBeenCalled();
    expect(screen.getAllByRole("button", { name: /^Hide / })).toHaveLength(1);
  });
});

const piece = (id: string, type: string, fields: Record<string, unknown> = {}) => ({ id, type, parentId: "level_1", visible: true, position: [0, 0, 0], rotation: 0, width: 1, depth: 1, ...fields });
const round10 = (number: number, seated: number) =>
  piece(`t${number}`, "prism-table", { shape: "round", width: 1.8, depth: 1.8, seats: 10, number, guestIds: Array.from({ length: seated }, (_, index) => `g${number}_${index}`) });

function mixedRoom(): FloorplanSceneDocument {
  const nodes = [
    ...Array.from({ length: 9 }, (_, index) => round10(index + 1, index === 1 ? 10 : index === 3 ? 4 : 0)),
    piece("head", "prism-table", { shape: "rect", width: 4.8, depth: 0.75, seats: 8, seatSides: "one", number: 10, guestIds: [] }),
    piece("block", "prism-seating-block", { style: "theater", rows: 10, columns: 10 }),
    piece("buffet_a", "prism-catering", { variant: "buffet", width: 3, depth: 0.8 }),
    piece("buffet_b", "prism-catering", { variant: "buffet", width: 3, depth: 0.8 }),
    piece("umbrella", "prism-decor", { variant: "umbrella", width: 2.5, depth: 2.5 }),
    piece("ramp", "prism-fixture", { variant: "ramp", width: 1.2, depth: 3.6 }),
  ];
  return { ...converted, nodes: { ...converted.nodes, ...Object.fromEntries(nodes.map((node) => [node.id, node])) } } as FloorplanSceneDocument;
}

function renderPanel(scene: FloorplanSceneDocument, readOnly = true) {
  store.nodes = scene.nodes;
  const context = { readOnly, guests: [], suppliers: [], seating: { allowed: true, reason: null }, guestCount: 0, saveState: "saved", onRetrySave: () => undefined, onReload: () => undefined } as PrismFloorplanContextValue;
  return render(
    <PrismFloorplanProvider value={context}>
      <LayersPanel />
    </PrismFloorplanProvider>,
  );
}

describe("the Layers list in a mixed room", () => {
  it("files pieces under the Library's sections and stacks identical ones under a plain name", () => {
    const groups = layerGroups(mixedRoom());
    expect(groups.map((group) => [group.label, group.meta])).toEqual([
      ["Venue", "4 walls"],
      ["Tables", "15 / 108 seated"],
      ["Seating blocks", "100 seats"],
      ["Food & bar", "2"],
      ["Outdoor & services", "1"],
      ["Safety & guest flow", "1"],
    ]);
    const tables = groups.find((group) => group.label === "Tables")!;
    expect(tables.stacks.map((stack) => [stack.kind, stack.nodeIds.length])).toEqual([
      ["Round · 10", 10],
      ["Presidential", 1],
    ]);
    expect(groups.find((group) => group.label === "Seating blocks")!.stacks[0]!.kind).toBe("Theater 10 × 10");
    expect(groups.find((group) => group.label === "Food & bar")!.stacks).toEqual([{ key: "Food & bar:Buffet", kind: "Buffet", nodeIds: ["buffet_a", "buffet_b"], detail: "3 × 0.8 m" }]);
  });

  it("shows a large stack as number tiles coloured by seating, and selects a table from its tile", () => {
    renderPanel(mixedRoom());
    const tiles = within(screen.getByRole("list", { name: "Round · 10, 10" })).getAllByRole("button");
    expect(tiles).toHaveLength(10);
    expect(tiles.slice(0, 9).map((tile) => tile.textContent)).toEqual(["1", "2", "3", "4", "5", "6", "7", "8", "9"]);
    expect(screen.getByRole("button", { name: "Table 2 · Round · 10" }).className).toContain("bg-success-soft");
    expect(screen.getByRole("button", { name: "Table 4 · Round · 10" }).className).toContain("bg-attention-soft");
    fireEvent.click(screen.getByRole("button", { name: "Table 4 · Round · 10" }));
    expect(store.setSelection).toHaveBeenCalledWith({ selectedIds: ["t4"] });
    expect(screen.getByRole("button", { name: /^Venue/ }).getAttribute("aria-expanded")).toBe("false");
  });

  it("narrows the list to what the search names", () => {
    renderPanel(mixedRoom());
    fireEvent.change(screen.getByRole("searchbox", { name: "Find anything in the room" }), { target: { value: "buffet" } });
    expect(screen.getAllByRole("region").map((region) => region.getAttribute("aria-label"))).toEqual(["Food & bar"]);
    expect(screen.getAllByText("Buffet")).toHaveLength(2);
  });
});
