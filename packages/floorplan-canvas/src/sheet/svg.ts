import type { FloorplanGeometry } from "@pascal-app/core";

export function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const ATTRIBUTES: Record<string, string> = {
  fillOpacity: "fill-opacity",
  strokeWidth: "stroke-width",
  strokeDasharray: "stroke-dasharray",
  strokeLinecap: "stroke-linecap",
  strokeLinejoin: "stroke-linejoin",
  fontSize: "font-size",
  fontWeight: "font-weight",
  textAnchor: "text-anchor",
  dominantBaseline: "dominant-baseline",
};
const DRAWN = new Set(["x", "y", "width", "height", "rx", "cx", "cy", "r", "x1", "y1", "x2", "y2", "fill", "stroke", ...Object.keys(ATTRIBUTES)]);

function attributes(shape: Record<string, unknown>): string {
  return Object.entries(shape)
    .filter(([key, value]) => DRAWN.has(key) && (typeof value === "string" || typeof value === "number"))
    .map(([key, value]) => `${ATTRIBUTES[key] ?? key}="${escapeHtml(String(value))}"`)
    .join(" ");
}

const transformOf = (transform: { translate?: [number, number]; rotate?: number } | undefined) =>
  transform ? `${transform.translate ? `translate(${transform.translate.join(" ")})` : ""}${transform.rotate ? ` rotate(${(transform.rotate * 180) / Math.PI})` : ""}` : "";

/** One of the plan geometries event symbols are drawn with, as SVG. */
export function geometrySvg(geometry: FloorplanGeometry): string {
  const shape = geometry as FloorplanGeometry & Record<string, unknown>;
  switch (geometry.kind) {
    case "group":
      return `<g transform="${transformOf(geometry.transform as never)}">${geometry.children.map(geometrySvg).join("")}</g>`;
    case "polygon":
      return `<polygon points="${(shape.points as Array<[number, number]>).map((point) => point.join(",")).join(" ")}" ${attributes(shape)}/>`;
    case "text":
      return `<text ${attributes(shape)}>${escapeHtml(String(shape.text))}</text>`;
    case "rect":
    case "circle":
    case "line":
      return `<${geometry.kind} ${attributes(shape)}/>`;
    default:
      return "";
  }
}

/**
 * How a plan is drawn: `presentation` as the editor draws it, in colour, for showing a client; `drafting` as black line
 * work on white, for the crew setting the room up and for photocopying.
 */
export type PlanStyle = "presentation" | "drafting";

export const INK = "#1f2937";
export const PAPER = "#ffffff";
const HAIRLINE_M = 0.015;

type Shape = FloorplanGeometry & Record<string, unknown>;

/** A see-through fill with no edge: a shadow or a wash, which line work leaves out. */
const isWash = (shape: Shape) => typeof shape.fillOpacity === "number" && shape.fillOpacity < 0.5 && (shape.stroke === undefined || shape.stroke === "none");

/** A filled or outlined shape as line work: white inside an inked edge, or just the edge where it was see-through. */
function inked(shape: Shape): FloorplanGeometry {
  const { fillOpacity, ...rest } = shape;
  const hollow = shape.fill === "none" || (typeof fillOpacity === "number" && fillOpacity < 0.5);
  return { ...rest, fill: hollow ? "none" : PAPER, stroke: INK, strokeWidth: shape.strokeWidth ?? HAIRLINE_M } as FloorplanGeometry;
}

/** A presentation symbol as line work: shadows and washes go, shapes are white with inked edges, lines and text are inked. */
export function drafted(geometry: FloorplanGeometry): FloorplanGeometry | null {
  const shape = geometry as Shape;
  if (geometry.kind === "group") {
    const children = geometry.children.flatMap((child) => drafted(child) ?? []);
    return children.length ? { ...geometry, children } : null;
  }
  if (geometry.kind === "text") return { ...shape, fill: INK } as FloorplanGeometry;
  if (geometry.kind === "line") return { ...shape, stroke: INK } as FloorplanGeometry;
  return isWash(shape) ? null : inked(shape);
}

/** A symbol without its words: the sheet sets every label itself, upright and at a size that reads on paper. */
export function withoutText(geometry: FloorplanGeometry): FloorplanGeometry | null {
  if (geometry.kind === "text") return null;
  if (geometry.kind !== "group") return geometry;
  return { ...geometry, children: geometry.children.flatMap((child) => withoutText(child) ?? []) };
}
