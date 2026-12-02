"use client";

import { PrismFloorplanEditor } from "@prism/floorplan-canvas/editor";
import type { FloorplanSceneDocument, PrismPlanSheetDetails } from "@prism/types";

const NONE: never[] = [];
const SEATING = { allowed: false, reason: "PMCM seats guests on the official layout." };
const ignore = async () => undefined;
const nothing = () => undefined;

export function OfficialLayoutViewer({ scene, eventName, draftName, draftStatus, sheetDetails, onBack }: {
  scene: FloorplanSceneDocument;
  eventName: string;
  draftName: string;
  draftStatus: string;
  sheetDetails: PrismPlanSheetDetails;
  onBack: () => void;
}) {
  return (
    <PrismFloorplanEditor
      scene={scene}
      readOnly
      presentation
      onSave={ignore}
      onBack={onBack}
      eventName={eventName}
      draftName={draftName}
      draftStatus={draftStatus}
      sheetDetails={sheetDetails}
      guests={NONE}
      suppliers={NONE}
      seating={SEATING}
      guestCount={0}
      saveState="saved"
      onRetrySave={nothing}
      onReload={nothing}
    />
  );
}
