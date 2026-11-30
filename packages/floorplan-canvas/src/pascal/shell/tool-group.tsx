"use client";

import { Fragment } from "react";
import { AppWindow, BrickWall, DoorOpen, Eraser, MousePointer2, Ruler, type LucideIcon } from "lucide-react";
import { selectWallDrawVariant, useEditor } from "@pascal-app/editor";

type EditorState = ReturnType<typeof useEditor.getState>;

type Tool = { id: string; label: string; hint: string; icon: LucideIcon; isActive(state: EditorState): boolean; arm(): void };

const building = (tool: string) => (state: EditorState) => state.mode === "build" && state.tool === tool;

/**
 * The tools a planner works the plan with. Select, Measure and Delete answer to Pascal's own keys (V, M, X). Wall, Door
 * and Window shape the venue itself: a wall is drawn one segment at a time, so a planner can add a partition or close a
 * room, and a door or window is dropped onto a wall, where Pascal keeps it. Existing walls are edited by selecting them.
 */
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
      // One wall at a time, not Pascal's rectangle room, which would also lay a floor and a ceiling.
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

/** The plan's tools, in the top bar where Pascal's floating tool dock used to be. The armed tool is in ink. */
export function ToolGroup() {
  const active = useEditor((state) => TOOLS.find((tool) => tool.isActive(state))?.id ?? null);
  return (
    <div role="group" aria-label="Tools" className="flex items-center gap-0.5">
      {TOOLS.map(({ id, label, hint, icon: Icon, arm }) => (
        <Fragment key={id}>
          {/* The venue's own tools sit apart from the tools that work on whatever is placed. */}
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
