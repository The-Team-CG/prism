"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { acquireSceneReadOnlyLease, loadPlugin } from "@pascal-app/core";
import { Editor, getSavedSceneDocument, sceneLayout, useCameraHintFocus, useEditor, useSidebarStore, type SaveStatus } from "@pascal-app/editor";
import { builtinPlugin } from "@pascal-app/nodes";
import type { FloorplanSceneDocument, PrismPlanSheetDetails } from "@prism/types";
import { PrismFloorplanProvider, type PrismFloorplanContextValue } from "./editor-context";
import { prismEventLayoutPlugin } from "./event-layout-plugin";
import "./pascal-runtime";
import { PASCAL_VERSION, fromSceneDocument, toSceneDocument, type PascalSaveScene } from "./scene-document";
import { EditorFooter } from "./shell/editor-footer";
import { EditorHeader } from "./shell/editor-header";
import { LoadingRoom } from "./shell/loading-room";
import { LensOverlay } from "./shell/lens-overlay";
import { LensSwitch } from "./shell/lens-switch";
import { PlanMeasures } from "./shell/plan-measures";
import { PlanPanel } from "./shell/plan-panel";
import { SIDE_PANEL_TAB } from "./shell/side-panel";
import { ZoomControl } from "./shell/zoom-control";
import { prismLens } from "./lens";
import { PiecePlacement } from "./tools/piece-placement";
import { hostState } from "./inspector/host-state";
import { SeatedGuestsFooter } from "./inspector/seated-guests-footer";

export type PrismFloorplanEditorProps = Omit<PrismFloorplanContextValue, "readOnly"> & {
  scene: FloorplanSceneDocument;
  readOnly: boolean;
  onSave(document: FloorplanSceneDocument): Promise<unknown>;
  onSubmit?(document: FloorplanSceneDocument): Promise<unknown>;
  submitLabel?: string;
  onSaveTemplate?(document: FloorplanSceneDocument, name: string): Promise<unknown>;
  onBack(): void;
  eventName?: string;
  draftName?: string;
  draftStatus?: string;
  sheetDetails?: PlanSheetFacts;
};

export type PlanSheetFacts = Pick<PrismPlanSheetDetails, "eventDate" | "venue" | "status" | "approvedAt">;

(globalThis as { __PRISM_HOST__?: boolean }).__PRISM_HOST__ = true;

const SIDE_PANEL_TABS = [SIDE_PANEL_TAB];

const PASCAL_OLD_COLUMN_WIDTH = 360;
const PANEL_WIDTH = 288;

let pluginsLoaded: Promise<void> | null = null;

function loadPlugins(): Promise<void> {
  pluginsLoaded ??= (async () => {
    await loadPlugin(builtinPlugin);
    await loadPlugin(prismEventLayoutPlugin);
  })();
  return pluginsLoaded;
}

function currentDocument(): FloorplanSceneDocument {
  const { nodes, rootNodeIds, collections, materials, installedPlugins } = getSavedSceneDocument();
  return toSceneDocument({ nodes, rootNodeIds, collections, materials, installedPlugins }, PASCAL_VERSION);
}

const SMALL_SCREEN = "(max-width: 767px)";

function subscribeSmallScreen(onChange: () => void) {
  const query = window.matchMedia(SMALL_SCREEN);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

const useSmallScreen = () => useSyncExternalStore(subscribeSmallScreen, () => window.matchMedia(SMALL_SCREEN).matches, () => false);

function usePluginsReady() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active = true;
    void loadPlugins().then(() => {
      if (active) setReady(true);
    });
    return () => {
      active = false;
    };
  }, []);
  return ready;
}

export function PrismFloorplanEditor(props: PrismFloorplanEditorProps) {
  const { scene, onSave, onSubmit, onSaveTemplate, submitLabel, onBack, eventName, draftName, draftStatus, sheetDetails } = props;
  const { guests, suppliers, seating, guestCount, saveState, saveMessage = null, onRetrySave, onReload, presentation = false } = props;
  const ready = usePluginsReady();
  const smallScreen = useSmallScreen();
  const readOnly = props.readOnly || smallScreen;
  const [pascalStatus, setPascalStatus] = useState<SaveStatus>("idle");
  const [initialScene] = useState(scene);
  const onLoad = useCallback(async () => fromSceneDocument(initialScene), [initialScene]);
  const save = useCallback(
    async (saved: PascalSaveScene) => {
      if (props.readOnly) return;
      await onSave(toSceneDocument(saved, PASCAL_VERSION));
    },
    [onSave, props.readOnly],
  );
  const context = useMemo<PrismFloorplanContextValue>(
    () => ({ readOnly, guests, suppliers, seating, guestCount, saveState, saveMessage, onRetrySave, onReload, presentation }),
    [readOnly, guests, suppliers, seating, guestCount, saveState, saveMessage, onRetrySave, onReload, presentation],
  );

  useEffect(() => (readOnly ? acquireSceneReadOnlyLease() : undefined), [readOnly]);
  useEffect(() => useCameraHintFocus.getState().focus([]), []);
  useEffect(() => prismLens.set("layout"), []);
  useEffect(() => {
    if (!ready) return;
    const showPlan = () => {
      const editor = useEditor.getState();
      editor.setPhase("building");
      editor.setViewLayout(sceneLayout("2d"));
    };
    showPlan();
    return useEditor.persist.onFinishHydration(showPlan);
  }, [ready]);
  useEffect(() => {
    if (useSidebarStore.getState().chatWidth === PASCAL_OLD_COLUMN_WIDTH) useSidebarStore.getState().setChatWidth(PANEL_WIDTH);
  }, []);
  useEffect(() => {
    if (!seating.allowed && prismLens.get() === "seating") prismLens.set("layout");
    hostState.setFacts({ seatingAllowed: seating.allowed, readOnly });
  }, [seating.allowed, readOnly]);

  const header = (
    <EditorHeader
      onBack={onBack}
      currentDocument={currentDocument}
      onSubmit={onSubmit}
      onSaveTemplate={onSaveTemplate}
      submitLabel={submitLabel}
      pascalStatus={pascalStatus}
      eventName={eventName}
      draftName={draftName}
      draftStatus={draftStatus}
      sheetDetails={sheetDetails}
    />
  );
  return (
    <PrismFloorplanProvider value={context}>
      <div className="prism-pascal-editor flex h-dvh w-full flex-col">
        {smallScreen && !props.readOnly ? (
          <p role="note" className="shrink-0 bg-muted px-4 py-2 text-center text-sm text-foreground">
            Edit on a laptop
          </p>
        ) : null}
        <div className="min-h-0 flex-1">
          {ready ? (
            <Editor
              layoutVersion="v2"
              projectId={null}
              sidebarTabs={SIDE_PANEL_TABS}
              columnTabId={SIDE_PANEL_TAB.id}
              sideMenu={false}
              dockInspector
              inspectorEmpty={<PlanPanel />}
              toolDock={false}
              viewBar={false}
              navbarSlot={header}
              sceneOverlay={
                <>
                  <LensSwitch />
                  <ZoomControl />
                </>
              }
              floorplanSceneSlot={
                <>
                  <LensOverlay />
                  <PlanMeasures />
                </>
              }
              inspectorFooter={<SeatedGuestsFooter />}
              loadingSlot={<LoadingRoom />}
              onLoad={onLoad}
              onSave={save}
              onSaveStatusChange={setPascalStatus}
            />
          ) : (
            <div className="flex h-full flex-col">
              {header}
              <LoadingRoom />
            </div>
          )}
        </div>
        {ready ? <EditorFooter /> : null}
        {ready ? <PiecePlacement /> : null}
      </div>
    </PrismFloorplanProvider>
  );
}
