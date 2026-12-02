import { spatialGridManager, type AnyNodeDefinition, type DuplicateSubtreeCloneArgs, type NodeDefinition, type Plugin } from "@pascal-app/core";
import { Group } from "three";
import {
  FLOORPLAN_EVENT_LAYOUT_PLUGIN_ID,
  placeableEventPieceSchemaFor,
  prismEventPieceTypes,
  type PrismEventPiece,
  type PrismEventPieceType,
} from "@prism/types";
import { parametricsFor, tableQuickActions } from "./inspector/parametrics";
import { eventSymbol, type SymbolView } from "./symbols";
import { buildEventPiece, shapeKey } from "./designs";
import { nextTableNumberAmong } from "./tools/place-node";

export const PRISM_EVENT_LAYOUT_PLUGIN_ID = FLOORPLAN_EVENT_LAYOUT_PLUGIN_ID;

const floorUnder = (node: EventPiece) => (node.parentId ? spatialGridManager.getSlabElevationAt(node.parentId, node.position[0], node.position[2]) : 0);

function onTheFloor(built: Group, height: number): Group {
  if (height === 0) return built;
  const lifted = new Group();
  lifted.position.y = height;
  if (built.children.length) lifted.add(...built.children);
  const wrapper = new Group();
  wrapper.add(lifted);
  return wrapper;
}

type EventPiece = PrismEventPiece;
type EventPieceType = PrismEventPieceType;

const LABELS: Record<EventPieceType, string> = {
  "prism-table": "Table",
  "prism-seat": "Seat",
  "prism-stage": "Stage",
  "prism-av": "Audio-visual",
  "prism-catering": "Catering",
  "prism-registration": "Registration",
  "prism-booth": "Booth",
  "prism-decor": "Decor",
  "prism-safety": "Safety",
  "prism-fixture": "Fixture",
  "prism-shape": "Shape",
  "prism-seating-block": "Seating block",
  "prism-dance-floor": "Dance floor",
  "prism-bar": "Bar",
  "prism-zone": "Supplier zone",
};

function emptyCopy({ root, nodes }: DuplicateSubtreeCloneArgs) {
  const { legacyId: _legacyId, ...metadata } = (root.metadata ?? {}) as Record<string, unknown>;
  const piece = root as unknown as { type: string; label?: unknown };
  const table = piece.type === "prism-table" ? nextTableFields(piece, Object.values(nodes)) : {};
  return { root: { ...root, metadata, ...table } as typeof root };
}

const NUMBER_LABEL = /^T?\s*\d+$/i;

function nextTableFields(original: { label?: unknown }, nodes: readonly unknown[]) {
  const number = nextTableNumberAmong(nodes);
  const keepsLabel = typeof original.label === "string" && original.label !== "" && !NUMBER_LABEL.test(original.label);
  return { number, guestIds: [], ...(keepsLabel ? {} : { label: `T${number}` }) };
}

const placementDefaults = {
  parentId: null,
  visible: true,
  position: [0, 0, 0] as [number, number, number],
  rotation: 0,
  supplierIds: [],
  locked: false,
};

const STAY_PUT = { axes: [] as const };
const isLocked = (node: unknown) => (node as { locked?: unknown }).locked === true;

function sharedDefinition(kind: EventPieceType) {
  return {
    kind,
    schemaVersion: 1,
    category: "furnish" as const,
    capabilities: {
      movable: { axes: ["x", "z"] as const, gridSnap: true, override: ({ node }: { node: unknown }) => (isLocked(node) ? STAY_PUT : null) },
      rotatable: { axes: ["y"] as const, override: ({ node }: { node: unknown }) => (isLocked(node) ? STAY_PUT : null) },
      selectable: { hitVolume: "bbox" as const },
      duplicable: { subtree: true, prepareSubtreeClone: emptyCopy },
      deletable: true,
    },
    geometry: (node: EventPiece, _ctx: unknown, shading?: string) => onTheFloor(buildEventPiece(node, shading), floorUnder(node)),
    geometryKey: (node: EventPiece) => `${shapeKey(node)}@${floorUnder(node)}`,
    floorplan: (node: EventPiece, ctx?: { viewState?: SymbolView }) => eventSymbol(node, LABELS[kind], ctx?.viewState),
    tool: () => import("./tools/place-piece-tool"),
    tree: { label: (node: unknown) => treeLabel(node, LABELS[kind]) },
    presentation: { label: LABELS[kind], icon: { kind: "url" as const, src: "/icons/item.webp" }, paletteSection: "furnish" as const, paletteGroup: "Event" },
  };
}

function treeLabel(node: unknown, fallback: string): string {
  const { label, variant } = node as { label?: unknown; variant?: unknown };
  if (typeof label === "string" && label) return label;
  return typeof variant === "string" && variant ? variant : fallback;
}

const KIND_DEFAULTS: Partial<Record<EventPieceType, Record<string, unknown>>> = {
  "prism-table": { shape: "round", width: 1.8, depth: 1.8, seats: 10, chairStyle: "chiavari", linen: "white", guestIds: [] },
  "prism-seating-block": { style: "theater", rows: 5, columns: 4, aisle: 0, width: 2, depth: 4.5 },
  "prism-dance-floor": { width: 6, depth: 6 },
  "prism-bar": { shape: "straight", width: 3, depth: 0.8 },
  "prism-zone": { label: "Supplier zone", width: 4, depth: 3 },
};

export function eventPieceDefaults(kind: EventPieceType): Record<string, unknown> {
  return { ...placementDefaults, type: kind, ...(KIND_DEFAULTS[kind] ?? { variant: kind.replace(/^prism-/, ""), width: 1, depth: 1 }) };
}

function eventPieceDefinition(kind: EventPieceType) {
  const schema = placeableEventPieceSchemaFor(kind);
  const definition: NodeDefinition<typeof schema> = { ...sharedDefinition(kind), schema, defaults: () => eventPieceDefaults(kind) };
  return definition;
}

function anyNodeDefinition<S extends AnyNodeDefinition["schema"]>(definition: NodeDefinition<S>): AnyNodeDefinition {
  return definition as AnyNodeDefinition;
}

function anyParametrics(descriptor: ReturnType<typeof parametricsFor>): NonNullable<AnyNodeDefinition["parametrics"]> {
  return descriptor as NonNullable<AnyNodeDefinition["parametrics"]>;
}

export const prismEventLayoutPlugin: Plugin = {
  id: PRISM_EVENT_LAYOUT_PLUGIN_ID,
  apiVersion: 1,
  nodes: prismEventPieceTypes.map((kind) => ({
    ...anyNodeDefinition(eventPieceDefinition(kind)),
    parametrics: anyParametrics(parametricsFor(kind)),
    ...(kind === "prism-table" ? { quickActions: tableQuickActions } : {}),
  })),
};
