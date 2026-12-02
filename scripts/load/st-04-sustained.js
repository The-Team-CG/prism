import http from "k6/http";
import { check } from "k6";
import { Rate } from "k6/metrics";
import { context, journeys, personaScenario, standardThresholds, summaryFile } from "./lib.js";

const DURATION = __ENV.LOAD_DURATION ?? "2h";
const VIRTUAL_USERS = { pmcm: 2, client: 5, supplier: 8, coordinator: 10, guest: 5 };
const availability = new Rate("availability");

export const options = {
  scenarios: {
    ...Object.fromEntries(Object.entries(VIRTUAL_USERS).map(([persona, vus]) => [persona, personaScenario(persona, vus, DURATION)])),
    uptime: { executor: "constant-arrival-rate", exec: "uptime", rate: 6, timeUnit: "1m", duration: DURATION, preAllocatedVUs: 1, maxVUs: 3 },
  },
  thresholds: { ...standardThresholds, availability: ["rate>=0.995"] },
};

export const pmcm = journeys.pmcm;
export const client = journeys.client;
export const supplier = journeys.supplier;
export const coordinator = journeys.coordinator;
export const guest = journeys.guest;

export function uptime() {
  const response = http.get(context.healthUrl, { tags: { name: "Health", kind: "probe" }, timeout: "10s" });
  const up = check(response, { "API health answered 200": (r) => r.status === 200 });
  availability.add(up);
}

export function handleSummary(data) {
  return { [summaryFile("st-04")]: JSON.stringify(data) };
}
