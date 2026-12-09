"use client";

import { ChevronRight, Eye, EyeOff, Lock, LockOpen } from "lucide-react";
import { useScene, type AnyNode } from "@pascal-app/core";
import { useViewer } from "@pascal-app/viewer";
import { hideRefusal, type LayerStack } from "./layer-groups";
import { pieceDetail, pieceTitle, seatsOf, type LayerNode } from "./piece-kind";

export const TILE_STACK_MIN = 7;
const TILES_SHOWN = 18;

export type RowContext = {
  nodeOf(id: string): LayerNode;
  isSelected(id: string): boolean;
  editable: boolean;
  venue: boolean;
  onRefused(message: string): void;
};

const select = (id: string) => useViewer.getState().setSelection({ selectedIds: [id as AnyNode["id"]] });
const update = (id: string, patch: Record<string, unknown>) => useScene.getState().updateNode(id as AnyNode["id"], patch as Partial<AnyNode>);
const iconButton = "rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground";

function RowControls({ node, title, venue, onRefused }: { node: LayerNode; title: string; venue: boolean; onRefused(message: string): void }) {
  if (venue) return null;
  const visible = node.visible !== false;
  const locked = node.locked === true;
  const toggleVisible = () => {
    const refusal = visible ? hideRefusal(node) : null;
    if (refusal) return onRefused(refusal);
    update(node.id, { visible: !visible });
  };
  return (
    <span className="flex shrink-0 items-center">
      <button type="button" onClick={toggleVisible} aria-label={visible ? `Hide ${title}` : `Show ${title}`} className={iconButton}>
        {visible ? <Eye className="size-3.5" aria-hidden /> : <EyeOff className="size-3.5" aria-hidden />}
      </button>
      <button type="button" onClick={() => update(node.id, { locked: !locked })} aria-label={locked ? `Unlock ${title}` : `Lock ${title}`} className={iconButton}>
        {locked ? <Lock className="size-3.5" aria-hidden /> : <LockOpen className="size-3.5" aria-hidden />}
      </button>
    </span>
  );
}

export function LayerRow({ id, kind, context, inset = false }: { id: string; kind: string; context: RowContext; inset?: boolean }) {
  const node = context.nodeOf(id);
  const title = pieceTitle(node, kind);
  const visible = node.visible !== false;
  const selected = context.isSelected(id);
  const detail = visible ? pieceDetail(node) : "Hidden";
  return (
    <li className={`group flex h-8 items-center gap-1 rounded-md pr-1 ${inset ? "ml-4" : ""} ${selected ? "bg-primary/5 shadow-[inset_2px_0_0_var(--primary)]" : "hover:bg-muted"}`}>
      <button type="button" onClick={() => select(id)} aria-current={selected || undefined} className="flex min-w-0 flex-1 items-center gap-2 self-stretch pl-2 text-left text-[13px]">
        <span className={`min-w-0 flex-1 truncate ${visible ? "text-foreground" : "text-muted-foreground"}`}>{title}</span>
        {detail ? <span className="shrink-0 text-[11.5px] tabular-nums text-muted-foreground">{detail}</span> : null}
      </button>
      {context.editable ? (
        <span className={selected ? "" : "hidden group-hover:block group-focus-within:block"}>
          <RowControls node={node} title={title} venue={context.venue} onRefused={context.onRefused} />
        </span>
      ) : node.locked === true && !context.venue ? (
        <Lock className="mx-1 size-3.5 text-muted-foreground" aria-label="Locked" />
      ) : null}
    </li>
  );
}

function tileTone(node: LayerNode): string {
  if (node.visible === false) return "border border-dashed border-border text-muted-foreground";
  const { seats, seated } = seatsOf(node);
  if (node.type !== "prism-table" || seats === 0) return "border border-border bg-card text-foreground";
  if (seated >= seats) return "bg-success-soft text-success";
  if (seated > 0) return "bg-attention-soft text-attention";
  return "border border-border bg-card text-foreground";
}

function tileLabel(node: LayerNode, index: number): string {
  return node.type === "prism-table" && typeof node.number === "number" ? String(node.number) : String(index + 1);
}

function StackTiles({ stack, context, showAll, onShowAll }: { stack: LayerStack; context: RowContext; showAll: boolean; onShowAll(): void }) {
  const selectedIndex = stack.nodeIds.findIndex(context.isSelected);
  const expanded = showAll || selectedIndex >= TILES_SHOWN || stack.nodeIds.length <= TILES_SHOWN;
  const shown = expanded ? stack.nodeIds : stack.nodeIds.slice(0, TILES_SHOWN);
  const selectedId = selectedIndex >= 0 ? stack.nodeIds[selectedIndex]! : null;
  return (
    <div className="pb-1">
      <ul className="ml-4 grid grid-cols-6 gap-1 py-1 pr-1" aria-label={`${stack.kind}, ${stack.nodeIds.length}`}>
        {shown.map((id, index) => {
          const node = context.nodeOf(id);
          const title = pieceTitle(node, stack.kind);
          const selected = id === selectedId;
          return (
            <li key={id}>
              <button
                type="button"
                title={title}
                aria-label={title}
                aria-current={selected || undefined}
                onClick={() => select(id)}
                className={`grid h-7 w-full place-items-center rounded-md text-[11px] font-semibold tabular-nums ${tileTone(node)} ${selected ? "outline-2 outline-offset-1 outline-primary" : ""}`}
              >
                {tileLabel(node, index)}
              </button>
            </li>
          );
        })}
      </ul>
      {expanded ? null : (
        <button type="button" onClick={onShowAll} className="ml-4 px-1 py-1 text-[11.5px] font-semibold text-primary">
          Show all {stack.nodeIds.length}
        </button>
      )}
      {selectedId ? (
        <ul>
          <LayerRow id={selectedId} kind={stack.kind} context={context} inset />
        </ul>
      ) : null}
    </div>
  );
}

export function StackView({ stack, context, open, onToggle, showAll, onShowAll }: {
  stack: LayerStack;
  context: RowContext;
  open: boolean;
  onToggle(): void;
  showAll: boolean;
  onShowAll(): void;
}) {
  if (stack.nodeIds.length === 1) return <LayerRow id={stack.nodeIds[0]!} kind={stack.kind} context={context} />;
  return (
    <li>
      <button type="button" aria-expanded={open} onClick={onToggle} className="flex h-8 w-full items-center gap-2 rounded-md pl-2 pr-2 text-left text-[13px] hover:bg-muted">
        <ChevronRight className={`-ml-1 size-3 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-90" : ""}`} aria-hidden />
        <span className="min-w-0 truncate text-foreground">{stack.kind}</span>
        <span className="shrink-0 font-semibold tabular-nums text-muted-foreground">×{stack.nodeIds.length}</span>
        {stack.detail ? <span className="ml-auto shrink-0 text-[11.5px] tabular-nums text-muted-foreground">{stack.detail}</span> : null}
      </button>
      {open && stack.nodeIds.length >= TILE_STACK_MIN ? <StackTiles stack={stack} context={context} showAll={showAll} onShowAll={onShowAll} /> : null}
      {open && stack.nodeIds.length < TILE_STACK_MIN ? (
        <ul>
          {stack.nodeIds.map((id) => (
            <LayerRow key={id} id={id} kind={stack.kind} context={context} inset />
          ))}
        </ul>
      ) : null}
    </li>
  );
}
