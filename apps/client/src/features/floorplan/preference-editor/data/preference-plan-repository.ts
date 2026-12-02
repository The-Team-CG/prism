import type { FloorplanSceneDocument, PrismFloorPlanSnapshot } from "@prism/types";
import { clientApi } from "@/lib/prism-api";

export type PreferencePlan = {
  name: string;
  widthM: number;
  heightM: number;
  scene: FloorplanSceneDocument | null;
  updatedAt: string;
};

function versionOf(plan: { id: string; updatedAt?: string }): string {
  if (!plan.updatedAt) throw new Error(`Floor plan ${plan.id} came back without its version`);
  return plan.updatedAt;
}

export async function loadPreferencePlan(planId: string): Promise<PreferencePlan> {
  const plan = await clientApi.floorplans.plan<PrismFloorPlanSnapshot>(planId);
  return { name: plan.name, widthM: plan.width, heightM: plan.height, scene: plan.scene ?? null, updatedAt: versionOf({ id: planId, updatedAt: plan.updatedAt }) };
}

export async function savePreferenceScene(planId: string, scene: FloorplanSceneDocument, expectedUpdatedAt: string): Promise<{ updatedAt: string }> {
  const saved = await clientApi.floorplans.savePlan<PrismFloorPlanSnapshot>(planId, { expectedUpdatedAt, scene });
  return { updatedAt: versionOf({ id: planId, updatedAt: saved.updatedAt }) };
}
