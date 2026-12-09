import type { FloorplanSceneDocument } from "@prism/types";
import { SECTION_ORDER, VENUE_SECTION, pieceDetail, pieceKind, plural, seatsOf, type LayerNode } from "./piece-kind";

export type LayerStack = { key: string; kind: string; nodeIds: string[]; detail: string | null };
export type LayerGroup = { id: string; label: string; nodeIds: string[]; stacks: LayerStack[]; meta: string };

const LISTED_TYPES = new Set(["wall", "door", "window", "column"]);
const isListed = (node: LayerNode) => LISTED_TYPES.has(node.type) || node.type.startsWith("prism-");

function seatTotals(nodes: readonly LayerNode[]) {
  return nodes.reduce((total, node) => {
    const { seats, seated } = seatsOf(node);
    return { seats: total.seats + seats, seated: total.seated + seated };
  }, { seats: 0, seated: 0 });
}

function stackDetail(nodes: readonly LayerNode[]): string | null {
  const { seats, seated } = seatTotals(nodes);
  if (nodes[0]?.type === "prism-table" && seats > 0) return `${seated}/${seats}`;
  if (nodes[0]?.type === "prism-seating-block") return `${seats} seats`;
  const details = new Set(nodes.map(pieceDetail));
  return details.size === 1 ? [...details][0]! : null;
}

function groupMeta(label: string, nodes: readonly LayerNode[], stacks: readonly LayerStack[]): string {
  if (label === VENUE_SECTION) return stacks.map((stack) => plural(stack.nodeIds.length, stack.kind)).join(" · ");
  const { seats, seated } = seatTotals(nodes);
  if (label === "Tables" && seats > 0) return `${seated} / ${seats} seated`;
  if (label === "Seating blocks" && seats > 0) return `${seats} seats`;
  return String(nodes.length);
}

const tableNumber = (node: LayerNode) => (typeof node.number === "number" ? node.number : Number.MAX_SAFE_INTEGER);

export function layerGroups(scene: FloorplanSceneDocument): LayerGroup[] {
  const nodes = (Object.values(scene.nodes) as LayerNode[]).filter(isListed).sort((a, b) => tableNumber(a) - tableNumber(b));
  const sections = new Map<string, Map<string, LayerNode[]>>();
  for (const node of nodes) {
    const { section, kind } = pieceKind(node);
    const kinds = sections.get(section) ?? new Map<string, LayerNode[]>();
    kinds.set(kind, [...(kinds.get(kind) ?? []), node]);
    sections.set(section, kinds);
  }
  return SECTION_ORDER.filter((label) => sections.has(label)).map((label) => {
    const kinds = sections.get(label)!;
    const stacks = [...kinds].map(([kind, members]) => ({ key: `${label}:${kind}`, kind, nodeIds: members.map((node) => node.id), detail: stackDetail(members) }));
    const members = [...kinds.values()].flat();
    return { id: label, label, nodeIds: members.map((node) => node.id), stacks, meta: groupMeta(label, members, stacks) };
  });
}

export function hideRefusal(node: { type: string; guestIds?: unknown }): string | null {
  return node.type === "prism-table" && Array.isArray(node.guestIds) && node.guestIds.length > 0 ? "Unseat guests to hide this table" : null;
}

