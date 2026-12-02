import type { SceneGraph } from "@pascal-app/editor";
import { FLOORPLAN_EVENT_LAYOUT_PLUGIN_ID, FLOORPLAN_SCENE_FORMAT, floorplanSceneDocumentSchema, type FloorplanSceneDocument } from "@prism/types";

export type PascalSaveScene = SceneGraph;

export const PASCAL_VERSION = "1.1.6";

export function toSceneDocument(scene: PascalSaveScene, pascalVersion: string): FloorplanSceneDocument {
  return floorplanSceneDocumentSchema.parse({
    format: FLOORPLAN_SCENE_FORMAT,
    pascalVersion,
    nodes: scene.nodes,
    rootNodeIds: scene.rootNodeIds,
    ...(scene.collections === undefined ? {} : { collections: scene.collections }),
    ...(scene.materials === undefined ? {} : { materials: scene.materials }),
    ...(scene.installedPlugins === undefined ? {} : { installedPlugins: scene.installedPlugins }),
  });
}

export function fromSceneDocument(document: FloorplanSceneDocument): PascalSaveScene {
  const installed = document.installedPlugins ?? [];
  return {
    nodes: document.nodes,
    rootNodeIds: document.rootNodeIds,
    ...(document.collections === undefined ? {} : { collections: document.collections }),
    ...(document.materials === undefined ? {} : { materials: document.materials }),
    installedPlugins: installed.includes(FLOORPLAN_EVENT_LAYOUT_PLUGIN_ID) ? installed : [...installed, FLOORPLAN_EVENT_LAYOUT_PLUGIN_ID],
  };
}
