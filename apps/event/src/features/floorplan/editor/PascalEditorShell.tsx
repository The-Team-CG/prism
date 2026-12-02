"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { PrismFloorplanEditor, type PrismFloorplanEditorProps } from "@prism/floorplan-canvas/editor";
import type { FloorplanSceneDocument, PrismEventPrivacy, PrismFloorplanSeatingGuest, PrismFloorplanSupplier, PrismUserRole } from "@prism/types";
import { isFloorplanEditorReadOnly } from "./model/editor-access";
import { seatingFor } from "./model/seating";
import type { SceneSaver } from "./use-cases/scene-saver";
import { addTemplate } from "./data/templates-repository";

export type PascalEditorShellProps = {
  scene: FloorplanSceneDocument;
  role: PrismUserRole;
  screenReadOnly: boolean;
  guests: PrismFloorplanSeatingGuest[];
  suppliers: PrismFloorplanSupplier[];
  pax: number;
  eventPrivacy: PrismEventPrivacy | undefined;
  saver: SceneSaver;
  onSubmit(scene: FloorplanSceneDocument): Promise<unknown>;
  onReload(): void;
  onBack(): void;
  eventName?: string;
  draftName?: string;
  draftStatus?: string;
  sheetDetails?: PrismFloorplanEditorProps["sheetDetails"];
};

const ignoreSave = async () => undefined;

export function PascalEditorShell(props: PascalEditorShellProps) {
  const { scene: storedScene, role, screenReadOnly, guests, suppliers, pax, eventPrivacy, saver, onSubmit, onReload, onBack, eventName, draftName, draftStatus, sheetDetails } = props;
  const readOnly = isFloorplanEditorReadOnly(screenReadOnly, role);
  const [scene] = useState(() => storedScene);
  const seating = useMemo(() => seatingFor(pax, eventPrivacy), [pax, eventPrivacy]);
  const save = useCallback((document: FloorplanSceneDocument) => saver.save(document), [saver]);
  const saveTemplate = useCallback((document: FloorplanSceneDocument, name: string) => addTemplate({ name, venue: name, pax, scene: document }), [pax]);
  const saveState = useSyncExternalStore(saver.subscribe, saver.state, saver.state);
  const saveMessage = useSyncExternalStore(saver.subscribe, saver.error, saver.error);
  const retry = useCallback(() => void saver.retry(), [saver]);

  return (
    <PrismFloorplanEditor
      scene={scene}
      readOnly={readOnly}
      onSave={readOnly ? ignoreSave : save}
      onSubmit={readOnly ? undefined : onSubmit}
      onSaveTemplate={readOnly ? undefined : saveTemplate}
      onBack={onBack}
      eventName={eventName}
      draftName={draftName}
      draftStatus={draftStatus}
      sheetDetails={sheetDetails}
      guests={guests}
      suppliers={suppliers}
      seating={seating}
      guestCount={pax}
      saveState={saveState}
      saveMessage={saveMessage}
      onRetrySave={retry}
      onReload={onReload}
    />
  );
}
