import type { FloorplanGeometry } from "@pascal-app/core";
import { displayName, isHiddenInScene, pieceName, planDrawing, sceneSeatCount } from "@prism/floorplan-scene";
import {
  isPrismEventPieceType,
  prismEventPieceSchemaFor,
  type FloorplanSceneDocument,
  type PrismEventPiece,
  type PrismPlanSheetDetails,
  type PrismTableNode,
} from "@prism/types";
import { hasSmallPieceDesign } from "../pascal/designs/small-pieces";
import { eventSymbol } from "../pascal/symbols";
import { PMCM_LOGO } from "./pmcm-logo";
import { drafted, escapeHtml, geometrySvg, withoutText, type PlanStyle } from "./svg";

/**
 * The floor plan as one printable sheet, in millimetres on A3: a heading with the event and where the plan stands, the
 * drawing at a standard scale with its overall dimensions, every piece labelled so it reads on paper, anything placed
 * outside the room marked as such, and a panel with the seat count, a key of what is on the plan, and a title block.
 * The client preview, the printed plan and every download draw this same sheet, so they always match.
 */
export type PlanSheet = {
  /** Paper size in millimetres. */
  width: number;
  height: number;
  /** The sheet's SVG content, in millimetres, without the outer `<svg>`. */
  body: string;
  /** Where the plan sits: a plan point (x, z) in metres is at (x + x·scale, y + z·scale) on the sheet. */
  plan: { x: number; y: number; scale: number };
  /** The drawing's scale, 1:`ratio`, on the printed sheet. */
  ratio: number;
};

type Box = { x: number; y: number; w: number; h: number };
type Extent = { minX: number; minY: number; maxX: number; maxY: number };

const A3: [number, number] = [420, 297];
const MARGIN = 12;
const HEADER = 26;
const GAP = 8;
const PANEL_BOTTOM = 58;
const PANEL_RIGHT = 100;
/** Room above and right of the drawing for its dimension lines, and around it for labels set outside small pieces. */
const DIMENSION_GUTTER = 12;
const LABEL_ROOM = 10;
/** Standard drawing scales, largest first; the sheet uses the largest one the plan fits at. */
const RATIOS = [20, 25, 50, 75, 100, 125, 150, 200, 250, 300, 400, 500, 750, 1000];

/** The blue zones are drawn in, from the zone symbol. */
const ZONE_BLUE = "#2f7fb5";

const FONT = "Manrope, 'Segoe UI', system-ui, sans-serif";
const HEADING = "Sora, Manrope, 'Segoe UI', system-ui, sans-serif";

const COLOURS = {
  presentation: { ink: "#171216", muted: "#62535c", rule: "#e5dcd8", wall: "#2a1f29", accent: "#c01867", approved: "#2f8a57", pending: "#c2470a", pillar: "#62535c", glass: "#cfe3f2" },
  drafting: { ink: "#111111", muted: "#444444", rule: "#bbbbbb", wall: "#111111", accent: "#111111", approved: "#111111", pending: "#111111", pillar: "#111111", glass: "#ffffff" },
} as const;
type Colours = (typeof COLOURS)[PlanStyle];

const f = (value: number) => String(Math.round(value * 100) / 100);
const metres = (value: number) => `${Math.round(value * 100) / 100} m`;
const size = (width: number, depth: number) => `${Math.round(width * 10) / 10} × ${Math.round(depth * 10) / 10} m`;

/** About how wide a line of text sets, in the sheet's sans-serif. */
const textWidth = (text: string, fontSize: number, weight = 500) => text.length * fontSize * (weight >= 700 ? 0.6 : 0.55);

/** The text cut to fit a width, ending in an ellipsis when cut. */
function fitted(text: string, fontSize: number, width: number, weight = 500): string {
  if (textWidth(text, fontSize, weight) <= width) return text;
  const chars = Math.max(1, Math.floor(width / (fontSize * (weight >= 700 ? 0.6 : 0.55))) - 1);
  return `${text.slice(0, chars).trimEnd()}…`;
}

type TextLook = { size: number; weight?: number; fill: string; anchor?: "start" | "middle" | "end"; font?: string; halo?: boolean; rotate?: boolean };

function text(x: number, y: number, value: string, look: TextLook): string {
  const halo = look.halo ? ` stroke="#ffffff" stroke-width="${f(look.size * 0.28)}" stroke-linejoin="round" paint-order="stroke"` : "";
  const turn = look.rotate ? ` transform="rotate(-90 ${f(x)} ${f(y)})"` : "";
  return `<text x="${f(x)}" y="${f(y)}" font-family="${look.font ?? FONT}" font-size="${f(look.size)}" font-weight="${look.weight ?? 500}" fill="${look.fill}" text-anchor="${look.anchor ?? "middle"}" dominant-baseline="central"${halo}${turn}>${escapeHtml(value)}</text>`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** An ISO date's calendar day, "19 Dec 2026", read from the string itself so it never shifts with the time zone. */
export function sheetDate(iso: string | undefined): string | null {
  const match = iso?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  return `${Number(match[3])} ${MONTHS[Number(match[2]) - 1]} ${match[1]}`;
}

/** Where the plan stands, in words, and the colour of its dot; null for a status the sheet does not report. */
export function sheetStatus(details: PrismPlanSheetDetails): { line: string; tone: "approved" | "pending" | "muted" } | null {
  switch (details.status) {
    case "approved": {
      const day = sheetDate(details.approvedAt);
      return { line: day ? `Approved by client on ${day}` : "Approved by client", tone: "approved" };
    }
    case "in_review":
      return { line: "Shared for client review", tone: "pending" };
    case "revision_requested":
      return { line: "Client asked for changes", tone: "pending" };
    case "pmcm_draft":
      return { line: "Draft, not yet shared", tone: "muted" };
    case "client_submitted":
      return { line: "Client's layout idea", tone: "muted" };
    default:
      return null;
  }
}

/* ── What is on the plan ───────────────────────────────────────── */

type Piece = PrismEventPiece;

function visiblePieces(scene: FloorplanSceneDocument): Piece[] {
  return Object.values(scene.nodes).flatMap((node) => {
    if (!isPrismEventPieceType(node.type) || isHiddenInScene(scene, node.id)) return [];
    const parsed = prismEventPieceSchemaFor(node.type).safeParse(node);
    return parsed.success ? [parsed.data as Piece] : [];
  });
}

type Pillar = { x: number; z: number; width: number; depth: number; round: boolean };

function visiblePillars(scene: FloorplanSceneDocument): Pillar[] {
  return Object.values(scene.nodes as Record<string, Record<string, unknown> & { id: string; type: string }>).flatMap((node) => {
    if (node.type !== "column" || isHiddenInScene(scene, node.id)) return [];
    const position = node.position;
    if (!Array.isArray(position) || typeof position[0] !== "number" || typeof position[2] !== "number") return [];
    const width = typeof node.width === "number" ? node.width : 0.4;
    const depth = typeof node.depth === "number" ? node.depth : width;
    return [{ x: position[0], z: position[2], width, depth, round: node.crossSection === "round" }];
  });
}

const isDoor = (piece: Piece) => piece.type === "prism-fixture" && (piece.variant === "door" || piece.variant === "emergency-exit");

type WallLine = { id: string; x1: number; y1: number; x2: number; y2: number };

/**
 * A door or window in a wall, drawn as architects draw them: the opening's ends along the wall's centre line, and for a
 * door, where its leaves hinge and the side they swing to.
 */
export type WallOpening = {
  kind: "door" | "window";
  start: [number, number];
  end: [number, number];
  /** Unit normal to the wall, pointing to the side a door swings into. */
  normal: [number, number];
  /** One leaf hinged at `start`, one hinged at `end`, or a pair meeting in the middle. */
  hinge: "start" | "end" | "both";
};

/**
 * The visible doors and windows Pascal placed in the walls. Pascal keeps an opening in its wall's frame: `position[0]`
 * is the opening's centre, in metres from the wall's start. A door swinging inward opens into the room, outward away
 * from it.
 */
export function wallOpenings(scene: FloorplanSceneDocument, walls: WallLine[], roomCentre: [number, number]): WallOpening[] {
  const wallById = new Map(walls.map((wall) => [wall.id, wall]));
  return Object.values(scene.nodes as Record<string, Record<string, unknown> & { id: string; type: string; parentId: string | null }>).flatMap((node) => {
    if ((node.type !== "door" && node.type !== "window") || isHiddenInScene(scene, node.id)) return [];
    const wall = wallById.get(typeof node.wallId === "string" ? node.wallId : (node.parentId ?? ""));
    const position = node.position;
    if (!wall || !Array.isArray(position) || typeof position[0] !== "number") return [];
    const length = Math.hypot(wall.x2 - wall.x1, wall.y2 - wall.y1);
    if (length === 0) return [];
    const [ux, uy] = [(wall.x2 - wall.x1) / length, (wall.y2 - wall.y1) / length];
    const width = Math.min(typeof node.width === "number" ? node.width : 0.9, length);
    const centre = Math.min(Math.max(position[0], width / 2), length - width / 2);
    const at = (along: number): [number, number] => [wall.x1 + ux * along, wall.y1 + uy * along];
    const start = at(centre - width / 2);
    const end = at(centre + width / 2);
    // The normal pointing into the room, flipped for a door that swings out.
    const mid = at(centre);
    const inward: [number, number] = (roomCentre[0] - mid[0]) * -uy + (roomCentre[1] - mid[1]) * ux >= 0 ? [-uy, ux] : [uy, -ux];
    const normal: [number, number] = node.swingDirection === "outward" ? [-inward[0], -inward[1]] : inward;
    const leaves = typeof node.leafCount === "number" ? node.leafCount : 1;
    const hinge = leaves >= 2 ? "both" : node.hingesSide === "right" ? "end" : "start";
    return [{ kind: node.type, start, end, normal, hinge }];
  });
}

/** An opening drawn over its wall, in plan metres: the gap, its jambs, and a door's leaves and swing or a window's glazing. */
function openingSvg(opening: WallOpening, wallWidth: number, colours: Colours): string {
  const { start, end, normal } = opening;
  const [nx, ny] = normal;
  const half = wallWidth / 2;
  const line = (a: [number, number], b: [number, number], stroke: string, width: number) =>
    `<line x1="${f(a[0])}" y1="${f(a[1])}" x2="${f(b[0])}" y2="${f(b[1])}" stroke="${stroke}" stroke-width="${f(width)}"/>`;
  const offset = (p: [number, number], by: number): [number, number] => [p[0] + nx * by, p[1] + ny * by];
  const thin = wallWidth * 0.14;
  const gap = line(start, end, "#ffffff", wallWidth * 1.08) + line(offset(start, -half), offset(start, half), colours.wall, thin * 1.6) + line(offset(end, -half), offset(end, half), colours.wall, thin * 1.6);
  if (opening.kind === "window") {
    // The glass fills the gap, edged on both faces, so a window reads at print scale.
    const glass = line(start, end, colours.glass, wallWidth * 0.7);
    return gap + glass + line(offset(start, -half * 0.5), offset(end, -half * 0.5), colours.ink, thin * 1.3) + line(offset(start, half * 0.5), offset(end, half * 0.5), colours.ink, thin * 1.3);
  }
  const leaf = (hinge: [number, number], closed: [number, number]) => {
    const radius = Math.hypot(closed[0] - hinge[0], closed[1] - hinge[1]);
    const tip: [number, number] = [hinge[0] + nx * radius, hinge[1] + ny * radius];
    const cross = (tip[0] - hinge[0]) * (closed[1] - hinge[1]) - (tip[1] - hinge[1]) * (closed[0] - hinge[0]);
    return (
      line(hinge, tip, colours.ink, thin * 1.4) +
      `<path d="M ${f(tip[0])} ${f(tip[1])} A ${f(radius)} ${f(radius)} 0 0 ${cross > 0 ? 1 : 0} ${f(closed[0])} ${f(closed[1])}" fill="none" stroke="${colours.ink}" stroke-width="${f(thin)}" stroke-dasharray="${f(thin * 4)} ${f(thin * 3)}"/>`
    );
  };
  const middle: [number, number] = [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2];
  const leaves = opening.hinge === "both" ? leaf(start, middle) + leaf(end, middle) : opening.hinge === "start" ? leaf(start, end) : leaf(end, start);
  return gap + leaves;
}

/** The key's door: a wall with a door swinging off it. */
const doorIcon = (colours: Colours) => (box: Box) => {
  const [x, y, r] = [box.x + 2, box.y + box.h - 0.5, box.h - 1];
  return `<line x1="${f(x - 1)}" y1="${f(y)}" x2="${f(x + r + 1)}" y2="${f(y)}" stroke="${colours.wall}" stroke-width="0.9"/><path d="M ${f(x)} ${f(y)} l 0 ${f(-r)} A ${f(r)} ${f(r)} 0 0 1 ${f(x + r)} ${f(y)}" fill="none" stroke="${colours.ink}" stroke-width="0.3"/>`;
};

/** The key's window: a wall with its glazing drawn in the gap. */
const windowIcon = (colours: Colours) => (box: Box) => {
  const y = box.y + box.h / 2;
  const [x1, x2] = [box.x, box.x + box.w];
  return (
    `<line x1="${f(x1)}" y1="${f(y)}" x2="${f(x1 + 2)}" y2="${f(y)}" stroke="${colours.wall}" stroke-width="1.4"/><line x1="${f(x2 - 2)}" y1="${f(y)}" x2="${f(x2)}" y2="${f(y)}" stroke="${colours.wall}" stroke-width="1.4"/>` +
    `<line x1="${f(x1 + 2)}" y1="${f(y - 0.35)}" x2="${f(x2 - 2)}" y2="${f(y - 0.35)}" stroke="${colours.ink}" stroke-width="0.2"/><line x1="${f(x1 + 2)}" y1="${f(y + 0.35)}" x2="${f(x2 - 2)}" y2="${f(y + 0.35)}" stroke="${colours.ink}" stroke-width="0.2"/>`
  );
};

/** How far a piece reaches past its table top: a table's chairs. */
const chairReach = (piece: Piece) => (piece.type === "prism-table" && piece.shape !== "cocktail" ? 0.75 : 0);

/** The box a piece covers once turned, chairs included, in plan metres. */
function pieceExtent(piece: Piece): Extent {
  const cos = Math.abs(Math.cos(piece.rotation));
  const sin = Math.abs(Math.sin(piece.rotation));
  const reach = chairReach(piece);
  const w = piece.width + 2 * reach;
  const d = piece.depth + 2 * reach;
  const hx = (w * cos + d * sin) / 2;
  const hz = (w * sin + d * cos) / 2;
  return { minX: piece.position[0] - hx, maxX: piece.position[0] + hx, minY: piece.position[2] - hz, maxY: piece.position[2] + hz };
}

/**
 * The upright box a label inside a piece can use: its top as drawn, when the piece is square to the page. A round
 * table's number may spread over its ring of chairs, haloed in white, so it stays inside the table at small scales.
 */
function labelRoom(piece: Piece): { w: number; d: number } {
  const quarterTurns = piece.rotation / (Math.PI / 2);
  const square = Math.abs(quarterTurns - Math.round(quarterTurns)) < 0.02;
  const ring = 2 * chairReach(piece);
  const [w, d] = piece.type === "prism-table" && piece.shape === "round" ? [(piece.width + ring) * 0.7, (piece.depth + ring) * 0.7] : [piece.width, piece.depth];
  if (!square) return { w: Math.min(w, d) * 0.7, d: Math.min(w, d) * 0.7 };
  return Math.round(quarterTurns) % 2 === 0 ? { w, d } : { w: d, d: w };
}

const union = (a: Extent, b: Extent): Extent => ({ minX: Math.min(a.minX, b.minX), minY: Math.min(a.minY, b.minY), maxX: Math.max(a.maxX, b.maxX), maxY: Math.max(a.maxY, b.maxY) });

/** A piece's words on the plan: its name, and its size or seat count where that helps the reader. */
function pieceWords(piece: Piece): { name: string; detail?: string; table?: boolean } | null {
  switch (piece.type) {
    case "prism-table": {
      const name = typeof piece.label === "string" && piece.label.trim() ? piece.label.trim() : piece.number ? String(piece.number) : "";
      return name ? { name, table: true } : null;
    }
    case "prism-seating-block":
      return { name: `${displayName(piece.style)} seating`, detail: `${piece.rows * piece.columns} chairs` };
    case "prism-dance-floor":
      return { name: "Dance floor", detail: size(piece.width, piece.depth) };
    case "prism-bar":
      return { name: "Bar" };
    case "prism-zone":
      return { name: piece.label };
    case "prism-stage": {
      const name = pieceName(piece as never);
      return hasSmallPieceDesign(piece.variant) ? { name } : { name: piece.label?.trim() || "Stage", detail: size(piece.width, piece.depth) };
    }
    default:
      return isDoor(piece) ? null : { name: pieceName(piece as never) };
  }
}

/** A stage is drawn dark in colour, so its words are set in white; everything else is inked on a white halo. */
const isDark = (piece: Piece) => piece.type === "prism-stage" && !hasSmallPieceDesign(piece.variant);

/* ── Layout ────────────────────────────────────────────────────── */

type Layout = { paper: [number, number]; panel: "bottom" | "right"; drawing: Box; available: Box; fit: number };

/** Lays the plan out every way the sheet allows (landscape or portrait, panel below or beside) and keeps the largest drawing. */
function chooseLayout(frame: Extent): Layout {
  const frameW = Math.max(frame.maxX - frame.minX, 0.1);
  const frameH = Math.max(frame.maxY - frame.minY, 0.1);
  const options: Layout[] = [];
  for (const paper of [A3, [A3[1], A3[0]] as [number, number]]) {
    for (const panel of ["bottom", "right"] as const) {
      const right = paper[0] - MARGIN - (panel === "right" ? PANEL_RIGHT + GAP : 0);
      const bottom = paper[1] - MARGIN - (panel === "bottom" ? PANEL_BOTTOM + GAP : 0);
      const available = { x: MARGIN, y: MARGIN + HEADER, w: right - MARGIN, h: bottom - MARGIN - HEADER };
      const drawing = {
        x: available.x + LABEL_ROOM,
        y: available.y + DIMENSION_GUTTER + LABEL_ROOM,
        w: available.w - DIMENSION_GUTTER - 2 * LABEL_ROOM,
        h: available.h - DIMENSION_GUTTER - 2 * LABEL_ROOM,
      };
      options.push({ paper, panel, drawing, available, fit: Math.min(drawing.w / frameW, drawing.h / frameH) });
    }
  }
  return options.reduce((best, option) => (option.fit > best.fit + 1e-9 ? option : best));
}

/** The largest standard scale the plan fits at, as millimetres per metre and its 1:ratio. */
function standardScale(fit: number): { scale: number; ratio: number } {
  const ratio = RATIOS.find((candidate) => 1000 / candidate <= fit) ?? Math.ceil(1000 / fit);
  return { scale: 1000 / ratio, ratio };
}

/* ── Labels ────────────────────────────────────────────────────── */

const overlapArea = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const inside = (a: Box, b: Box) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;

type LabelJob = { piece: Piece; centre: [number, number]; hull: Box; room: { w: number; h: number }; name: string; detail?: string; table?: boolean };

const NAME_SIZE = 3.1;
const TABLE_SIZE = 4.2;
const DETAIL_SIZE = 2.5;
/** The smallest a name is set before it moves outside its piece: about 7 pt, still easy to read on A3. */
const MIN_NAME_SIZE = 2.4;

function lineSizes(job: LabelJob, shrink = 1, withDetail = true): Array<{ value: string; size: number; weight: number }> {
  const name = { value: job.name, size: (job.table ? TABLE_SIZE : NAME_SIZE) * shrink, weight: job.table ? 800 : 700 };
  return job.detail && withDetail ? [name, { value: job.detail, size: Math.max(DETAIL_SIZE * shrink, 2), weight: 500 }] : [name];
}

/** The largest lines that fit inside the piece, dropping the size line before going below the smallest readable name. */
function insideLines(job: LabelJob): ReturnType<typeof lineSizes> | null {
  const fits = (lines: ReturnType<typeof lineSizes>) => {
    const block = blockSize(lines);
    return block.w <= job.room.w - 1.6 && block.h <= job.room.h - 0.8;
  };
  for (const withDetail of [true, false]) {
    for (let shrink = 1; (job.table ? TABLE_SIZE : NAME_SIZE) * shrink >= MIN_NAME_SIZE - 1e-9; shrink -= 0.05) {
      const lines = lineSizes(job, shrink, withDetail);
      if (fits(lines)) return lines;
    }
    if (!job.detail) break;
  }
  return null;
}

function blockSize(lines: ReturnType<typeof lineSizes>): { w: number; h: number } {
  return { w: Math.max(...lines.map((line) => textWidth(line.value, line.size, line.weight))), h: lines.reduce((total, line) => total + line.size * 1.25, 0) };
}

function textBlock(x: number, top: number, lines: ReturnType<typeof lineSizes>, look: { fill: string; muted: string; anchor: "start" | "middle" | "end"; halo: boolean; font?: string }): string {
  let y = top;
  return lines
    .map((line, index) => {
      const cy = y + (line.size * 1.25) / 2;
      y += line.size * 1.25;
      return text(x, cy, line.value, { size: line.size, weight: line.weight, fill: index === 0 ? look.fill : look.muted, anchor: look.anchor, halo: look.halo, font: index === 0 && line.size > NAME_SIZE ? HEADING : undefined });
    })
    .join("");
}

/**
 * Every piece's words, set upright at sizes that read on paper. A label that fits goes inside its piece; one that does
 * not sits just outside on a short leader, in the first free spot around the piece that clears other pieces and labels.
 */
function labels(jobs: LabelJob[], bounds: Box, colours: Colours, style: PlanStyle, obstacles: Box[]): string {
  const taken: Box[] = [];
  const out: string[] = [];
  const outside: LabelJob[] = [];
  for (const job of jobs) {
    const lines = insideLines(job);
    if (lines) {
      const block = blockSize(lines);
      const dark = style === "presentation" && isDark(job.piece);
      out.push(textBlock(job.centre[0], job.centre[1] - block.h / 2, lines, { fill: dark ? "#ffffff" : colours.ink, muted: dark ? "#ffffff" : colours.muted, anchor: "middle", halo: !dark }));
      taken.push({ x: job.centre[0] - block.w / 2, y: job.centre[1] - block.h / 2, w: block.w, h: block.h });
    } else {
      outside.push(job);
    }
  }
  const leaderLines = (job: LabelJob) => lineSizes(job).map((line) => ({ ...line, size: Math.min(line.size, NAME_SIZE), weight: Math.min(line.weight, 700) }));
  for (const job of outside) {
    const lines = leaderLines(job);
    const block = blockSize(lines);
    const { hull } = job;
    const spotsAt = (gap: number): Array<{ box: Box; anchor: "start" | "middle" | "end" }> => {
      const midY = hull.y + hull.h / 2 - block.h / 2;
      const midX = hull.x + hull.w / 2 - block.w / 2;
      return [
        { box: { x: hull.x + hull.w + gap, y: midY, ...block }, anchor: "start" },
        { box: { x: hull.x - gap - block.w, y: midY, ...block }, anchor: "end" },
        { box: { x: midX, y: hull.y - gap - block.h, ...block }, anchor: "middle" },
        { box: { x: midX, y: hull.y + hull.h + gap, ...block }, anchor: "middle" },
        { box: { x: hull.x + hull.w + gap, y: hull.y - gap - block.h, ...block }, anchor: "start" },
        { box: { x: hull.x - gap - block.w, y: hull.y - gap - block.h, ...block }, anchor: "end" },
        { box: { x: hull.x + hull.w + gap, y: hull.y + hull.h + gap, ...block }, anchor: "start" },
        { box: { x: hull.x - gap - block.w, y: hull.y + hull.h + gap, ...block }, anchor: "end" },
      ];
    };
    // The nearest spot that clears every other piece, wall and label; in a crowded corner, the one that covers least.
    const spots = [...spotsAt(4), ...spotsAt(12)].filter((candidate) => inside(candidate.box, bounds));
    const covered = (box: Box) => [...taken, ...obstacles].reduce((total, other) => total + overlapArea(box, other), 0);
    const spot = spots.reduce<{ spot: (typeof spots)[number]; cover: number } | null>((best, candidate) => {
      const cover = covered(candidate.box);
      return !best || cover < best.cover - 1e-6 ? { spot: candidate, cover } : best;
    }, null)?.spot ?? spotsAt(4)[0]!;
    const { box, anchor } = spot;
    taken.push(box);
    const x = anchor === "start" ? box.x : anchor === "end" ? box.x + box.w : box.x + box.w / 2;
    const toX = Math.min(Math.max(job.centre[0], box.x), box.x + box.w);
    const toY = Math.min(Math.max(job.centre[1], box.y), box.y + box.h);
    out.push(
      `<line x1="${f(job.centre[0])}" y1="${f(job.centre[1])}" x2="${f(toX)}" y2="${f(toY)}" stroke="${colours.muted}" stroke-width="0.25"/>` +
        `<circle cx="${f(job.centre[0])}" cy="${f(job.centre[1])}" r="0.6" fill="${colours.muted}"/>` +
        textBlock(x, box.y, lines, { fill: colours.ink, muted: colours.muted, anchor, halo: true }),
    );
  }
  return out.join("");
}

/* ── Dimensions ────────────────────────────────────────────────── */

function dimension(from: [number, number], to: [number, number], label: string, colours: Colours, vertical: boolean): string {
  const tick = ([x, y]: [number, number]) =>
    `<line x1="${f(x - 1)}" y1="${f(y + 1)}" x2="${f(x + 1)}" y2="${f(y - 1)}" stroke="${colours.ink}" stroke-width="0.35"/>` +
    (vertical
      ? `<line x1="${f(x - 1.4)}" y1="${f(y)}" x2="${f(x + 1.4)}" y2="${f(y)}" stroke="${colours.ink}" stroke-width="0.25"/>`
      : `<line x1="${f(x)}" y1="${f(y - 1.4)}" x2="${f(x)}" y2="${f(y + 1.4)}" stroke="${colours.ink}" stroke-width="0.25"/>`);
  const [mx, my] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  const w = textWidth(label, 3.2, 700) + 3;
  const clear = vertical
    ? `<rect x="${f(mx - 2.4)}" y="${f(my - w / 2)}" width="4.8" height="${f(w)}" fill="#ffffff"/>`
    : `<rect x="${f(mx - w / 2)}" y="${f(my - 2.2)}" width="${f(w)}" height="4.4" fill="#ffffff"/>`;
  return (
    `<line x1="${f(from[0])}" y1="${f(from[1])}" x2="${f(to[0])}" y2="${f(to[1])}" stroke="${colours.ink}" stroke-width="0.25"/>${tick(from)}${tick(to)}${clear}` +
    text(mx, my, label, { size: 3.2, weight: 700, fill: colours.ink, rotate: vertical })
  );
}

/* ── Panel ─────────────────────────────────────────────────────── */

const TABLE_WORDS: Record<PrismTableNode["shape"], [string, string]> = {
  round: ["round table", "round tables"],
  rect: ["banquet table", "banquet tables"],
  cocktail: ["cocktail table", "cocktail tables"],
  "u-shape": ["U-shape table", "U-shape tables"],
  "hollow-square": ["hollow square", "hollow squares"],
};

/** The seating in a few lines: "8 round tables of 10", "Theater seating, 120 chairs". */
export function seatingLines(pieces: Piece[]): string[] {
  const groups = new Map<string, { shape: PrismTableNode["shape"]; seats: number; count: number }>();
  for (const piece of pieces) {
    if (piece.type !== "prism-table") continue;
    const key = `${piece.shape}:${piece.seats}`;
    const group = groups.get(key) ?? { shape: piece.shape, seats: piece.seats, count: 0 };
    group.count += 1;
    groups.set(key, group);
  }
  const tables = [...groups.values()]
    .sort((a, b) => b.count * b.seats - a.count * a.seats)
    .map(({ shape, seats, count }) => `${count} ${TABLE_WORDS[shape][count === 1 ? 0 : 1]}${seats > 0 ? ` of ${seats}` : ""}`);
  const blocks = pieces.flatMap((piece) => (piece.type === "prism-seating-block" ? [`${displayName(piece.style)} seating, ${piece.rows * piece.columns} chairs`] : []));
  return [...tables, ...blocks];
}

type KeyEntry = { label: string; icon: (box: Box) => string };

/** A piece's symbol shrunk into a key's icon box, without its words. */
function miniature(piece: Piece, style: PlanStyle): (box: Box) => string {
  const centred = { ...piece, position: [0, 0, 0], rotation: 0 } as Piece;
  const reach = chairReach(piece);
  const [w, d] = [piece.width + 2 * reach, piece.depth + 2 * reach];
  const plain = withoutText(eventSymbol(centred, ""));
  const drawn = plain && style === "drafting" ? drafted(plain) : plain;
  return (box) => {
    const k = Math.min(box.w / w, box.h / d);
    return drawn ? `<g transform="translate(${f(box.x + box.w / 2)} ${f(box.y + box.h / 2)}) scale(${f(k)})">${geometrySvg(drawn)}</g>` : "";
  };
}

/** What the key explains: only the kinds of thing on this plan, each drawn as the plan draws it. */
function keyEntries(pieces: Piece[], style: PlanStyle, colours: Colours, extras: { outside: boolean; pillars: boolean; doors: boolean; windows: boolean }): KeyEntry[] {
  const entries: KeyEntry[] = [];
  const seen = new Set<string>();
  const add = (key: string, label: string, icon: (box: Box) => string) => {
    if (seen.has(key)) return;
    seen.add(key);
    entries.push({ label, icon });
  };
  for (const piece of pieces) {
    switch (piece.type) {
      case "prism-table": {
        const sameShape = pieces.filter((other): other is PrismTableNode => other.type === "prism-table" && other.shape === piece.shape);
        const seats = new Set(sameShape.map((table) => table.seats));
        const words = TABLE_WORDS[piece.shape][0];
        add(`table:${piece.shape}`, `${words.charAt(0).toUpperCase()}${words.slice(1)}${seats.size === 1 && piece.seats > 0 ? `, ${piece.seats} seats` : ""}`, miniature(piece, style));
        break;
      }
      case "prism-stage":
        if (!hasSmallPieceDesign(piece.variant)) add("stage", "Stage", miniature(piece, style));
        break;
      case "prism-dance-floor":
        add("dance-floor", "Dance floor", miniature(piece, style));
        break;
      case "prism-bar":
        add("bar", "Bar", miniature(piece, style));
        break;
      case "prism-seating-block":
        add(`block:${piece.style}`, `${displayName(piece.style)} seating`, miniature(piece, style));
        break;
      case "prism-zone": {
        const edge = style === "drafting" ? colours.muted : ZONE_BLUE;
        add("zone", "Marked area", (box) => `<rect x="${f(box.x)}" y="${f(box.y + 0.5)}" width="${f(box.w)}" height="${f(box.h - 1)}" fill="${edge}" fill-opacity="${style === "drafting" ? 0 : 0.1}" stroke="${edge}" stroke-width="0.35" stroke-dasharray="1.2 0.8"/>`);
        break;
      }
      default:
        if (isDoor(piece)) add(`fixture:${piece.variant}`, displayName(piece.variant), doorIcon(colours));
    }
  }
  // A door drawn in a wall shares the key with a door fixture.
  if (extras.doors) add("fixture:door", "Door", doorIcon(colours));
  if (extras.windows) add("window", "Window", windowIcon(colours));
  if (extras.pillars) add("pillar", "Pillar", (box) => `<rect x="${f(box.x + box.w / 2 - 1.6)}" y="${f(box.y + box.h / 2 - 1.6)}" width="3.2" height="3.2" fill="${colours.pillar}"/>`);
  if (extras.outside) {
    add("outside", "Outside the room", (box) => `<rect x="${f(box.x)}" y="${f(box.y + 0.5)}" width="${f(box.w)}" height="${f(box.h - 1)}" rx="1" fill="none" stroke="${colours.muted}" stroke-width="0.3" stroke-dasharray="1.6 1.2"/>`);
  }
  return entries;
}

/** A scale bar of a round length that fits in about 40 mm. */
function scaleBar(x: number, y: number, scale: number, colours: Colours): string {
  const length = [1, 2, 5, 10, 20, 50, 100].filter((metres) => metres * scale <= 42).at(-1) ?? 1;
  const segment = (length * scale) / 5;
  const blocks = Array.from({ length: 5 }, (_, i) => `<rect x="${f(x + i * segment)}" y="${f(y)}" width="${f(segment)}" height="1.6" fill="${i % 2 ? "#ffffff" : colours.ink}" stroke="${colours.ink}" stroke-width="0.25"/>`).join("");
  return blocks + text(x, y + 4.4, "0", { size: 2.4, weight: 600, fill: colours.ink }) + text(x + length * scale, y + 4.4, `${length} m`, { size: 2.4, weight: 600, fill: colours.ink });
}

/** PMCM's logo, `height` mm tall: in colour on the client sheet, all black on the setup drawing. */
function logo(x: number, y: number, height: number, style: PlanStyle): string {
  const width = (height * PMCM_LOGO.width) / PMCM_LOGO.height;
  const href = style === "drafting" ? PMCM_LOGO.black : PMCM_LOGO.colour;
  return `<image href="${href}" x="${f(x)}" y="${f(y)}" width="${f(width)}" height="${f(height)}" preserveAspectRatio="xMinYMid meet"><title>PMCM Events Management</title></image>`;
}

function titleBlock(box: Box, details: PrismPlanSheetDetails, ratio: number, scale: number, colours: Colours, style: PlanStyle): string {
  const { x, y, w } = box;
  const issued = sheetDate(details.issuedAt) ?? sheetDate(new Date().toISOString())!;
  const half = x + w / 2;
  return (
    `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(box.h)}" fill="none" stroke="${colours.ink}" stroke-width="0.4"/>` +
    `<line x1="${f(x)}" y1="${f(y + 20)}" x2="${f(x + w)}" y2="${f(y + 20)}" stroke="${colours.ink}" stroke-width="0.3"/>` +
    `<line x1="${f(x)}" y1="${f(y + 34)}" x2="${f(x + w)}" y2="${f(y + 34)}" stroke="${colours.ink}" stroke-width="0.3"/>` +
    `<line x1="${f(half)}" y1="${f(y + 20)}" x2="${f(half)}" y2="${f(y + 34)}" stroke="${colours.ink}" stroke-width="0.3"/>` +
    text(x + 4, y + 5, "Prepared by", { size: 2.6, weight: 600, fill: colours.muted, anchor: "start" }) +
    logo(x + 4, y + 7.5, 11, style) +
    text(x + 4, y + 24.5, "Issued", { size: 2.4, weight: 600, fill: colours.muted, anchor: "start" }) +
    text(x + 4, y + 29.5, issued, { size: 3.2, weight: 700, fill: colours.ink, anchor: "start" }) +
    text(half + 4, y + 24.5, "Plan", { size: 2.4, weight: 600, fill: colours.muted, anchor: "start" }) +
    text(half + 4, y + 29.5, fitted(details.planName, 3.2, w / 2 - 8, 700), { size: 3.2, weight: 700, fill: colours.ink, anchor: "start" }) +
    text(x + 4, y + 38.5, `Scale 1:${ratio} on A3`, { size: 2.4, weight: 600, fill: colours.muted, anchor: "start" }) +
    scaleBar(x + 4, y + 41.5, scale, colours) +
    text(x + 4, y + box.h - 4, "Measurements are approximate; check on site.", { size: 2.3, weight: 500, fill: colours.muted, anchor: "start" })
  );
}

function panel(layout: Layout, pieces: Piece[], details: PrismPlanSheetDetails, seats: number, keys: KeyEntry[], ratio: number, scale: number, colours: Colours, style: PlanStyle): string {
  const [paperW, paperH] = layout.paper;
  const out: string[] = [];
  const seatBlock = (x: number, y: number, width: number) => {
    const lines = seatingLines(pieces);
    const shown = lines.length > 4 ? [...lines.slice(0, 3), `and ${lines.length - 3} more`] : lines;
    return (
      text(x, y + 2, "Guests & seating", { size: 3, weight: 700, fill: colours.muted, anchor: "start" }) +
      text(x, y + 14, seats > 0 ? `${seats} seats` : "No seating placed", { size: seats > 0 ? 10 : 5, weight: 800, fill: colours.ink, anchor: "start", font: HEADING }) +
      shown.map((line, i) => text(x, y + 25 + i * 5.2, fitted(line, 3.2, width), { size: 3.2, weight: 500, fill: i === 0 ? colours.ink : colours.muted, anchor: "start" })).join("")
    );
  };
  const keyBlock = (x: number, y: number, columns: number, columnWidth: number, rows: number) =>
    text(x, y + 2, "Key", { size: 3, weight: 700, fill: colours.muted, anchor: "start" }) +
    keys
      .slice(0, columns * rows)
      .map((entry, i) => {
        const cx = x + Math.floor(i / rows) * columnWidth;
        const cy = y + 11 + (i % rows) * 9;
        return entry.icon({ x: cx, y: cy - 3.5, w: 10, h: 7 }) + text(cx + 13, cy, fitted(entry.label, 3, columnWidth - 15), { size: 3, weight: 500, fill: colours.ink, anchor: "start" });
      })
      .join("");
  if (layout.panel === "bottom") {
    const top = paperH - MARGIN - PANEL_BOTTOM;
    out.push(`<line x1="${MARGIN}" y1="${f(top - GAP / 2)}" x2="${f(paperW - MARGIN)}" y2="${f(top - GAP / 2)}" stroke="${colours.rule}" stroke-width="0.4"/>`);
    const blockW = 104;
    const keyX = MARGIN + 112;
    const keyW = paperW - 2 * MARGIN - blockW - 112 - 8;
    out.push(seatBlock(MARGIN, top + 2, 104));
    out.push(keyBlock(keyX, top + 2, keyW >= 140 ? 2 : 1, keyW >= 140 ? keyW / 2 : keyW, 5));
    out.push(titleBlock({ x: paperW - MARGIN - blockW, y: top, w: blockW, h: PANEL_BOTTOM }, details, ratio, scale, colours, style));
  } else {
    const left = paperW - MARGIN - PANEL_RIGHT;
    const top = MARGIN + HEADER;
    out.push(`<line x1="${f(left - GAP / 2)}" y1="${f(top)}" x2="${f(left - GAP / 2)}" y2="${f(paperH - MARGIN)}" stroke="${colours.rule}" stroke-width="0.4"/>`);
    out.push(seatBlock(left + 2, top + 2, PANEL_RIGHT - 4));
    const blockTop = paperH - MARGIN - PANEL_BOTTOM;
    const keyTop = top + 52;
    const rows = Math.max(1, Math.floor((blockTop - keyTop - 16) / 9));
    out.push(keyBlock(left + 2, keyTop, 1, PANEL_RIGHT - 4, rows));
    out.push(titleBlock({ x: left, y: blockTop, w: PANEL_RIGHT, h: PANEL_BOTTOM }, details, ratio, scale, colours, style));
  }
  return out.join("");
}

function header(layout: Layout, details: PrismPlanSheetDetails, seats: number, room: { width: number; depth: number }, colours: Colours, style: PlanStyle): string {
  const [paperW] = layout.paper;
  const status = sheetStatus(details);
  const right = paperW - MARGIN;
  const roomLine = `Room ${metres(room.width)} × ${metres(room.depth)}`;
  const rightWidth = Math.max(textWidth(roomLine, 3.6, 700), status ? textWidth(status.line, 3.4) + 4 : 0);
  const leftWidth = paperW - 2 * MARGIN - rightWidth - 10;
  const title = `${details.eventName?.trim() || details.planName}${style === "drafting" ? " · Setup drawing" : ""}`;
  const subtitle = [details.eventName?.trim() ? details.planName : null, details.venue?.trim() || null, sheetDate(details.eventDate), seats > 0 ? `${seats} seats` : null]
    .filter((part): part is string => Boolean(part))
    .join("  ·  ");
  const toneColour = status ? colours[status.tone === "muted" ? "muted" : status.tone] : colours.muted;
  return (
    text(MARGIN, MARGIN + 6, fitted(title, 8, leftWidth, 700), { size: 8, weight: 700, fill: colours.ink, anchor: "start", font: HEADING }) +
    (subtitle ? text(MARGIN, MARGIN + 15, fitted(subtitle, 3.6, leftWidth), { size: 3.6, weight: 500, fill: colours.muted, anchor: "start" }) : "") +
    text(right, MARGIN + 6, roomLine, { size: 3.6, weight: 700, fill: colours.ink, anchor: "end" }) +
    (status
      ? `<circle cx="${f(right - textWidth(status.line, 3.4) - 3)}" cy="${f(MARGIN + 15)}" r="1.3" fill="${toneColour}"/>` + text(right, MARGIN + 15, status.line, { size: 3.4, weight: 500, fill: colours.muted, anchor: "end" })
      : "") +
    `<line x1="${MARGIN}" y1="${f(MARGIN + HEADER - 4)}" x2="${f(paperW - MARGIN)}" y2="${f(MARGIN + HEADER - 4)}" stroke="${colours.rule}" stroke-width="0.4"/>`
  );
}

/* ── The sheet ─────────────────────────────────────────────────── */

/** The pieces outside the walls, grouped by the side of the room they stand on. */
function outsideGroups(pieces: Piece[], room: Extent): Extent[] {
  const sides = new Map<string, Extent>();
  for (const piece of pieces) {
    const [x, z] = [piece.position[0], piece.position[2]];
    const side = z > room.maxY ? "below" : z < room.minY ? "above" : x < room.minX ? "left" : x > room.maxX ? "right" : null;
    if (!side) continue;
    const extent = pieceExtent(piece);
    sides.set(side, sides.has(side) ? union(sides.get(side)!, extent) : extent);
  }
  return [...sides.values()];
}

/**
 * The plan as a sheet. Throws for a scene without walls, as every PRISM plan has a room. `details` say what the plan is
 * and where it stands; `style` draws it in colour for the client or as line work for the setup crew.
 */
export function planSheet(scene: FloorplanSceneDocument, details: PrismPlanSheetDetails, style: PlanStyle = "presentation"): PlanSheet {
  const colours = COLOURS[style];
  const { room, walls } = planDrawing(scene);
  const roomExtent: Extent = { minX: room.minX, minY: room.minY, maxX: room.minX + room.width, maxY: room.minY + room.depth };
  const pieces = visiblePieces(scene);
  const pillars = visiblePillars(scene);
  const groups = outsideGroups(pieces, roomExtent).map((group) => ({ minX: group.minX - 0.4, minY: group.minY - 0.4, maxX: group.maxX + 0.4, maxY: group.maxY + 0.4 }));
  const frame = [...pieces.map(pieceExtent), ...groups].reduce(union, roomExtent);
  const layout = chooseLayout(frame);
  const { scale, ratio } = standardScale(layout.fit);
  const [paperW, paperH] = layout.paper;
  const ox = layout.drawing.x + (layout.drawing.w - (frame.maxX - frame.minX) * scale) / 2 - frame.minX * scale;
  const oy = layout.drawing.y + (layout.drawing.h - (frame.maxY - frame.minY) * scale) / 2 - frame.minY * scale;
  const at = (x: number, z: number): [number, number] => [ox + x * scale, oy + z * scale];
  const boxOf = (extent: Extent): Box => {
    const [x, y] = at(extent.minX, extent.minY);
    return { x, y, w: (extent.maxX - extent.minX) * scale, h: (extent.maxY - extent.minY) * scale };
  };

  const areas = groups
    .map((group) => {
      const box = boxOf(group);
      return (
        `<rect x="${f(box.x)}" y="${f(box.y)}" width="${f(box.w)}" height="${f(box.h)}" rx="1.2" fill="none" stroke="${colours.muted}" stroke-width="0.3" stroke-dasharray="1.6 1.2"/>` +
        text(box.x + 1.6, box.y + 2.4, "Outside the room", { size: 2.4, weight: 700, fill: colours.muted, anchor: "start", halo: true })
      );
    })
    .join("");

  const symbols = pieces
    .map((piece) => {
      const plain = withoutText(eventSymbol(piece, ""));
      const drawn = plain && style === "drafting" ? drafted(plain) : plain;
      return drawn ? geometrySvg(drawn) : "";
    })
    .join("");
  const wallWidth = Math.max(0.2, 1.4 / scale);
  const wallLines = walls.map((wall) => `<line x1="${f(wall.x1)}" y1="${f(wall.y1)}" x2="${f(wall.x2)}" y2="${f(wall.y2)}" stroke="${colours.wall}" stroke-width="${f(wallWidth)}" stroke-linecap="square"/>`).join("");
  const pillarShapes = pillars
    .map((pillar) =>
      pillar.round
        ? `<circle cx="${f(pillar.x)}" cy="${f(pillar.z)}" r="${f(pillar.width / 2)}" fill="${colours.pillar}"/>`
        : `<rect x="${f(pillar.x - pillar.width / 2)}" y="${f(pillar.z - pillar.depth / 2)}" width="${f(pillar.width)}" height="${f(pillar.depth)}" fill="${colours.pillar}"/>`,
    )
    .join("");
  const openings = wallOpenings(scene, walls, [room.minX + room.width / 2, room.minY + room.depth / 2]);
  const openingShapes = openings.map((opening) => openingSvg(opening, wallWidth, colours)).join("");
  const drawing = `<g transform="translate(${f(ox)} ${f(oy)}) scale(${f(scale)})">${symbols}${pillarShapes}${wallLines}${openingShapes}</g>`;

  const [left, top] = at(roomExtent.minX, roomExtent.minY);
  const [rightEdge, bottomEdge] = at(roomExtent.maxX, roomExtent.maxY);
  // The dimensions hug the room, however far pieces stand outside it.
  const dimY = top - 6;
  const dimX = rightEdge + 6;
  const extension = (x1: number, y1: number, x2: number, y2: number) => `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="${colours.muted}" stroke-width="0.18"/>`;
  const dimensions =
    extension(left, top - 1, left, dimY - 1.5) +
    extension(rightEdge, top - 1, rightEdge, dimY - 1.5) +
    extension(rightEdge + 1, top, dimX + 1.5, top) +
    extension(rightEdge + 1, bottomEdge, dimX + 1.5, bottomEdge) +
    dimension([left, dimY], [rightEdge, dimY], metres(room.width), colours, false) +
    dimension([dimX, top], [dimX, bottomEdge], metres(room.depth), colours, true);

  const hulls = pieces.map((piece) => boxOf(pieceExtent(piece)));
  /** The walls, as thin boxes a label set outside a piece must not sit on. */
  const wallBoxes = walls.map((wall) => {
    const [x1, y1] = at(wall.x1, wall.y1);
    const [x2, y2] = at(wall.x2, wall.y2);
    return { x: Math.min(x1, x2) - 1.2, y: Math.min(y1, y2) - 1.2, w: Math.abs(x2 - x1) + 2.4, h: Math.abs(y2 - y1) + 2.4 };
  });
  const jobs: LabelJob[] = pieces.flatMap((piece, index) => {
    const words = pieceWords(piece);
    if (!words) return [];
    const room = labelRoom(piece);
    return [{ piece, centre: at(piece.position[0], piece.position[2]), hull: hulls[index]!, room: { w: room.w * scale, h: room.d * scale }, ...words }];
  });
  const bounds = { x: layout.available.x, y: layout.available.y + DIMENSION_GUTTER, w: layout.available.w - DIMENSION_GUTTER, h: layout.available.h - DIMENSION_GUTTER };
  const words = labels(jobs, bounds, colours, style, [...hulls, ...wallBoxes]);

  const seats = sceneSeatCount(scene);
  const keys = keyEntries(pieces, style, colours, {
    outside: groups.length > 0,
    pillars: pillars.length > 0,
    doors: openings.some((opening) => opening.kind === "door"),
    windows: openings.some((opening) => opening.kind === "window"),
  });
  const body =
    `<rect width="${paperW}" height="${paperH}" fill="#ffffff"/>` +
    header(layout, details, seats, room, colours, style) +
    areas +
    drawing +
    dimensions +
    words +
    panel(layout, pieces, details, seats, keys, ratio, scale, colours, style);
  return { width: paperW, height: paperH, body, plan: { x: ox, y: oy, scale }, ratio };
}

/** The sheet as a standalone SVG document, sized in millimetres so it prints at its scale. */
export function planSheetSvg(sheet: PlanSheet): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${sheet.width} ${sheet.height}" width="${sheet.width}mm" height="${sheet.height}mm">${sheet.body}</svg>`;
}
