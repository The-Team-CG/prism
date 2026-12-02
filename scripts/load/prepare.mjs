import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { apiClient, signIn } from "./sign-in.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const LOAD_TASK_PREFIX = "Load test task";
const LOAD_TASK_COUNT = 15;
const COMPLIANCE_EVENT_COUNT = 5;
const PERSONAS = ["pmcm", "coordinator", "client", "supplier"];

export function readEnvFile(path) {
  const values = {};
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!match) continue;
    values[match[1]] = match[2].replace(/^(['"])(.*)\1$/, "$2");
  }
  return values;
}

export function assertNotProduction(apiUrl) {
  const host = new URL(apiUrl).hostname;
  if (/prod/i.test(host)) throw new Error(`Refusing to load-test ${host}: load tests run against staging or a local stack, never production.`);
  return host;
}

function itemsOf(body) {
  if (Array.isArray(body)) return body;
  return body?.items ?? [];
}

async function expectOk(result, step) {
  if (result.status >= 200 && result.status < 300) return result.body;
  const message = typeof result.body === "object" ? result.body?.message : result.body;
  throw new Error(`${step} failed with HTTP ${result.status}: ${String(message ?? "").slice(0, 200)}`);
}

async function chooseEvent(call, sessions, requestedId) {
  if (requestedId) return expectOk(await call("GET", `/events/${encodeURIComponent(requestedId)}`, { token: sessions.pmcm.token }), "Reading the load event");
  const workspace = await expectOk(await call("GET", "/coordinator/workspace", { token: sessions.coordinator.token }), "Coordinator workspace");
  const today = new Date().toISOString().slice(0, 10);
  const candidates = (workspace.events ?? [])
    .filter((event) => !["completed", "cancelled", "archived"].includes(event.status))
    .sort((a, b) => Math.abs(Date.parse(a.eventDate) - Date.parse(today)) - Math.abs(Date.parse(b.eventDate) - Date.parse(today)));
  if (!candidates.length) throw new Error("The coordinator account has no open event assignment. Set LOAD_EVENT_ID to an event the coordinator is assigned to.");
  return expectOk(await call("GET", `/events/${encodeURIComponent(candidates[0].id)}`, { token: sessions.pmcm.token }), "Reading the load event");
}

async function ensureLoadTasks(call, token, eventId) {
  const liveOps = await expectOk(await call("GET", `/events/${eventId}/live-ops`, { token }), "Live operations read");
  const existing = (liveOps.tasks ?? []).filter((task) => task.title.startsWith(LOAD_TASK_PREFIX));
  const tasks = existing.map((task) => task.id);
  for (const task of existing.filter((candidate) => candidate.status !== "open")) {
    await expectOk(await call("PATCH", `/events/${eventId}/event-day/tasks/${task.id}`, { token, body: { status: "open" } }), `Reopening ${task.title}`);
  }
  for (let index = existing.length; index < LOAD_TASK_COUNT; index += 1) {
    const title = `${LOAD_TASK_PREFIX} ${String(index + 1).padStart(2, "0")}`;
    const created = await expectOk(await call("POST", `/events/${eventId}/event-day/tasks`, { token, body: { title, assignedRole: "General Coordinator" } }), `Creating ${title}`);
    tasks.push(created.id);
  }
  return tasks;
}

async function supplierRequestOn(call, token, eventId) {
  const workspace = await expectOk(await call("GET", "/supplier/workspace", { token }), "Supplier workspace");
  const requests = workspace.quoteRequests ?? [];
  const onEvent = requests.filter((request) => request.eventId === eventId);
  const confirmed = onEvent.find((request) => ["selected", "confirmed"].includes(request.status)) ?? onEvent[0];
  return confirmed ? { id: confirmed.id, eventId: confirmed.eventId, status: confirmed.status } : null;
}

async function complianceEvents(call, token, preferredId) {
  const list = itemsOf(await expectOk(await call("GET", "/events?pageSize=100", { token }), "Events list"));
  const open = list.filter((event) => !["completed", "cancelled"].includes(event.status) && !event.archived);
  const chosen = [];
  const types = new Set();
  for (const summary of [...open.filter((event) => event.id === preferredId), ...open]) {
    if (chosen.length === COMPLIANCE_EVENT_COUNT) break;
    if (chosen.some((event) => event.id === summary.id)) continue;
    const event = await expectOk(await call("GET", `/events/${summary.id}`, { token }), "Event read");
    if (types.has(event.eventType) && open.length > COMPLIANCE_EVENT_COUNT * 2) continue;
    types.add(event.eventType);
    chosen.push({ id: event.id, name: event.eventName, eventType: event.eventType });
  }
  return chosen;
}

export async function prepare({ envFile, runDir, stateFile }) {
  const env = readEnvFile(envFile);
  const apiUrl = (env.LOAD_API_URL ?? "").replace(/\/+$/, "");
  if (!apiUrl) throw new Error("LOAD_API_URL is required in the load env file (the API base, ending in /api).");
  const host = assertNotProduction(apiUrl);
  const call = apiClient(apiUrl);
  const state = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, "utf8")) : {};
  const saveState = () => { mkdirSync(dirname(stateFile), { recursive: true }); writeFileSync(stateFile, JSON.stringify(state, null, 2), { mode: 0o600 }); };

  const sessions = {};
  for (const persona of PERSONAS) {
    const key = persona.toUpperCase();
    const email = env[`LOAD_${key}_EMAIL`];
    const password = env[`LOAD_${key}_PASSWORD`];
    if (!email || !password) throw new Error(`LOAD_${key}_EMAIL and LOAD_${key}_PASSWORD are required in the load env file.`);
    const remembered = state[email] ?? {};
    const session = await signIn(call, {
      email,
      password,
      totpSecret: env[`LOAD_${key}_TOTP_SECRET`] ?? remembered.totpSecret,
      code: env[`LOAD_${key}_CODE`],
      trustedDevice: remembered.trustedDevice,
      onTotpSecret: (secret) => { state[email] = { ...state[email], totpSecret: secret }; saveState(); },
    });
    if (session.trustedDevice) { state[email] = { ...state[email], trustedDevice: session.trustedDevice }; saveState(); }
    sessions[persona] = { token: session.token, role: session.role, name: session.name, expiresAt: session.expiresAt };
    console.log(`Signed in ${persona} (${session.role}) until ${session.expiresAt}`);
  }
  if (sessions.pmcm.role !== "pmcm-admin") throw new Error(`LOAD_PMCM_EMAIL signed in as ${sessions.pmcm.role}, not pmcm-admin.`);

  const event = await chooseEvent(call, sessions, env.LOAD_EVENT_ID);
  const tasks = await ensureLoadTasks(call, sessions.pmcm.token, event.id);
  const supplierRequest = await supplierRequestOn(call, sessions.supplier.token, event.id);
  const compliance = await complianceEvents(call, sessions.pmcm.token, event.id);
  const healthUrl = `${apiUrl.replace(/\/api$/, "")}/health`;
  const healthBody = await fetch(healthUrl).then((response) => response.json()).catch(() => null);

  const context = {
    target: env.LOAD_TARGET_NAME ?? host,
    apiUrl,
    healthUrl,
    preparedAt: new Date().toISOString(),
    sessions,
    event: { id: event.id, name: event.eventName, date: event.eventDate, status: event.status, guestAccessCode: event.guestAccessCode ?? null },
    tasks,
    supplierRequest,
    complianceEvents: compliance,
    aiProviderCallsEnabled: Boolean(healthBody?.data?.aiGateway?.providerCallsEnabled),
  };
  mkdirSync(runDir, { recursive: true });
  writeFileSync(join(runDir, "context.json"), JSON.stringify(context, null, 2), { mode: 0o600 });
  console.log(`Load event: ${context.event.name} (${context.event.id}, ${context.event.status}); ${tasks.length} load tasks; supplier request ${supplierRequest?.id ?? "none"}; ${compliance.length} compliance events; guest code ${context.event.guestAccessCode ? "found" : "missing"}.`);
  return context;
}

export const DEFAULT_STATE_FILE = join(ROOT, ".local-dev", "load", "sign-in-state.json");
