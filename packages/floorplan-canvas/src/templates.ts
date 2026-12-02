import type { FloorplanSceneDocument } from "@prism/types";

export interface FloorPlanTemplate {
  id: string;
  name: string;
  description?: string;
  venue?: string;
  venueRules?: string;
  widthM: number;
  heightM: number;
  pax: number;
  scene: FloorplanSceneDocument | null;
  createdAt: number;
}

export interface CreateTemplateInput {
  name: string;
  description?: string;
  venue?: string;
  venueRules?: string;
  pax: number;
  scene: FloorplanSceneDocument;
}
