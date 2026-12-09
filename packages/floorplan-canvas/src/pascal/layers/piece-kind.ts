import { displayName } from "@prism/floorplan-scene";
import { LIBRARY_CATALOG, type LibraryItem } from "../library/catalog";

export type LayerNode = { id: string; type: string; visible?: boolean; locked?: unknown } & Record<string, unknown>;

export const VENUE_SECTION = "Venue";
export const OTHER_SECTION = "Other";
export const SECTION_ORDER: readonly string[] = [VENUE_SECTION, ...LIBRARY_CATALOG.map(({ section }) => section), OTHER_SECTION];

const VENUE_TYPES: Readonly<Record<string, string>> = { wall: "Wall", door: "Door", window: "Window", column: "Column" };

const SECTION_BY_TYPE: Readonly<Record<string, string>> = {
  "prism-table": "Tables",
  "prism-seating-block": "Seating blocks",
  "prism-seat": "Seating blocks",
  "prism-stage": "Stage & floor",
  "prism-dance-floor": "Stage & floor",
  "prism-registration": "Stage & floor",
  "prism-booth": "Stage & floor",
  "prism-catering": "Food & bar",
  "prism-bar": "Food & bar",
  "prism-av": "AV & lighting",
  "prism-decor": "Décor",
  "prism-fixture": "Outdoor & services",
  "prism-safety": "Safety & guest flow",
  "prism-zone": "Zones",
  "prism-shape": OTHER_SECTION,
};

const TABLE_SHAPES: Readonly<Record<string, string>> = {
  round: "Round",
  rect: "Banquet",
  cocktail: "Cocktail",
  "u-shape": "U-shape",
  "hollow-square": "Hollow square",
};

const SIZE_KEYS = new Set(["width", "depth", "heightM", "rows", "columns", "aisle", "label", "chairStyle"]);
const NUMBER_LABEL = /^T?\s*\d+$/i;

const CATALOG = LIBRARY_CATALOG.flatMap(({ section, items }) => items.map((item) => ({ section, item })));

const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : null);
const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);
const metres = (value: number) => `${Math.round(value * 10) / 10} m`;

function identityMatches(item: LibraryItem, node: LayerNode): number | null {
  const keys = Object.keys(item.preset).filter((key) => !SIZE_KEYS.has(key));
  return keys.every((key) => node[key] === item.preset[key]) ? keys.length : null;
}

function catalogMatch(node: LayerNode) {
  let best: { section: string; item: LibraryItem; score: number } | null = null;
  for (const { section, item } of CATALOG) {
    if (item.kind !== node.type) continue;
    const score = identityMatches(item, node);
    if (score !== null && (!best || score > best.score)) best = { section, item, score };
  }
  return best;
}

function fallbackKind(node: LayerNode): string {
  if (node.type === "prism-table") {
    const shape = TABLE_SHAPES[String(node.shape)] ?? "Table";
    const seats = num(node.seats) ?? 0;
    return seats > 0 ? `${shape} · ${seats}` : shape;
  }
  const variant = text(node.variant);
  if (variant) return displayName(variant);
  return displayName(node.type.replace(/^prism-/, ""));
}

export type PieceKind = { section: string; kind: string };

export function pieceKind(node: LayerNode): PieceKind {
  const venue = VENUE_TYPES[node.type];
  if (venue) return { section: VENUE_SECTION, kind: venue };
  if (node.type === "prism-seating-block") {
    return { section: "Seating blocks", kind: `${displayName(text(node.style) ?? "seating")} ${num(node.rows) ?? 0} × ${num(node.columns) ?? 0}` };
  }
  if (node.type === "prism-zone") return { section: "Zones", kind: text(node.label) ?? "Zone" };
  const match = catalogMatch(node);
  if (match) return { section: match.section, kind: match.item.label };
  return { section: SECTION_BY_TYPE[node.type] ?? OTHER_SECTION, kind: fallbackKind(node) };
}

export function tableName(node: LayerNode): string {
  const number = num(node.number);
  const label = text(node.label);
  const custom = label && !NUMBER_LABEL.test(label) ? label : null;
  if (number === null) return custom ?? "Table";
  return custom ? `Table ${number} · ${custom}` : `Table ${number}`;
}

export function pieceTitle(node: LayerNode, kind: string): string {
  if (node.type === "prism-table") return `${tableName(node)} · ${kind}`;
  if (node.type === "prism-zone") return kind;
  return text(node.label) ?? text(node.name) ?? kind;
}

export function seatsOf(node: LayerNode): { seats: number; seated: number } {
  if (node.type === "prism-table") return { seats: num(node.seats) ?? 0, seated: Array.isArray(node.guestIds) ? node.guestIds.length : 0 };
  if (node.type === "prism-seating-block") return { seats: (num(node.rows) ?? 0) * (num(node.columns) ?? 0), seated: 0 };
  return { seats: 0, seated: 0 };
}

function lengthOf(node: LayerNode): number | null {
  const [start, end] = [node.start, node.end];
  if (!Array.isArray(start) || !Array.isArray(end)) return null;
  const [x1, z1, x2, z2] = [start[0], start[1], end[0], end[1]].map(num);
  return x1 === null || z1 === null || x2 === null || z2 === null ? null : Math.hypot(x2 - x1, z2 - z1);
}

function sizeOf(node: LayerNode): string | null {
  const [width, depth] = [num(node.width), num(node.depth)];
  if (width === null) return null;
  return depth === null || depth <= 0.5 ? metres(width) : `${Math.round(width * 10) / 10} × ${metres(depth)}`;
}

export function pieceDetail(node: LayerNode): string | null {
  const { seats, seated } = seatsOf(node);
  if (node.type === "prism-table") return seats > 0 ? `${seated}/${seats}` : "Standing";
  if (node.type === "prism-seating-block") return `${seats} seats`;
  if (node.type === "prism-bar" && (num(node.stools) ?? 0) > 0) return `${num(node.stools)} stools`;
  if (node.type === "prism-zone" && Array.isArray(node.supplierIds) && node.supplierIds.length > 0) {
    return node.supplierIds.length === 1 ? "1 supplier" : `${node.supplierIds.length} suppliers`;
  }
  if (node.type === "wall") {
    const length = lengthOf(node);
    return length === null ? null : metres(length);
  }
  return sizeOf(node);
}

export function plural(count: number, word: string): string {
  return `${count} ${word.toLowerCase()}${count === 1 ? "" : "s"}`;
}
