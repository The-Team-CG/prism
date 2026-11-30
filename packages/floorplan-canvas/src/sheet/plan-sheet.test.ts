import { describe, expect, it } from "vitest";
import type { FloorplanSceneDocument, PrismPlanSheetDetails } from "@prism/types";
import { planDrawing, roomScene } from "@prism/floorplan-scene";
import { planSheet, planSheetSvg, wallOpenings } from "./plan-sheet";
import { PMCM_LOGO } from "./pmcm-logo";

/** A room `width` × `depth` m holding the given pieces. */
function plan(width: number, depth: number, pieces: Record<string, Record<string, unknown>> = {}): FloorplanSceneDocument {
  const { scene, levelId } = roomScene({ name: "Ballroom", widthM: width, heightM: depth }, "1.1.6");
  const nodes = Object.fromEntries(Object.entries(pieces).map(([id, piece]) => [id, { id, parentId: levelId, visible: true, rotation: 0, ...piece }]));
  const level = scene.nodes[levelId]!;
  return { ...scene, nodes: { ...scene.nodes, [levelId]: { ...level, children: [...(level.children as string[]), ...Object.keys(nodes)] }, ...nodes } } as FloorplanSceneDocument;
}

const round = (number: number, x: number, z: number) => ({ type: "prism-table", shape: "round", position: [x, 0, z], width: 1.8, depth: 1.8, seats: 8, number, guestIds: [] });
const details: PrismPlanSheetDetails = {
  planName: "Official layout",
  eventName: "ETP Christmas Party",
  eventDate: "2026-12-19T00:00:00.000Z",
  venue: "Grand Ballroom",
  status: "approved",
  approvedAt: "2026-11-28T09:00:00.000Z",
  issuedAt: "2026-11-30",
};

/** Where the room's corners land on the sheet, in millimetres. */
const corners = (sheet: ReturnType<typeof planSheet>, width: number, depth: number) => [
  [sheet.plan.x, sheet.plan.y],
  [sheet.plan.x + width * sheet.plan.scale, sheet.plan.y + depth * sheet.plan.scale],
];

describe("plan sheet", () => {
  it("heads the plan with the event, where the plan stands, the room size and a title block", () => {
    const svg = planSheet(plan(20, 15, { t1: round(1, 5, 5) }), details).body;
    for (const words of ["ETP Christmas Party", "Official layout", "Grand Ballroom", "19 Dec 2026", "Approved by client on 28 Nov 2026", "Room 20 m × 15 m", "30 Nov 2026", "PMCM Events Management"]) {
      expect(svg).toContain(words);
    }
    // The overall dimensions are drawn along the room.
    expect(svg).toContain(">20 m<");
    expect(svg).toContain(">15 m<");
  });

  it("draws at a standard scale and turns the page to suit the room", () => {
    const long = planSheet(plan(41.27, 10.66), details);
    const tall = planSheet(plan(12, 30), details);
    expect(long.width).toBeGreaterThan(long.height);
    expect(tall.height).toBeGreaterThan(tall.width);
    for (const [sheet, w, d] of [[long, 41.27, 10.66], [tall, 12, 30]] as const) {
      expect([20, 25, 50, 75, 100, 125, 150, 200, 250, 300, 400, 500, 750, 1000]).toContain(sheet.ratio);
      expect(sheet.plan.scale).toBeCloseTo(1000 / sheet.ratio);
      for (const [x, y] of corners(sheet, w, d)) {
        expect(x).toBeGreaterThan(0);
        expect(x).toBeLessThan(sheet.width);
        expect(y).toBeGreaterThan(0);
        expect(y).toBeLessThan(sheet.height);
      }
      expect(sheet.body).toContain(`Scale 1:${sheet.ratio} on A3`);
    }
  });

  it("keeps pieces placed outside the walls on the page, marked as outside the room", () => {
    const inside = planSheet(plan(20, 10, { t1: round(1, 5, 5) }), details);
    expect(inside.body).not.toContain("Outside the room");
    const sheet = planSheet(plan(20, 10, { buffet: { type: "prism-zone", label: "Buffet", position: [10, 0, 12], width: 8, depth: 1 } }), details);
    expect(sheet.body).toContain(">Buffet<");
    expect(sheet.body.match(/Outside the room/g)?.length).toBe(2); // on the plan and in the key
    const buffetBottom = sheet.plan.y + 12.5 * sheet.plan.scale;
    expect(buffetBottom).toBeLessThan(sheet.height);
  });

  it("names pieces in words, upright, and sets a label that does not fit beside its piece on a leader", () => {
    const sheet = planSheet(
      plan(20, 10, {
        floor: { type: "prism-dance-floor", finish: "parquet", position: [10, 0, 5], width: 6, depth: 4 },
        desk: { type: "prism-av", variant: "sound-desk", label: "Sound and lighting desk", position: [1, 0, 5], width: 0.8, depth: 0.8 },
      }),
      details,
    ).body;
    expect(sheet).toContain(">Dance floor<");
    expect(sheet).not.toContain("dance-floor<");
    expect(sheet).toContain(">6 × 4 m<");
    // The desk is far too small for its name, so the name sits outside with a line back to the desk.
    expect(sheet).toContain(">Sound and lighting desk<");
    expect(sheet).toMatch(/<line [^>]*stroke-width="0.25"\/><circle [^>]*r="0.6"/);
  });

  it("counts the seats and keys only the kinds of thing on the plan", () => {
    const sheet = planSheet(plan(20, 15, { t1: round(1, 5, 5), t2: round(2, 10, 5) }), details).body;
    expect(sheet).toContain(">16 seats<");
    expect(sheet).toContain(">2 round tables of 8<");
    expect(sheet).toContain(">Round table, 8 seats<");
    expect(sheet).not.toContain(">Dance floor<");
    expect(sheet).not.toContain(">Stage<");
  });

  it("escapes what people typed", () => {
    const sheet = planSheet(plan(20, 10, { s1: { type: "prism-stage", variant: "stage", label: "<b>Main</b> stage", position: [10, 0, 2], width: 6, depth: 3 } }), { ...details, eventName: "Gala & <i>co</i>" }).body;
    expect(sheet).not.toContain("<b>");
    expect(sheet).not.toContain("<i>");
    expect(sheet).toContain("&lt;b&gt;Main&lt;/b&gt; stage");
    expect(sheet).toContain("Gala &amp; &lt;i&gt;co&lt;/i&gt;");
  });

  it("draws the setup drawing as ink on white, titled so it is not mistaken for the client copy", () => {
    const scene = plan(20, 15, { t1: round(1, 5, 5), s1: { type: "prism-stage", variant: "stage", position: [10, 0, 2], width: 6, depth: 3 } });
    const sheet = planSheet(scene, details, "drafting").body;
    const fills = new Set([...sheet.matchAll(/ fill="([^"]+)"/g)].map(([, fill]) => fill.toLowerCase()));
    expect([...fills].every((fill) => ["#ffffff", "none", "#1f2937", "#111111", "#444444"].includes(fill))).toBe(true);
    expect(sheet).toContain("ETP Christmas Party · Setup drawing");
    // PMCM's logo prints in black, not in its colours.
    expect(sheet).toContain(PMCM_LOGO.black);
    expect(sheet).not.toContain(PMCM_LOGO.colour);
  });

  it("prints a plan without event details from its name alone, and leaves out a status it does not know", () => {
    const sheet = planSheet(plan(10, 8), { planName: "Idea 2", status: "archived", issuedAt: "2026-11-30" }).body;
    expect(sheet).toContain(">Idea 2<");
    expect(sheet).toContain(">No seating placed<");
    expect(sheet).not.toContain("Approved");
  });

  it("draws doors and windows in their walls, a door swinging into the room unless it opens outward, and keys them", () => {
    const room = plan(20, 10);
    const walls = planDrawing(room).walls;
    // The wall along the far side of the room, 10 m down.
    const far = walls.find((wall) => wall.y1 === 10 && wall.y2 === 10)!;
    const opening = (id: string, type: "door" | "window", fields: Record<string, unknown>) => ({ id, type, parentId: far.id, wallId: far.id, visible: true, ...fields });
    const scene = { ...room, nodes: { ...room.nodes, d1: opening("d1", "door", { position: [4, 1, 0], width: 1, swingDirection: "inward" }), d2: opening("d2", "door", { position: [8, 1, 0], width: 1, swingDirection: "outward" }), w1: opening("w1", "window", { position: [14, 1.2, 0], width: 2 }) } } as FloorplanSceneDocument;

    const [inward, outward, window] = wallOpenings(scene, walls, [10, 5]);
    expect(inward!.kind).toBe("door");
    expect(inward!.normal[1]).toBeLessThan(0); // into the room, away from the far wall
    expect(outward!.normal[1]).toBeGreaterThan(0);
    expect(window!.kind).toBe("window");
    // Each opening is as wide as it was drawn and sits on the far wall at its place along it.
    const along = far.x2 > far.x1 ? (x: number) => x - far.x1 : (x: number) => far.x1 - x;
    expect(Math.abs(inward!.end[0] - inward!.start[0])).toBeCloseTo(1);
    expect((along(inward!.start[0]) + along(inward!.end[0])) / 2).toBeCloseTo(4);
    expect([inward!.start[1], window!.end[1]]).toEqual([10, 10]);

    const sheet = planSheet(scene, details).body;
    expect(sheet).toContain(">Door<");
    expect(sheet).toContain(">Window<");
    expect(planSheet(room, details).body).not.toContain(">Door<");
  });

  it("is a standalone SVG sized in millimetres", () => {
    const svg = planSheetSvg(planSheet(plan(20, 10), details));
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox="0 0 420 297" width="420mm" height="297mm">/);
  });
});
