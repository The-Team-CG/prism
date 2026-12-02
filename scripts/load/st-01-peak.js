import { journeys, personaScenario, standardThresholds, summaryFile } from "./lib.js";

const DURATION = __ENV.LOAD_DURATION ?? "30m";
export const VIRTUAL_USERS = { pmcm: 2, client: 9, supplier: 14, coordinator: 17, guest: 8 };

export const options = {
  scenarios: Object.fromEntries(Object.entries(VIRTUAL_USERS).map(([persona, vus]) => [persona, personaScenario(persona, vus, DURATION)])),
  thresholds: standardThresholds,
};

export const pmcm = journeys.pmcm;
export const client = journeys.client;
export const supplier = journeys.supplier;
export const coordinator = journeys.coordinator;
export const guest = journeys.guest;

export function handleSummary(data) {
  return { [summaryFile("st-01")]: JSON.stringify(data) };
}
