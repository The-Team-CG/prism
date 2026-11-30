"use client";

import type { PrismClientFloorPlanAnnotation, PrismPlanSheetDetails } from "@prism/types";
import { PlanSheetView } from "@/features/floorplan/plan-sheet-view";
import { anchorFromRoomPoint, roomPointFromAnchor, type AnnotationAnchor, type ReviewRoom } from "../model/floorplan-annotation-geometry";

/**
 * The submitted official layout as its plan sheet, read-only. Clicking the plan places a pin for a new note; saved notes
 * show as numbered pins in the order they are listed under the plan.
 */
export function FloorplanReviewCanvas({ room, details, annotations, pending, canPlace, onPlace }: {
  room: ReviewRoom;
  details: PrismPlanSheetDetails;
  annotations: PrismClientFloorPlanAnnotation[];
  pending: AnnotationAnchor | null;
  canPlace: boolean;
  onPlace: (anchor: AnnotationAnchor) => void;
}) {
  const pinRadius = Math.max(room.room.width, room.room.depth) * 0.018;

  function place(point: { x: number; y: number }) {
    if (canPlace) onPlace(anchorFromRoomPoint(room, point.x, point.y));
  }

  const pendingPoint = pending ? roomPointFromAnchor(room, pending) : null;
  return (
    <PlanSheetView
      scene={room.scene}
      details={details}
      label="Official floorplan. Click to pin a note."
      testId="floorplan-review-canvas"
      onPlanClick={place}
      className={"w-full rounded-md border border-border bg-background " + (canPlace ? "cursor-crosshair" : "")}
    >
      {annotations.map((annotation, index) => {
        if (annotation.anchorX === undefined || annotation.anchorY === undefined) return null;
        const at = roomPointFromAnchor(room, { x: annotation.anchorX, y: annotation.anchorY });
        return (
          <g key={annotation.id} data-testid="saved-pin">
            <circle cx={at.x} cy={at.y} r={pinRadius} fill="#C01867" />
            <text x={at.x} y={at.y + pinRadius * 0.4} textAnchor="middle" fontSize={pinRadius * 1.2} fill="#FFFFFF">{index + 1}</text>
          </g>
        );
      })}
      {pendingPoint ? <circle data-testid="pending-pin" cx={pendingPoint.x} cy={pendingPoint.y} r={pinRadius} fill="none" stroke="#C01867" strokeWidth={pinRadius * 0.35} /> : null}
    </PlanSheetView>
  );
}
