import http from "k6/http";
import { check, sleep } from "k6";

if (!__ENV.LOAD_CONTEXT) throw new Error("LOAD_CONTEXT must point at the context.json written by prepare.");
export const context = JSON.parse(open(__ENV.LOAD_CONTEXT));
export const API = context.apiUrl;
export const EVENT = context.event.id;

export const STANDARD_THRESHOLD_MS = 2000;
export const HEAVY_THRESHOLD_MS = 5000;

export const standardThresholds = {
  "http_req_duration{kind:standard}": [`p(95)<${STANDARD_THRESHOLD_MS}`],
  "http_req_duration{kind:heavy}": [`p(95)<${HEAVY_THRESHOLD_MS}`],
  "http_req_failed": ["rate==0"],
  "checks": ["rate==1"],
};

export function headers(persona, extra = {}) {
  const session = context.sessions[persona];
  return { "Content-Type": "application/json", ...(session ? { Authorization: `Bearer ${session.token}` } : {}), ...extra };
}

function unwrap(response) {
  if (!response.body) return undefined;
  try {
    const json = response.json();
    return json && typeof json === "object" && "data" in json ? json.data : json;
  } catch {
    return undefined;
  }
}

export function request(method, path, { persona, body, name, kind = "standard", expect = [200, 201], tags = {} } = {}) {
  const response = http.request(method, `${API}${path}`, body === undefined ? null : JSON.stringify(body), {
    headers: headers(persona),
    tags: { name: name ?? `${method} ${path}`, kind, persona: persona ?? "public", ...tags },
    responseCallback: http.expectedStatuses(...expect),
    timeout: "60s",
  });
  check(response, { [`${name ?? path} answered ${expect.join("/")}`]: (r) => expect.includes(r.status) }, { kind, persona: persona ?? "public" });
  return { response, data: unwrap(response) };
}

export const get = (path, options) => request("GET", path, options);

export function think(minSeconds = 5, maxSeconds = 15) {
  sleep(minSeconds + Math.random() * (maxSeconds - minSeconds));
}

const guestCode = context.event.guestAccessCode ? encodeURIComponent(context.event.guestAccessCode) : null;

export const journeys = {
  pmcm() {
    get("/pmcm/command-inbox?page=1&pageSize=25", { persona: "pmcm", name: "PMCM command inbox" });
    think(3, 8);
    get("/events?pageSize=25", { persona: "pmcm", name: "PMCM events list" });
    think(3, 8);
    get(`/events/${EVENT}`, { persona: "pmcm", name: "PMCM event workspace" });
    get(`/events/${EVENT}/live-ops`, { persona: "pmcm", name: "PMCM live operations" });
    think(3, 8);
    get(`/events/${EVENT}/compliance/runs`, { persona: "pmcm", name: "PMCM compliance runs" });
    get("/notification-inbox/me", { persona: "pmcm", name: "Notifications" });
  },
  client() {
    get("/client/action-center", { persona: "client", name: "Client action center" });
    think(3, 8);
    get("/client/workspace", { persona: "client", name: "Client workspace", kind: "standard" });
    think(3, 8);
    get("/notification-inbox/me", { persona: "client", name: "Notifications" });
  },
  supplier() {
    get("/supplier/readiness-board", { persona: "supplier", name: "Supplier readiness board" });
    think(3, 8);
    get("/supplier/workspace", { persona: "supplier", name: "Supplier workspace" });
    think(3, 8);
    get("/notification-inbox/me", { persona: "supplier", name: "Notifications" });
  },
  coordinator() {
    get("/coordinator/workspace", { persona: "coordinator", name: "Coordinator workspace" });
    think(3, 8);
    get(`/coordinator/events/${EVENT}/schedule`, { persona: "coordinator", name: "Coordinator run sheet" });
    get(`/coordinator/events/${EVENT}/role-view`, { persona: "coordinator", name: "Coordinator role view" });
    think(3, 8);
    get("/notification-inbox/me", { persona: "coordinator", name: "Notifications" });
  },
  guest() {
    if (!guestCode) return;
    get(`/guest/events/${guestCode}`, { name: "Guest event pass" });
    think(3, 8);
    get(`/guest/events/${guestCode}/programme`, { name: "Guest programme" });
  },
};

export function personaScenario(persona, vus, duration) {
  return { executor: "constant-vus", exec: persona, vus, duration, gracefulStop: "30s", tags: { journey: persona } };
}

export function summaryFile(name) {
  return `${__ENV.LOAD_RUN_DIR ?? "."}/${name}.summary.json`;
}
