import { describe, expect, it } from "vitest";
import type { PrismRunSheetEntry } from "@prism/types";
import { coordinatorRunSheetLines, filterRunSheetLines, runSheetNowIndex } from "./coordinator-run-sheet";

const entry = (kind: PrismRunSheetEntry["kind"], id: string, at: string, over: Partial<PrismRunSheetEntry> = {}): PrismRunSheetEntry =>
  ({ id: `${kind}:${id}`, kind, at, endAt: null, title: id, status: "planned", ownerLabel: "", location: "", referenceId: id, severity: null, carriedOver: false, ...over });

const me = { role: "General Coordinator", name: "Anthony Torres" };
const now = new Date("2026-12-02T05:22:00Z");
const entries = [
  entry("issue", "Audio dropping out", "2026-12-01T06:35:00Z"),
  entry("ingress", "Casa Mesa ingress", "2026-12-01T23:00:00Z", { title: "Casa Mesa ingress", status: "acknowledged", location: "Service entrance", ownerLabel: "Catering" }),
  entry("ingress", "Lenshouse ingress", "2026-12-01T23:00:00Z", { title: "Lenshouse ingress", status: "pending", location: "Service entrance", ownerLabel: "Photo" }),
  entry("task_due", "Brief ushers", "2026-12-02T01:00:00Z", { ownerLabel: "General Coordinator · Anthony Torres" }),
  entry("segment", "Opening", "2026-12-02T03:00:00Z", { status: "complete", ownerLabel: "Stage Director" }),
  entry("segment", "Lunch", "2026-12-02T05:00:00Z", { status: "in_progress", endAt: "2026-12-02T06:00:00Z", ownerLabel: "General Coordinator" }),
  entry("segment", "Awards", "2026-12-02T06:00:00Z", { ownerLabel: "Stage Director" }),
  entry("egress", "Casa Mesa egress", "2026-12-02T10:00:00Z", { title: "Casa Mesa egress", status: "acknowledged", ownerLabel: "Catering" }),
];

describe("coordinatorRunSheetLines", () => {
  it("folds suppliers moving together into one line, leaves issues to Tasks & issues, and marks where each line stands and whose it is", () => {
    const lines = coordinatorRunSheetLines(entries, now, me);

    expect(lines.map((line) => [line.title, line.state, line.mine])).toEqual([
      ["2 suppliers arrive", "done", false],
      ["Brief ushers", "late", true],
      ["Opening", "done", false],
      ["Lunch", "current", true],
      ["Awards", "next", false],
      ["Casa Mesa leaves", "next", false],
    ]);
    expect(lines[0]).toMatchObject({ detail: "Service entrance · 1 of 2 acknowledged", suppliers: ["Casa Mesa", "Lenshouse"] });
  });

  it("filters to mine, the programme or suppliers, and puts the now line before the first line still to start", () => {
    const lines = coordinatorRunSheetLines(entries, now, me);

    expect(filterRunSheetLines(lines, "mine").map((line) => line.title)).toEqual(["Brief ushers", "Lunch"]);
    expect(filterRunSheetLines(lines, "programme").map((line) => line.title)).toEqual(["Opening", "Lunch", "Awards"]);
    expect(filterRunSheetLines(lines, "suppliers").map((line) => line.title)).toEqual(["2 suppliers arrive", "Casa Mesa leaves"]);
    expect(runSheetNowIndex(lines, now)).toBe(4);
  });
});
