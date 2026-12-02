import type { PrismRunSheetEntry } from "@prism/types";

/** Where a line stands against the clock: finished, running now, past its time and not done, or still to come. */
export type RunSheetLineState = "done" | "current" | "late" | "next";

export type RunSheetLine = {
  id: string;
  kind: "segment" | "task" | "suppliers";
  at: string;
  endAt: string | null;
  title: string;
  /** Who and where, in one line. */
  detail: string;
  state: RunSheetLineState;
  /** The coordinator's own role or name is on it. */
  mine: boolean;
  /** Supplier names, when several arrive or leave together. */
  suppliers: string[];
};

export type RunSheetFilter = "all" | "mine" | "programme" | "suppliers";

const DONE_SEGMENT = new Set(["complete", "completed", "skipped", "done"]);
const ACKNOWLEDGED = new Set(["acknowledged", "confirmed"]);

function supplierName(entry: PrismRunSheetEntry): string {
  return entry.title.replace(/\s+(ingress|egress)$/i, "");
}

function isMine(entry: PrismRunSheetEntry, me: { role: string; name: string }): boolean {
  const owner = entry.ownerLabel.toLowerCase();
  return [me.role, me.name].some((value) => value.trim() !== "" && owner.includes(value.trim().toLowerCase()));
}

function segmentState(entry: PrismRunSheetEntry, nowMs: number): RunSheetLineState {
  if (DONE_SEGMENT.has(entry.status)) return "done";
  if (entry.status === "active" || entry.status === "in_progress") return "current";
  return Date.parse(entry.at) <= nowMs ? "late" : "next";
}

/** Several suppliers moving at once read as one line: "5 suppliers arrive", with their names kept for the detail. */
function supplierLine(group: PrismRunSheetEntry[], nowMs: number): RunSheetLine {
  const [first] = group;
  const arriving = first.kind === "ingress";
  const names = group.map(supplierName);
  const acknowledged = group.filter((entry) => ACKNOWLEDGED.has(entry.status)).length;
  const ack = acknowledged === group.length ? "all acknowledged" : `${acknowledged} of ${group.length} acknowledged`;
  const title = group.length === 1 ? `${names[0]} ${arriving ? "arrives" : "leaves"}` : `${group.length} suppliers ${arriving ? "arrive" : "leave"}`;
  return {
    id: `${first.kind}:${first.at}`,
    kind: "suppliers",
    at: first.at,
    endAt: null,
    title,
    detail: [first.location, group.length === 1 ? first.ownerLabel : ack].filter(Boolean).join(" · "),
    state: Date.parse(first.at) <= nowMs ? "done" : "next",
    mine: false,
    suppliers: group.length === 1 ? [] : names,
  };
}

/**
 * The coordinator's run sheet as lines: programme segments, their tasks' deadlines, and suppliers grouped by the time
 * they arrive or leave. Open issues stay on Tasks & issues. The server's time order is kept.
 */
export function coordinatorRunSheetLines(entries: PrismRunSheetEntry[], now: Date, me: { role: string; name: string }): RunSheetLine[] {
  const nowMs = now.getTime();
  const lines: RunSheetLine[] = [];
  const groups = new Map<string, PrismRunSheetEntry[]>();
  for (const entry of entries) {
    if (entry.kind === "issue") continue;
    if (entry.kind === "ingress" || entry.kind === "egress") {
      const key = `${entry.kind}:${entry.at}`;
      const group = groups.get(key);
      if (group) {
        group.push(entry);
        continue;
      }
      const fresh = [entry];
      groups.set(key, fresh);
      lines.push({ id: key, kind: "suppliers", at: entry.at, endAt: null, title: "", detail: "", state: "next", mine: false, suppliers: [] });
      continue;
    }
    const segment = entry.kind === "segment";
    lines.push({
      id: entry.id,
      kind: segment ? "segment" : "task",
      at: entry.at,
      endAt: entry.endAt,
      title: entry.title,
      detail: [segment ? null : "Task due", entry.ownerLabel, entry.location].filter(Boolean).join(" · "),
      state: segment ? segmentState(entry, nowMs) : Date.parse(entry.at) <= nowMs ? "late" : "next",
      mine: isMine(entry, me),
      suppliers: [],
    });
  }
  return lines.map((line) => (line.kind === "suppliers" ? supplierLine(groups.get(line.id) ?? [], nowMs) : line));
}

export function filterRunSheetLines(lines: RunSheetLine[], filter: RunSheetFilter): RunSheetLine[] {
  if (filter === "mine") return lines.filter((line) => line.mine);
  if (filter === "programme") return lines.filter((line) => line.kind === "segment");
  if (filter === "suppliers") return lines.filter((line) => line.kind === "suppliers");
  return lines;
}

/** Where the "now" line goes: before the first line that starts after now, or at the end. */
export function runSheetNowIndex(lines: RunSheetLine[], now: Date): number {
  const index = lines.findIndex((line) => Date.parse(line.at) > now.getTime());
  return index === -1 ? lines.length : index;
}
