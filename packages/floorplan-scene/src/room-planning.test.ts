import { describe, expect, it } from "vitest";
import type { FloorplanSceneDocument } from "@prism/types";
import { roomScene } from "./convert-legacy-plan.js";
import { layoutChecks } from "./layout-checks.js";
import { roomOutline } from "./plan-drawing.js";
import { fillRoom, roomCapacity, type PlannedPiece } from "./room-planning.js";

/** A 20 × 15 m room with a 6 × 3 m stage at its top edge. */
function ballroom(): { scene: FloorplanSceneDocument; levelId: string } {
  const { scene, levelId } = roomScene({ name: "Ballroom", widthM: 20, heightM: 15 }, "1.1.6");
  const stage = { id: "stage", type: "prism-stage", parentId: levelId, visible: true, variant: "stage", position: [10, 0, 2], rotation: 0, width: 6, depth: 3 };
  const level = scene.nodes[levelId]!;
  return { levelId, scene: { ...scene, nodes: { ...scene.nodes, stage, [levelId]: { ...level, children: [...(level.children as string[]), "stage"] } } } };
}

/** The scene with the planned pieces added, so the layout checks can judge the fill. */
function withPlanned({ scene, levelId }: ReturnType<typeof ballroom>, planned: PlannedPiece[]): FloorplanSceneDocument {
  const nodes = Object.fromEntries(planned.map(({ type, fields }, index) => [`p${index}`, { id: `p${index}`, type, parentId: levelId, visible: true, guestIds: [], ...fields }]));
  return { ...scene, nodes: { ...scene.nodes, ...nodes } };
}

describe("room planning", () => {
  it("says how many guests the floor left beside the stage holds in each style", () => {
    expect(roomCapacity(ballroom().scene)).toEqual([
      { style: "rounds", label: "Banquet rounds", guests: 256 },
      { style: "theater", label: "Theater", guests: 376 },
      { style: "classroom", label: "Classroom", guests: 176 },
      { style: "cocktail", label: "Cocktail", guests: 352 },
    ]);
  });

  it.each(["rounds", "theater", "classroom", "cocktail"] as const)("lays out %s for 100 guests that pass the layout checks", (style) => {
    const room = ballroom();
    const fill = fillRoom(room.scene, style, 100);
    expect(fill.short).toBe(0);
    expect(fill.pieces.length).toBeGreaterThan(0);
    expect(layoutChecks(withPlanned(room, fill.pieces))).toEqual([]);
  });

  it("says how many guests did not fit", () => {
    const fill = fillRoom(ballroom().scene, "rounds", 1000);
    expect(fill.seats).toBeLessThan(1000);
    expect(fill.short).toBe(1000 - fill.seats);
  });
});

/** The same 20 × 12 m room with its top-right 8 × 5 m corner cut away, and optionally a partition wall across it. */
function lShapedRoom(partition = false): { scene: FloorplanSceneDocument; levelId: string } {
  const { scene, levelId } = roomScene({ name: "L room", widthM: 20, heightM: 12 }, "1.1.6");
  const nodes = { ...scene.nodes };
  const wall = Object.values(nodes).find((node) => node.type === "wall")!;
  const level = nodes[levelId]!;
  for (const [id, node] of Object.entries(nodes)) if (node.type === "wall") delete nodes[id];
  const outline = [[0, 0], [12, 0], [12, 5], [20, 5], [20, 12], [0, 12]];
  const walls = outline.map((start, index) => ({ start, end: outline[(index + 1) % outline.length] }));
  if (partition) walls.push({ start: [6, 0], end: [6, 12] });
  const ids = walls.map(({ start, end }, index) => {
    nodes[`w${index}`] = { ...wall, id: `w${index}`, start, end } as never;
    return `w${index}`;
  });
  nodes[levelId] = { ...level, children: [...(level.children as string[]).filter((child) => nodes[child]), ...ids] };
  return { scene: { ...scene, nodes }, levelId };
}

describe("an irregular room", () => {
  it("is outlined by its outer walls, leaving a partition out and falling back to the box when the walls do not close", () => {
    const corners = (scene: FloorplanSceneDocument) => roomOutline(scene)!.map(([x, z]) => `${x},${z}`).sort();
    const l = ["0,0", "12,0", "12,5", "20,5", "20,12", "0,12"].sort();
    expect(corners(lShapedRoom().scene)).toEqual(l);
    expect(corners(lShapedRoom(true).scene)).toEqual(l);
    const open = lShapedRoom().scene;
    delete open.nodes.w2;
    expect(roomOutline(open)).toHaveLength(4);
  });

  it("counts only the floor inside the walls", () => {
    expect(roomCapacity(lShapedRoom().scene).find(({ style }) => style === "rounds")!.guests).toBe(Math.floor((240 - 40) / 1.1));
  });

  it("keeps tables inside the walls and the layout checks agree", () => {
    const room = lShapedRoom();
    const fill = fillRoom(room.scene, "rounds", 200);
    expect(fill.pieces.length).toBeGreaterThan(0);
    for (const { fields } of fill.pieces) {
      const [x, , z] = fields.position as number[];
      expect(!(x! > 12 && z! < 5)).toBe(true);
    }
    expect(layoutChecks(withPlanned(room, fill.pieces)).filter(({ kind }) => kind === "outside-room")).toEqual([]);
  });

  it("flags a table standing in the cut-away corner", () => {
    const room = lShapedRoom();
    const scene = withPlanned(room, [{ type: "prism-table", fields: { shape: "round", width: 1.8, depth: 1.8, seats: 10, position: [16, 0, 2], rotation: 0 } }]);
    expect(layoutChecks(scene).some(({ kind }) => kind === "outside-room")).toBe(true);
  });
});
