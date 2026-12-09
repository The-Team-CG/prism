import { useMemo } from "react";
import { planDrawing, roomOutline } from "@prism/floorplan-scene";
import { wallOpenings, type WallOpening } from "@prism/floorplan-canvas/sheet";
import type { FloorplanSceneDocument } from "@prism/types";

type Point = [number, number];
type Pillar = { x: number; z: number; size: number };

type RoomSketch = { outline: Point[]; openings: WallOpening[]; pillars: Pillar[]; box: { minX: number; minY: number; width: number; depth: number } };

function pillarsOf(scene: FloorplanSceneDocument): Pillar[] {
  return Object.values(scene.nodes as Record<string, Record<string, unknown>>).flatMap((node) => {
    const position = node.position;
    if (node.type !== "column" || !Array.isArray(position)) return [];
    return [{ x: Number(position[0]), z: Number(position[2]), size: typeof node.width === "number" ? node.width : 0.6 }];
  });
}

function sketchOf(scene: FloorplanSceneDocument): RoomSketch | null {
  const outline = roomOutline(scene);
  if (!outline) return null;
  const drawing = planDrawing(scene);
  const centre: Point = [outline.reduce((sum, [x]) => sum + x, 0) / outline.length, outline.reduce((sum, [, z]) => sum + z, 0) / outline.length];
  return { outline, openings: wallOpenings(scene, drawing.walls, centre), pillars: pillarsOf(scene), box: drawing.room };
}

export function RoomThumbnail({ scene }: { scene: FloorplanSceneDocument | null }) {
  const sketch = useMemo(() => (scene ? sketchOf(scene) : null), [scene]);
  if (!sketch) return null;
  const { box } = sketch;
  const wall = Math.max(box.width, box.depth) / 60;
  const pad = wall * 3;
  return (
    <svg aria-hidden viewBox={`${box.minX - pad} ${box.minY - pad} ${box.width + pad * 2} ${box.depth + pad * 2}`} className="h-24 w-full" preserveAspectRatio="xMidYMid meet">
      <polygon points={sketch.outline.map(([x, z]) => `${x},${z}`).join(" ")} className="fill-muted stroke-foreground" strokeWidth={wall} strokeLinejoin="miter" />
      {sketch.openings.map((opening, index) => (
        <line
          key={index}
          x1={opening.start[0]}
          y1={opening.start[1]}
          x2={opening.end[0]}
          y2={opening.end[1]}
          className={opening.kind === "window" ? "stroke-info" : "stroke-card"}
          strokeWidth={wall * (opening.kind === "window" ? 1.1 : 1.4)}
        />
      ))}
      {sketch.pillars.map((pillar, index) => (
        <rect key={index} x={pillar.x - pillar.size / 2} y={pillar.z - pillar.size / 2} width={pillar.size} height={pillar.size} className="fill-foreground" />
      ))}
    </svg>
  );
}
