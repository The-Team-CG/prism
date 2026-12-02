import { floorplanSceneDocumentSchema, type FloorplanSceneDocument } from "@prism/types";
import type { PlanDrawing } from "@prism/floorplan-scene/plan-drawing";
import { drawingOfScene } from "@/features/floorplan/drawing-of-scene";

export type ReviewRoom = PlanDrawing & { scene: FloorplanSceneDocument };
export type ReviewPiece = PlanDrawing["pieces"][number];

export interface AnnotationAnchor {
  x: number;
  y: number;
}

export function readReviewRoom(snapshot: unknown): ReviewRoom | null {
  const scene: unknown = typeof snapshot === "object" && snapshot !== null ? (snapshot as { scene?: unknown }).scene : undefined;
  const parsed = floorplanSceneDocumentSchema.safeParse(scene);
  if (!parsed.success) return null;
  const drawing = drawingOfScene(parsed.data);
  return drawing ? { ...drawing, scene: parsed.data } : null;
}

export function anchorFromRoomPoint(room: ReviewRoom, planX: number, planY: number): AnnotationAnchor {
  const clamp = (value: number) => Math.min(1, Math.max(0, value));
  return {
    x: clamp((planX - room.room.minX) / room.room.width),
    y: clamp((planY - room.room.minY) / room.room.depth),
  };
}

export function roomPointFromAnchor(room: ReviewRoom, anchor: AnnotationAnchor): { x: number; y: number } {
  return { x: room.room.minX + anchor.x * room.room.width, y: room.room.minY + anchor.y * room.room.depth };
}

function pieceContains(piece: ReviewPiece, planX: number, planY: number): boolean {
  const dx = planX - piece.cx;
  const dy = planY - piece.cy;
  const cos = Math.cos(piece.rotation);
  const sin = Math.sin(piece.rotation);
  const localX = dx * cos - dy * sin;
  const localY = dx * sin + dy * cos;
  const halfWidth = piece.width / 2;
  const halfDepth = piece.depth / 2;
  if (piece.shape === "circle") return (localX / halfWidth) ** 2 + (localY / halfDepth) ** 2 <= 1;
  if (piece.shape === "runs") return piece.runs.some((run) => Math.abs(localX - run.x) <= run.width / 2 && Math.abs(localY - run.y) <= run.depth / 2);
  return Math.abs(localX) <= halfWidth && Math.abs(localY) <= halfDepth;
}

export function objectAtAnchor(room: ReviewRoom, anchor: AnnotationAnchor): ReviewPiece | null {
  const { x, y } = roomPointFromAnchor(room, anchor);
  for (let index = room.pieces.length - 1; index >= 0; index -= 1) {
    const piece = room.pieces[index];
    if (pieceContains(piece, x, y)) return piece;
  }
  return null;
}
