import { describe, expect, it } from "vitest";
import { roomScene } from "@prism/floorplan-scene";
import type { FloorplanSceneDocument } from "@prism/types";
import { planHtml, pullSheetHtml } from "./print-documents";

/** A 20 × 15 m room holding one round table and one labelled stage. */
function plan(): FloorplanSceneDocument {
  const { scene, levelId } = roomScene({ name: "Ballroom", widthM: 20, heightM: 15 }, "1.1.6");
  const pieces = {
    t1: { id: "t1", type: "prism-table", parentId: levelId, visible: true, shape: "round", position: [5, 0, 5], rotation: 0, width: 1.8, depth: 1.8, seats: 8, number: 1, guestIds: [] },
    s1: { id: "s1", type: "prism-stage", parentId: levelId, visible: true, variant: "stage", label: "<b>Main</b> stage", position: [10, 0, 2], rotation: 0, width: 6, depth: 4, steps: true },
  };
  const level = scene.nodes[levelId]!;
  const children = [...(level.children as string[]), "t1", "s1"];
  return { ...scene, nodes: { ...scene.nodes, [levelId]: { ...level, children }, ...pieces } };
}

const details = { planName: "Gala" };

describe("printed documents", () => {
  it("prints the plan sheet on an A3 page, then everything the plan needs", () => {
    const html = planHtml(details, plan());
    expect(html).toContain("@page{size:A3 landscape;margin:0}");
    expect(html).toMatch(/<svg class="sheet" [^>]*viewBox="0 0 420 297" width="420mm" height="297mm">/);
    expect(html).toContain("Room 20 m × 15 m");
    expect(html).toContain("Gala · What the plan needs");
    expect(html).toContain("Round table 1.8 m");
    expect(html).toContain("Chiavari chairs");
  });

  it("prints a setup drawing under its own title", () => {
    const html = planHtml(details, plan(), "drafting");
    expect(html).toContain("<title>Gala · Setup drawing · Floor plan</title>");
    expect(html).toContain("Gala · Setup drawing");
  });

  it("escapes what people typed", () => {
    for (const html of [planHtml(details, plan()), pullSheetHtml("Gala & co", plan())]) {
      expect(html).not.toContain("<b>Main</b>");
    }
    expect(planHtml(details, plan())).toContain("&lt;b&gt;Main&lt;/b&gt; stage");
    expect(pullSheetHtml("Gala & co", plan())).toContain("Gala &amp; co");
  });
});
