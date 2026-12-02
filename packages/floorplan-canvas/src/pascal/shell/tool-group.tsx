"use client";

import { Fragment } from "react";
import { AppWindow, BrickWall, DoorOpen, Eraser, MousePointer2, Ruler, type LucideIcon } from "lucide-react";
import { selectWallDrawVariant, useEditor } from "@pascal-app/editor";

type EditorState = ReturnType<typeof useEditor.getState>;

type Tool = { id: string; label: string; hint: string; icon: LucideIcon; isActive(state: EditorState): boolean; arm(): void };

const building = (tool: string) => (state: EditorState) => state.mode === "build" && state.tool === tool;

const TOOLS: ReadonlyArray<Tool> = [
  {
    id: "select",
    label: "Select",
    hint: "Select (V)",
    icon: MousePointer2,
    isActive: (state) => state.mode === "select",
    arm: () => {
      useEditor.getState().armToolMode({ mode: "select" });
      useEditor.getState().setFloorplanSelectionTool("click");
    },
  },
  {
    id: "measure",
    label: "Measure",
    hint: "Measure (M)",
    icon: Ruler,
    isActive: (state) => state.mode === "build" && state.tool === "measurement",
    arm: () => {
      const editor = useEditor.getState();
      editor.setToolDefaults("measurement", { kind: "smart" });
      editor.setMode("build");
      editor.setTool("measurement");
    },
  },
  {
    id: "delete",
    label: "Delete",
    hint: "Delete (X)",
    icon: Eraser,
    isActive: (state) => state.mode === "delete",
    arm: () => useEditor.getState().armToolMode({ mode: "delete" }),
  },
  {
    id: "wall",
    label: "Wall",
    hint: "Wall: click to start, click to end each wall",
    icon: BrickWall,
    isActive: building("wall"),
    arm: () => {
      selectWallDrawVariant("walls");
      useEditor.getState().armToolMode({ mode: "build", tool: "wall" });
    },
  },
  {
    id: "door",
    label: "Door",
    hint: "Door: click a wall to place one",
    icon: DoorOpen,
    isActive: building("door"),
    arm: () => useEditor.getState().armToolMode({ mode: "build", tool: "door" }),
  },
  {
    id: "window",
    label: "Window",
    hint: "Window: click a wall to place one",
    icon: AppWindow,
    isActive: building("window"),
    arm: () => useEditor.getState().armToolMode({ mode: "build", tool: "window" }),
  },
];

export function ToolGroup() {
  const active = useEditor((state) => TOOLS.find((tool) => tool.isActive(state))?.id ?? null);
  return (
    <div role="group" aria-label="Tools" className="flex items-center gap-0.5">
      {TOOLS.map(({ id, label, hint, icon: Icon, arm }) => (
        <Fragment key={id}>
          {id === "wall" ? <span aria-hidden className="mx-1 h-5 w-px bg-border" /> : null}
          <button
            type="button"
            aria-pressed={active === id}
            aria-label={label}
            title={hint}
            onClick={arm}
            className="inline-grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground aria-pressed:bg-foreground aria-pressed:text-background"
          >
            <Icon className="size-4" aria-hidden />
          </button>
        </Fragment>
      ))}
    </div>
  );
}
