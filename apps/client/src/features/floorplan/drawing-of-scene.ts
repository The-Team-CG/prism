import { planDrawing, roomSize, type PlanDrawing } from "@prism/floorplan-scene/plan-drawing";
import type { FloorplanSceneDocument } from "@prism/types";

export function drawingOfScene(scene: FloorplanSceneDocument | null | undefined): PlanDrawing | null {
  return scene && roomSize(scene) ? planDrawing(scene) : null;
}
