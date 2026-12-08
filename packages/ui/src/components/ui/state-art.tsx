import type { LucideIcon } from "lucide-react";

import { cn } from "../../utils";

export type StateArtTone = "spectrum" | "danger";

type Rgb = readonly [number, number, number];

interface Cell {
  x: number;
  y: number;
  fill: string;
  solid: boolean;
}

const COLUMNS = 34;
const ROWS = 16;
const CELL = 4;
const BAYER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
] as const;

const RAMPS: Record<StateArtTone, readonly Rgb[]> = {
  spectrum: [[64, 160, 208], [144, 96, 160], [224, 48, 122], [240, 96, 48]],
  danger: [[163, 23, 90], [180, 35, 58], [240, 96, 48]],
};

function ramp(stops: readonly Rgb[], position: number): string {
  const scaled = Math.min(Math.max(position, 0), 1) * (stops.length - 1);
  const from = stops[Math.floor(scaled)];
  const to = stops[Math.min(Math.ceil(scaled), stops.length - 1)];
  const mix = scaled - Math.floor(scaled);
  const channel = (index: number) => Math.round(from[index] + (to[index] - from[index]) * mix);
  return `rgb(${channel(0)} ${channel(1)} ${channel(2)})`;
}

function ditheredGlow(tone: StateArtTone): Cell[] {
  const middleX = (COLUMNS - 1) / 2;
  const middleY = (ROWS - 1) / 2;
  const cells: Cell[] = [];
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLUMNS; x += 1) {
      const distance = Math.hypot((x - middleX) / (COLUMNS / 2), (y - middleY) / (ROWS / 2));
      const ripple = Math.sin(x * 0.7 + y * 0.9) * 0.07;
      const intensity = Math.max(0, 1.12 - distance ** 1.6 + ripple);
      const threshold = (BAYER[y % 4][x % 4] + 0.5) / 16;
      if (intensity * 0.95 <= threshold) continue;
      cells.push({
        x: x * CELL,
        y: y * CELL,
        fill: ramp(RAMPS[tone], (x - 7 + (middleY - y) * 0.4) / (COLUMNS - 14)),
        solid: intensity * 1.5 - 0.62 > threshold,
      });
    }
  }
  return cells;
}

const GLOWS: Record<StateArtTone, Cell[]> = { spectrum: ditheredGlow("spectrum"), danger: ditheredGlow("danger") };

export function StateArt({ icon: Icon, tone = "spectrum", className }: { icon?: LucideIcon; tone?: StateArtTone; className?: string }) {
  return (
    <span aria-hidden="true" data-slot="state-art" data-tone={tone} className={cn("relative grid h-16 w-[8.5rem] shrink-0 place-items-center", className)}>
      <svg viewBox={`0 0 ${COLUMNS * CELL} ${ROWS * CELL}`} shapeRendering="crispEdges" className="absolute inset-0 size-full">
        {GLOWS[tone].map((cell) => (
          <rect key={`${cell.x}-${cell.y}`} x={cell.x} y={cell.y} width={CELL} height={CELL} fill={cell.fill} opacity={cell.solid ? 0.85 : 0.3} />
        ))}
      </svg>
      {Icon ? (
        <span
          className={cn(
            "relative grid size-9 place-items-center rounded-[0.625rem] border border-border bg-card shadow-[0_1px_2px_rgb(23_18_22/0.06),0_4px_12px_-4px_rgb(23_18_22/0.12)]",
            tone === "danger" ? "text-danger" : "text-foreground",
          )}
        >
          <Icon className="size-[1.125rem]" strokeWidth={1.75} />
        </span>
      ) : null}
    </span>
  );
}
