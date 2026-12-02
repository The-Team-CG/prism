import type { FloorplanSceneDocument } from "@prism/types";
import { isHiddenInScene } from "./scene-visibility.js";

export type SceneTableAssignment = { tableId: string; seats: number; hidden: boolean; guestIds: string[] };

export function tableAssignmentsOf(scene: FloorplanSceneDocument): SceneTableAssignment[] {
  return Object.values(scene.nodes)
    .filter((node) => node.type === "prism-table")
    .map((node) => {
      const table = node as { seats?: unknown; guestIds?: unknown };
      return {
        tableId: node.id,
        seats: typeof table.seats === "number" ? table.seats : 0,
        hidden: isHiddenInScene(scene, node.id),
        guestIds: Array.isArray(table.guestIds) ? table.guestIds.filter((id): id is string => typeof id === "string") : [],
      };
    });
}

export function withoutEventAssignments(scene: FloorplanSceneDocument): FloorplanSceneDocument {
  const nodes = Object.fromEntries(
    Object.entries(scene.nodes).map(([id, node]) => [
      id,
      node.type === "prism-table" ? { ...node, guestIds: [] } : node.type === "prism-zone" ? { ...node, supplierIds: [] } : node,
    ]),
  );
  return { ...scene, nodes } as FloorplanSceneDocument;
}

export function withoutSeatedGuests(scene: FloorplanSceneDocument): FloorplanSceneDocument {
  const nodes = Object.fromEntries(
    Object.entries(scene.nodes).map(([id, node]) => [id, node.type === "prism-table" ? { ...node, guestIds: [] } : node]),
  );
  return { ...scene, nodes } as FloorplanSceneDocument;
}
