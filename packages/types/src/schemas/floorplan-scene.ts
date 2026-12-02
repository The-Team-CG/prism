import { z } from "zod";


export const FLOORPLAN_SCENE_FORMAT = "pascal-v1";

export const FLOORPLAN_EVENT_LAYOUT_PLUGIN_ID = "prism:event-layout";

export const floorplanSceneNodeSchema = z
  .object({
    id: z.string().min(1),
    type: z.string().min(1),
    parentId: z.string().min(1).nullable(),
    visible: z.boolean().default(true),
  })
  .passthrough();

export const floorplanSceneDocumentSchema = z.object({
  format: z.literal(FLOORPLAN_SCENE_FORMAT),
  pascalVersion: z.string().min(1),
  nodes: z.record(z.string(), floorplanSceneNodeSchema),
  rootNodeIds: z.array(z.string().min(1)),
  collections: z.record(z.string(), z.unknown()).optional(),
  materials: z.record(z.string(), z.unknown()).optional(),
  installedPlugins: z.array(z.string()).optional(),
});

const hasUniqueEntries = (values: string[]) => new Set(values).size === values.length;

const placement = {
  position: z.tuple([z.number(), z.number(), z.number()]),
  rotation: z.number(),
  width: z.number().positive(),
  depth: z.number().positive(),
  supplierIds: z.array(z.string().min(1)).default([]),
  locked: z.boolean().default(false),
};

export const prismTableShapes = ["round", "rect", "cocktail", "u-shape", "hollow-square"] as const;

export const prismTableNodeSchema = floorplanSceneNodeSchema.extend({
  type: z.literal("prism-table"),
  shape: z.enum(prismTableShapes),
  ...placement,
  seats: z.number().int().nonnegative(),
  number: z.number().int().positive().optional(),
  seatSides: z.enum(["both", "one", "around"]).default("both"),
  crescent: z.boolean().default(false),
  chairStyle: z.string().min(1).default("chiavari"),
  sash: z.string().min(1).optional(),
  linen: z.string().min(1).default("white"),
  overlay: z.string().min(1).optional(),
  centerpiece: z.string().min(1).optional(),
  guestIds: z.array(z.string().min(1)).refine(hasUniqueEntries, "A guest can be listed at a table only once").default([]),
});

export const prismPieceNodeTypes = [
  "prism-seat",
  "prism-stage",
  "prism-av",
  "prism-catering",
  "prism-registration",
  "prism-booth",
  "prism-decor",
  "prism-safety",
  "prism-fixture",
  "prism-shape",
] as const;

export const prismPieceNodeSchema = floorplanSceneNodeSchema.extend({
  type: z.enum(prismPieceNodeTypes),
  variant: z.string().min(1),
  ...placement,
  label: z.string().optional(),
  steps: z.boolean().optional(),
  heightM: z.number().positive().optional(),
  backdrop: z.boolean().optional(),
});

export const prismSeatingBlockNodeSchema = floorplanSceneNodeSchema.extend({
  type: z.literal("prism-seating-block"),
  style: z.enum(["theater", "classroom", "ceremony"]),
  chairStyle: z.string().min(1).default("banquet"),
  ...placement,
  rows: z.number().int().min(1),
  columns: z.number().int().min(1),
  aisle: z.number().min(0).default(0),
});

export const prismDanceFloorNodeSchema = floorplanSceneNodeSchema.extend({
  type: z.literal("prism-dance-floor"),
  ...placement,
  finish: z.enum(["parquet", "checker", "white", "led"]).default("parquet"),
});

export const prismBarNodeSchema = floorplanSceneNodeSchema.extend({
  type: z.literal("prism-bar"),
  shape: z.enum(["straight", "l"]),
  ...placement,
  stools: z.number().int().min(0).default(0),
  backBar: z.boolean().default(false),
});

export const prismZoneNodeSchema = floorplanSceneNodeSchema.extend({
  type: z.literal("prism-zone"),
  ...placement,
  label: z.string().trim().min(1),
});

export const prismEventPieceTypes = [
  "prism-table",
  ...prismPieceNodeTypes,
  "prism-seating-block",
  "prism-dance-floor",
  "prism-bar",
  "prism-zone",
] as const;
export type PrismEventPieceType = (typeof prismEventPieceTypes)[number];

export function isPrismEventPieceType(type: string): type is PrismEventPieceType {
  return (prismEventPieceTypes as readonly string[]).includes(type);
}

export function prismEventPieceSchemaFor(type: PrismEventPieceType) {
  switch (type) {
    case "prism-table":
      return prismTableNodeSchema;
    case "prism-seating-block":
      return prismSeatingBlockNodeSchema;
    case "prism-dance-floor":
      return prismDanceFloorNodeSchema;
    case "prism-bar":
      return prismBarNodeSchema;
    case "prism-zone":
      return prismZoneNodeSchema;
    default:
      return prismPieceNodeSchema;
  }
}

const mintedId = (type: PrismEventPieceType) => z.string().min(1).default(() => `${type}_${crypto.randomUUID()}`);

export function placeableEventPieceSchemaFor(type: PrismEventPieceType) {
  return prismEventPieceSchemaFor(type).extend({ id: mintedId(type) });
}

export type FloorplanSceneNode = z.infer<typeof floorplanSceneNodeSchema>;
export type FloorplanSceneDocument = z.infer<typeof floorplanSceneDocumentSchema>;
export type PrismTableNode = z.infer<typeof prismTableNodeSchema>;
export type PrismPieceNodeType = (typeof prismPieceNodeTypes)[number];
export type PrismPieceNode = z.infer<typeof prismPieceNodeSchema>;
export type PrismSeatingBlockNode = z.infer<typeof prismSeatingBlockNodeSchema>;
export type PrismDanceFloorNode = z.infer<typeof prismDanceFloorNodeSchema>;
export type PrismBarNode = z.infer<typeof prismBarNodeSchema>;
export type PrismZoneNode = z.infer<typeof prismZoneNodeSchema>;
export type PrismEventPiece = PrismTableNode | PrismPieceNode | PrismSeatingBlockNode | PrismDanceFloorNode | PrismBarNode | PrismZoneNode;


export const prismPullSheetGroups = [
  "Tables",
  "Chairs",
  "Linens & dressing",
  "Stage & floor",
  "Food & bar",
  "AV & lighting",
  "Décor",
  "Structures & services",
  "Safety & guest flow",
] as const;
export type PrismPullSheetGroup = (typeof prismPullSheetGroups)[number];

export interface PrismPullSheetLine {
  group: PrismPullSheetGroup;
  item: string;
  quantity: number;
  unit: "pcs" | "m" | "m²";
}


export const prismLayoutIssueKinds = ["overlap", "tight", "outside-room", "exit-blocked", "aisle", "sightline"] as const;
export type PrismLayoutIssueKind = (typeof prismLayoutIssueKinds)[number];

export interface PrismLayoutIssue {
  kind: PrismLayoutIssueKind;
  pieceIds: string[];
  message: string;
}
