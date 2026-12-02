import exec from "k6/execution";
import { check } from "k6";
import { Counter, Trend } from "k6/metrics";
import { context, request, summaryFile } from "./lib.js";

const events = context.complianceEvents;
const complianceDuration = new Trend("compliance_check_ms", true);
const crossContamination = new Counter("compliance_cross_event_results");
const baselineMismatch = new Counter("compliance_baseline_mismatch");

export const options = {
  scenarios: { concurrent: { executor: "per-vu-iterations", vus: events.length, iterations: 1, maxDuration: "5m" } },
  thresholds: { compliance_check_ms: ["max<5000"], compliance_cross_event_results: ["count==0"], compliance_baseline_mismatch: ["count==0"], "http_req_failed": ["rate==0"] },
};

function outcomes(checks) {
  return Object.fromEntries((checks ?? []).map((item) => [item.conditionKey ?? item.title, item.status]));
}

function runCompliance(eventId, name) {
  return request("POST", `/events/${eventId}/compliance`, { persona: "pmcm", name, kind: "heavy", body: { trigger: "manual" } });
}

export function setup() {
  return Object.fromEntries(events.map((event) => [event.id, outcomes(runCompliance(event.id, "Compliance check (sequential baseline)").data)]));
}

export default function (baseline) {
  const event = events[exec.vu.idInTest - 1];
  const { response, data } = runCompliance(event.id, "Compliance check (concurrent)");
  complianceDuration.add(response.timings.duration, { eventType: event.eventType ?? "unknown" });
  const foreign = (data ?? []).filter((item) => item.eventId !== event.id).length;
  crossContamination.add(foreign);
  const expected = baseline[event.id];
  const actual = outcomes(data);
  const differs = Object.keys({ ...expected, ...actual }).filter((key) => expected[key] !== actual[key]);
  baselineMismatch.add(differs.length);
  check(data, {
    "readiness report returned": (value) => Array.isArray(value) && value.length > 0,
    "every result belongs to its own event": () => foreign === 0,
    "same classifications as the sequential run": () => differs.length === 0,
  });
}

export function handleSummary(data) {
  return { [summaryFile("st-07")]: JSON.stringify(data) };
}
