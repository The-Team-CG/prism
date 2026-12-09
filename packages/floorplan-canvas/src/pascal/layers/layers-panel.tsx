"use client";

import { useState, type ComponentType } from "react";
import { Armchair, ChevronRight, Circle, Flower2, Lightbulb, Presentation, Search, Shapes, ShieldAlert, Square, SquareDashed, Tent, UtensilsCrossed } from "lucide-react";
import { useViewer } from "@pascal-app/viewer";
import { usePrismFloorplan } from "../editor-context";
import { useLiveScene } from "../shell/use-live-scene";
import { layerGroups, type LayerGroup } from "./layer-groups";
import { LayerRow, StackView, TILE_STACK_MIN, type RowContext } from "./layer-rows";
import { VENUE_SECTION, pieceKind, pieceTitle, type LayerNode } from "./piece-kind";

const SECTION_ICONS: Readonly<Record<string, ComponentType<{ className?: string }>>> = {
  Venue: Square,
  Tables: Circle,
  "Seating blocks": Armchair,
  "Stage & floor": Presentation,
  "Food & bar": UtensilsCrossed,
  "AV & lighting": Lightbulb,
  Décor: Flower2,
  "Outdoor & services": Tent,
  "Safety & guest flow": ShieldAlert,
  Zones: SquareDashed,
};

type Toggles = Readonly<Record<string, boolean>>;

function matches(node: LayerNode, group: LayerGroup, words: readonly string[]): boolean {
  const { kind } = pieceKind(node);
  const haystack = `${group.label} ${kind} ${pieceTitle(node, kind)}`.toLowerCase();
  return words.every((word) => haystack.includes(word));
}

function GroupHeader({ group, open, onToggle }: { group: LayerGroup; open: boolean; onToggle?: () => void }) {
  const Icon = SECTION_ICONS[group.label] ?? Shapes;
  return (
    <button type="button" aria-expanded={onToggle ? open : undefined} onClick={onToggle} className="flex h-9 w-full items-center gap-2 px-3 text-left text-[12.5px] font-semibold text-foreground">
      <ChevronRight className={`size-3.5 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-90" : ""}`} aria-hidden />
      <span className="grid size-5 shrink-0 place-items-center rounded-[5px] bg-muted text-muted-foreground">
        <Icon className="size-3" aria-hidden />
      </span>
      {group.label}
      <span className="ml-auto truncate pl-2 text-[11.5px] font-medium tabular-nums text-muted-foreground">{group.meta}</span>
    </button>
  );
}

export function LayersPanel() {
  const { readOnly } = usePrismFloorplan();
  const scene = useLiveScene();
  const selectedIds = useViewer((state) => state.selection.selectedIds) as readonly string[];
  const [refusal, setRefusal] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [groupToggles, setGroupToggles] = useState<Toggles>({});
  const [stackToggles, setStackToggles] = useState<Toggles>({});
  const [shownAll, setShownAll] = useState<Toggles>({});
  const groups = layerGroups(scene);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const isSelected = (id: string) => selectedIds.includes(id);
  const contextFor = (group: LayerGroup): RowContext => ({
    nodeOf: (id) => scene.nodes[id] as LayerNode,
    isSelected,
    editable: !readOnly,
    venue: group.label === VENUE_SECTION,
    onRefused: setRefusal,
  });
  const groupOpen = (group: LayerGroup) => groupToggles[group.id] ?? (group.label !== VENUE_SECTION || group.nodeIds.some(isSelected));
  const stackOpen = (key: string, nodeIds: readonly string[], big: boolean) => stackToggles[key] ?? (big || nodeIds.some(isSelected));
  const flip = (set: (update: (current: Toggles) => Toggles) => void, key: string, current: boolean) => set((toggles) => ({ ...toggles, [key]: !current }));

  const searching = words.length > 0;
  const found = searching
    ? groups.map((group) => ({ group, ids: group.nodeIds.filter((id) => matches(scene.nodes[id] as LayerNode, group, words)) })).filter(({ ids }) => ids.length > 0)
    : [];

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="space-y-2 px-3 pb-2">
        <label className="flex h-8 items-center gap-2 rounded-lg bg-muted px-2.5 text-[13px]">
          <Search className="size-3.5 text-muted-foreground" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Find anything in the room"
            aria-label="Find anything in the room"
            className="w-full bg-transparent text-foreground outline-none placeholder:text-muted-foreground"
          />
        </label>
        {refusal ? (
          <p role="alert" className="rounded-md bg-destructive/10 px-2.5 py-1.5 text-xs text-destructive">
            {refusal}
          </p>
        ) : null}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto pb-3">
        {groups.length === 0 ? <p className="px-3 text-sm text-muted-foreground">Nothing in the room yet.</p> : null}
        {searching && found.length === 0 && groups.length > 0 ? <p className="px-3 text-sm text-muted-foreground">Nothing matches “{query}”.</p> : null}
        {searching
          ? found.map(({ group, ids }) => (
              <section key={group.id} aria-label={group.label} className="border-t border-border">
                <GroupHeader group={group} open />
                <ul className="space-y-px px-2">
                  {ids.map((id) => (
                    <LayerRow key={id} id={id} kind={pieceKind(scene.nodes[id] as LayerNode).kind} context={contextFor(group)} />
                  ))}
                </ul>
              </section>
            ))
          : groups.map((group) => {
              const open = groupOpen(group);
              const context = contextFor(group);
              return (
                <section key={group.id} aria-label={group.label} className="border-t border-border">
                  <GroupHeader group={group} open={open} onToggle={() => flip(setGroupToggles, group.id, open)} />
                  {open ? (
                    <ul className="space-y-px px-2 pb-2">
                      {group.stacks.map((stack) => {
                        const expanded = stackOpen(stack.key, stack.nodeIds, stack.nodeIds.length >= TILE_STACK_MIN);
                        return (
                          <StackView
                            key={stack.key}
                            stack={stack}
                            context={context}
                            open={expanded}
                            onToggle={() => flip(setStackToggles, stack.key, expanded)}
                            showAll={shownAll[stack.key] === true}
                            onShowAll={() => setShownAll((current) => ({ ...current, [stack.key]: true }))}
                          />
                        );
                      })}
                    </ul>
                  ) : null}
                </section>
              );
            })}
      </div>
    </div>
  );
}
