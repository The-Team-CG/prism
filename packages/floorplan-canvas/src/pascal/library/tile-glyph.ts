import { placeableEventPieceSchemaFor, type PrismEventPiece } from "@prism/types";
import { eventPieceDefaults } from "../event-layout-plugin";
import { geometrySvg } from "../../sheet/svg";
import { eventSymbol } from "../symbols";
import type { LibraryItem } from "./catalog";

export type TileGlyph = { viewBox: string; body: string };

const CHAIR_ROOM_M = 0.7;

export function tileGlyph(tile: LibraryItem): TileGlyph {
  const piece = placeableEventPieceSchemaFor(tile.kind).parse({ ...eventPieceDefaults(tile.kind), ...tile.preset, position: [0, 0, 0] }) as PrismEventPiece;
  const reach = Math.max(piece.width, piece.depth) / 2 + CHAIR_ROOM_M;
  const body = geometrySvg(eventSymbol(piece, "")).replace(/<text[^>]*>[^<]*<\/text>/g, "");
  return { viewBox: `${-reach} ${-reach} ${2 * reach} ${2 * reach}`, body };
}
