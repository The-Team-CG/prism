import { sceneFromPlan, withoutEventAssignments } from "@prism/floorplan-scene";
import type { FloorplanSceneDocument } from "@prism/types";
import type { PreferencePlan } from "../data/preference-plan-repository";

export function hasPreferenceLayout(scene: FloorplanSceneDocument | null | undefined): scene is FloorplanSceneDocument {
  return Boolean(scene && Object.values(scene.nodes).some((node) => node.type.startsWith("prism-")));
}

export function openingScene(plan: PreferencePlan, officialScene: FloorplanSceneDocument | null, pascalVersion: string): FloorplanSceneDocument {
  if (hasPreferenceLayout(plan.scene)) return plan.scene;
  if (officialScene) return withoutEventAssignments(officialScene);
  if (plan.scene) return plan.scene;
  return sceneFromPlan({ name: plan.name, widthM: plan.widthM, heightM: plan.heightM, objects: [] }, pascalVersion);
}
