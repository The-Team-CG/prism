import { BuildingNode, ColumnNode, DoorNode, LevelNode, SiteNode, SlabNode, WallNode, WindowNode } from "@pascal-app/core";
import { planWallOpening } from "@pascal-app/core/building";
import { FLOORPLAN_EVENT_LAYOUT_PLUGIN_ID, FLOORPLAN_SCENE_FORMAT, type FloorplanSceneDocument } from "@prism/types";
import { PASCAL_VERSION } from "./plan-scene.js";

type Point = [number, number];
type SceneNode = FloorplanSceneDocument["nodes"][string];

export type VenueDoorStyle = "glass-double" | "glass-sliding" | "double" | "service" | "fire-exit";

export type VenueOpening =
  | { kind: "door"; style: VenueDoorStyle; wall: number; at: number; width: number; name?: string }
  | { kind: "glass"; wall: number; at: number; width: number; heightM?: number; sillM?: number; panes?: number; name?: string };

export type VenueRoom = {
  name: string;
  outline: Point[];
  wallHeightM: number;
  openings: VenueOpening[];
  pillars?: Point[];
};

const WALL_THICKNESS = 0.25;
const SITE_MARGIN_M = 5;
const PILLAR_SIZE_M = 0.8;
const DOOR_HEIGHT_M = 2.4;
const VENUE_FLOOR = "library:concrete-polished";
const GLASS = [{ type: "glass" as const, heightRatio: 1, columnRatios: [1] }];

const DOOR_STYLES: Record<VenueDoorStyle, { name: string; fields: Record<string, unknown> }> = {
  "glass-double": { name: "Main entrance", fields: { doorType: "double", leafCount: 2, segments: GLASS, handleStyle: "bar" } },
  "glass-sliding": { name: "Glass sliding door", fields: { doorType: "sliding", leafCount: 2, slidingStyle: "patio", segments: GLASS } },
  double: { name: "Double door", fields: { doorType: "double", leafCount: 2 } },
  service: { name: "Service door", fields: { doorType: "hinged", leafCount: 1 } },
  "fire-exit": { name: "Fire exit", fields: { doorType: "double", leafCount: 2, swingDirection: "outward", panicBar: true } },
};

function bounds(outline: Point[]) {
  const xs = outline.map(([x]) => x);
  const zs = outline.map(([, z]) => z);
  return { minX: Math.min(...xs), minZ: Math.min(...zs), maxX: Math.max(...xs), maxZ: Math.max(...zs) };
}

function shell(room: VenueRoom, pascalVersion: string) {
  const { minX, minZ, maxX, maxZ } = bounds(room.outline);
  const m = SITE_MARGIN_M;
  const site = SiteNode.parse({ polygon: { type: "polygon", points: [[minX - m, minZ - m], [maxX + m, minZ - m], [maxX + m, maxZ + m], [minX - m, maxZ + m]] } });
  const building = BuildingNode.parse({ parentId: site.id, name: room.name });
  const level = LevelNode.parse({ parentId: building.id, name: room.name });
  const nodes: Record<string, SceneNode & { children?: string[] }> = {
    [site.id]: { ...site, children: [building.id] },
    [building.id]: { ...building, children: [level.id] },
    [level.id]: { ...level, children: [] },
  };
  const scene: FloorplanSceneDocument = { format: FLOORPLAN_SCENE_FORMAT, pascalVersion, nodes, rootNodeIds: [site.id], installedPlugins: [FLOORPLAN_EVENT_LAYOUT_PLUGIN_ID] };
  return { scene, nodes, levelId: level.id };
}

function addChild(nodes: Record<string, SceneNode & { children?: string[] }>, parentId: string, node: SceneNode) {
  nodes[node.id] = node;
  const parent = nodes[parentId]!;
  nodes[parentId] = { ...parent, children: [...(parent.children ?? []), node.id] };
}

function openingNode(nodes: Record<string, SceneNode>, wallId: string, opening: VenueOpening): SceneNode {
  if (opening.kind === "door") {
    const style = DOOR_STYLES[opening.style];
    const { node } = planWallOpening(nodes as never, { kind: "door", wallId, t: opening.at, width: opening.width, height: DOOR_HEIGHT_M, force: true });
    return DoorNode.parse({ ...node, ...style.fields, name: opening.name ?? style.name });
  }
  const heightM = opening.heightM ?? 2.8;
  const { node } = planWallOpening(nodes as never, {
    kind: "window", wallId, t: opening.at, width: opening.width, height: heightM, sillHeight: opening.sillM ?? 0.1, windowType: "fixed", columns: opening.panes ?? Math.max(1, Math.round(opening.width / 1.5)), force: true,
  });
  return WindowNode.parse({ ...node, name: opening.name ?? "Glass wall" });
}

export function venueRoomScene(room: VenueRoom, pascalVersion: string = PASCAL_VERSION): FloorplanSceneDocument {
  const { scene, nodes, levelId } = shell(room, pascalVersion);
  const wallIds = room.outline.map((start, index) => {
    const wall = WallNode.parse({ parentId: levelId, start, end: room.outline[(index + 1) % room.outline.length], thickness: WALL_THICKNESS, height: room.wallHeightM, metadata: { perimeter: true } });
    addChild(nodes, levelId, wall);
    return wall.id;
  });
  addChild(nodes, levelId, SlabNode.parse({ parentId: levelId, name: "Floor plate", polygon: room.outline, elevation: 0.05, thickness: 0.05, plateRole: "base", boundary: "auto", autoFromWalls: true, materialPreset: VENUE_FLOOR }));
  for (const opening of room.openings) {
    const wallId = wallIds[opening.wall];
    if (!wallId) throw new Error(`${room.name}: no wall ${opening.wall} for ${opening.name ?? opening.kind}`);
    addChild(nodes, wallId, openingNode(nodes, wallId, opening));
  }
  for (const [x, z] of room.pillars ?? []) {
    addChild(nodes, levelId, ColumnNode.parse({ parentId: levelId, position: [x, 0, z], rotation: 0, crossSection: "rectangular", width: PILLAR_SIZE_M, depth: PILLAR_SIZE_M, radius: PILLAR_SIZE_M / 2 }));
  }
  return { ...scene, nodes };
}
