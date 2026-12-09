"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { CircleHelp, Maximize, Minus, Plus, RotateCcw, RotateCw, ScanEye } from "lucide-react";
import { emitter, type CameraPose } from "@pascal-app/core";
import { floorplanZoom, subscribeCameraPose, useEditor, visibleScene } from "@pascal-app/editor";
import { ZOOM_STEP, frameRoom, roomBounds, roomOffScreen, toggleViewFromAbove, turnLeft, turnRight, zoomCamera } from "./camera-navigation";

const PROMPT_DELAY_MS = 600;
const floating = "pointer-events-auto rounded-[11px] bg-background/90 shadow-[0_0_0_1px_rgb(24_19_26/0.08),0_4px_16px_rgb(24_19_26/0.08)] backdrop-blur";
const iconButton = "inline-grid size-7 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground";

const HELP: Record<"plan" | "room", ReadonlyArray<[string, string]>> = {
  plan: [
    ["Move the plan", "Hold Space and drag, or drag with the middle button"],
    ["Zoom", "Scroll, or pinch on a trackpad"],
    ["Turn the plan", "Right-drag"],
  ],
  room: [
    ["Look around", "Right-drag, or click with two fingers and drag on a trackpad"],
    ["Move the view", "Hold Space and drag, or use W A S D"],
    ["Zoom", "Scroll, or pinch on a trackpad"],
  ],
};

function NavButton({ label, onClick, children }: { label: string; onClick(): void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className={iconButton}>
      {children}
    </button>
  );
}

const Divider = () => <span aria-hidden className="mx-0.5 h-4 w-px bg-border" />;

function useLatestPose() {
  const pose = useRef<CameraPose | null>(null);
  useEffect(() => subscribeCameraPose((next) => (pose.current = next)), []);
  return pose;
}

function HelpCard({ mode, onClose }: { mode: "plan" | "room"; onClose(): void }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div role="dialog" aria-label="How to move around" className={`absolute bottom-full right-0 mb-2 w-64 p-3 text-xs ${floating}`}>
      <p className="mb-2 text-[12.5px] font-semibold text-foreground">{mode === "room" ? "Moving around in 3D" : "Moving around the plan"}</p>
      <dl className="space-y-1.5">
        {HELP[mode].map(([action, how]) => (
          <div key={action}>
            <dt className="font-semibold text-foreground">{action}</dt>
            <dd className="text-muted-foreground">{how}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function NavigationBar() {
  const scene = useEditor(visibleScene);
  const percent = useSyncExternalStore(floorplanZoom.subscribe, floorplanZoom.percent, floorplanZoom.percent);
  const planAttached = useSyncExternalStore(floorplanZoom.subscribe, floorplanZoom.attached, () => false);
  const pose = useLatestPose();
  const [helpOpen, setHelpOpen] = useState(false);
  const plan = scene === "2d";
  if (plan && !planAttached) return null;
  const zoom = (factor: number) => (plan ? floorplanZoom.zoomBy(factor) : zoomCamera(pose.current, factor));
  return (
    <div role="toolbar" aria-label="Move around" className={`absolute bottom-3 right-3 z-20 flex items-center p-[3px] ${floating}`}>
      <NavButton label="Zoom out" onClick={() => zoom(1 / ZOOM_STEP)}>
        <Minus className="size-3.5" aria-hidden />
      </NavButton>
      {plan ? <span className="w-11 text-center text-xs font-medium tabular-nums text-foreground">{percent}%</span> : null}
      <NavButton label="Zoom in" onClick={() => zoom(ZOOM_STEP)}>
        <Plus className="size-3.5" aria-hidden />
      </NavButton>
      {plan ? null : (
        <>
          <Divider />
          <NavButton label="Turn left" onClick={turnLeft}>
            <RotateCcw className="size-3.5" aria-hidden />
          </NavButton>
          <NavButton label="Turn right" onClick={turnRight}>
            <RotateCw className="size-3.5" aria-hidden />
          </NavButton>
          <NavButton label="View from above" onClick={toggleViewFromAbove}>
            <ScanEye className="size-3.5" aria-hidden />
          </NavButton>
        </>
      )}
      <Divider />
      <button type="button" onClick={() => (plan ? floorplanZoom.fit() : frameRoom())} className="inline-flex h-7 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-foreground hover:bg-muted">
        <Maximize className="size-3.5" aria-hidden />
        Fit room
      </button>
      <Divider />
      <div className="relative">
        <button
          type="button"
          aria-label="How to move around"
          title="How to move around"
          aria-expanded={helpOpen}
          onClick={() => setHelpOpen((open) => !open)}
          className={`${iconButton} ${helpOpen ? "bg-primary/10 text-primary" : ""}`}
        >
          <CircleHelp className="size-3.5" aria-hidden />
        </button>
        {helpOpen ? <HelpCard mode={plan ? "plan" : "room"} onClose={() => setHelpOpen(false)} /> : null}
      </div>
    </div>
  );
}

export function RoomOffScreenPrompt() {
  const roomShown = useEditor((state) => visibleScene(state) !== "2d");
  const [offScreen, setOffScreen] = useState(false);
  useEffect(() => {
    if (!roomShown) return;
    let moved = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onMoved = () => (moved = true);
    const onFramed = () => {
      moved = false;
      clearTimeout(timer);
      setOffScreen(false);
    };
    emitter.on("camera-controls:interaction-start", onMoved);
    emitter.on("camera-controls:fit-scene", onFramed);
    const unsubscribe = subscribeCameraPose((pose) => {
      clearTimeout(timer);
      timer = setTimeout(() => setOffScreen(moved && roomOffScreen(pose, roomBounds())), PROMPT_DELAY_MS);
    });
    return () => {
      clearTimeout(timer);
      setOffScreen(false);
      unsubscribe();
      emitter.off("camera-controls:interaction-start", onMoved);
      emitter.off("camera-controls:fit-scene", onFramed);
    };
  }, [roomShown]);
  if (!roomShown || !offScreen) return null;
  return (
    <div role="status" className="pointer-events-auto absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-3 rounded-full bg-foreground py-1.5 pl-4 pr-1.5 text-xs text-background shadow-[0_6px_20px_rgb(23_18_22/0.25)]">
      The room is off screen
      <button type="button" onClick={frameRoom} className="rounded-full bg-background px-3 py-1 font-semibold text-foreground">
        Bring it back
      </button>
    </div>
  );
}
