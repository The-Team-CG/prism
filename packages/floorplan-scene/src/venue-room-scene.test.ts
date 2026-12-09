import { describe, expect, it } from "vitest";
import type { FloorplanSceneDocument } from "@prism/types";
import { roomCapacity, roomOutline, validateFloorplanScene, venueRoomScene } from "./index.js";

type Node = Record<string, unknown> & { id: string; type: string; parentId: string | null };

const L_HALL: [number, number][] = [[0, 0], [28, 0], [28, 14], [18, 14], [18, 22], [0, 22]];

function nodesOf(scene: FloorplanSceneDocument, type: string): Node[] {
  return Object.values(scene.nodes as Record<string, Node>).filter((node) => node.type === type);
}

describe("venueRoomScene", () => {
  const scene = venueRoomScene({
    name: "Mall event hall",
    outline: L_HALL,
    wallHeightM: 4.5,
    openings: [
      { kind: "glass", wall: 0, at: 0.25, width: 10, name: "Storefront glass" },
      { kind: "door", style: "glass-double", wall: 0, at: 0.6, width: 2.4 },
      { kind: "door", style: "fire-exit", wall: 4, at: 0.3, width: 1.8 },
    ],
    pillars: [[9, 8]],
  });

  it("builds a valid room whose walls follow the outline at the given height", () => {
    expect(validateFloorplanScene(scene).ok).toBe(true);
    expect(roomOutline(scene)).toEqual(L_HALL);
    expect(nodesOf(scene, "wall").map((wall) => wall.height)).toEqual(Array(6).fill(4.5));
    expect(nodesOf(scene, "column")).toHaveLength(1);
    expect(roomCapacity(scene).find((style) => style.style === "rounds")!.guests).toBeGreaterThan(400);
  });

  it("sets each door and glass panel into its wall at the chosen point, with glass entrances and outward fire exits", () => {
    const walls = nodesOf(scene, "wall");
    const [glass] = nodesOf(scene, "window");
    const [entrance, exit] = nodesOf(scene, "door");
    expect(glass).toMatchObject({ name: "Storefront glass", wallId: walls[0]!.id, parentId: walls[0]!.id, width: 10 });
    expect((glass!.position as number[])[0]).toBeCloseTo(7);
    expect(entrance).toMatchObject({ name: "Main entrance", wallId: walls[0]!.id, leafCount: 2 });
    expect((entrance!.position as number[])[0]).toBeCloseTo(16.8);
    expect((entrance!.segments as Array<{ type: string }>).every((segment) => segment.type === "glass")).toBe(true);
    expect(exit).toMatchObject({ name: "Fire exit", wallId: walls[4]!.id, swingDirection: "outward", panicBar: true });
    expect(walls[0]!.children).toEqual([glass!.id, entrance!.id]);
  });

  it("refuses an opening on a wall the room does not have", () => {
    expect(() => venueRoomScene({ name: "Box", outline: [[0, 0], [10, 0], [10, 8], [0, 8]], wallHeightM: 3, openings: [{ kind: "door", style: "service", wall: 4, at: 0.5, width: 1 }] })).toThrow(/no wall 4/);
  });
});
