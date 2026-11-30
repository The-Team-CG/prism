"use client";

import type { PrismPlanSheetDetails } from "@prism/types";
import type { ClientPlanLayout } from "./snapshot-project";
import { drawingOfScene } from "./drawing-of-scene";
import { PlanSheetView } from "./plan-sheet-view";

/** The official layout, read-only, as its plan sheet. A layout saved without a scene is published but has nothing to draw yet. */
export function OfficialLayoutDrawing({ layout, details, className }: { layout: ClientPlanLayout; details: PrismPlanSheetDetails; className?: string }) {
  if (!layout.scene || !drawingOfScene(layout.scene)) {
    return <p className="px-8 py-10 text-center text-sm text-muted-foreground">This official layout record is published; room details will appear after the next update.</p>;
  }
  return <PlanSheetView scene={layout.scene} details={details} label={`Official layout: ${layout.name}`} className={className} />;
}
