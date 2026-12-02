import exec from "k6/execution";
import { sleep } from "k6";
import { Counter, Trend } from "k6/metrics";
import { context, EVENT, get, request, summaryFile } from "./lib.js";

const DURATION = __ENV.LOAD_DURATION ?? "15m";
const DASHBOARD_REFRESH_SECONDS = 30;
const VISIBILITY_TIMEOUT_MS = 60_000;
const SLA_PROBES = 10;
const SLA_LEAD_SECONDS = 20;
const SLA_WAIT_MS = 4 * 60_000;
const RUN = `${Date.now().toString(36)}`;

const stateVisible = new Trend("state_visible_ms", true);
const stateMissed = new Counter("state_missed");
const escalationLatency = new Trend("escalation_notice_ms", true);
const escalationMissed = new Counter("escalation_missed");
const deliveryLatency = new Trend("escalation_delivery_ms", true);

const supplierWriters = context.supplierRequest ? 1 : 0;

export const options = {
  scenarios: {
    pmcmDashboards: { executor: "constant-vus", exec: "pmcmDashboard", vus: 25, duration: DURATION },
    coordinatorDashboards: { executor: "constant-vus", exec: "coordinatorDashboard", vus: 5, duration: DURATION },
    taskUpdates: { executor: "constant-vus", exec: "taskUpdate", vus: Math.min(15, context.tasks.length), duration: DURATION },
    urgentIssues: { executor: "constant-vus", exec: "urgentIssue", vus: 5, duration: DURATION },
    ...(supplierWriters ? { supplierStatus: { executor: "constant-vus", exec: "supplierStatus", vus: supplierWriters, duration: DURATION } } : {}),
    slaEscalations: { executor: "per-vu-iterations", exec: "slaEscalations", vus: 1, iterations: 1, maxDuration: "10m" },
  },
  thresholds: {
    state_visible_ms: ["p(95)<30000"],
    escalation_notice_ms: ["max<30000"],
    "http_req_failed": ["rate==0"],
  },
};

function liveOps() {
  return get(`/events/${EVENT}/live-ops`, { persona: "pmcm", name: "Live operations dashboard" }).data;
}

function waitUntilVisible(found) {
  const started = Date.now();
  while (Date.now() - started < VISIBILITY_TIMEOUT_MS) {
    const dashboard = liveOps();
    if (dashboard && found(dashboard)) {
      stateVisible.add(Date.now() - started);
      return;
    }
    sleep(1);
  }
  stateMissed.add(1);
}

function waitForNextMinute() {
  sleep(60 - ((Date.now() / 1000) % 60));
}

export function pmcmDashboard() {
  liveOps();
  sleep(DASHBOARD_REFRESH_SECONDS);
}

export function coordinatorDashboard() {
  get(`/coordinator/events/${EVENT}/schedule`, { persona: "coordinator", name: "Coordinator run sheet" });
  sleep(DASHBOARD_REFRESH_SECONDS);
}

export function taskUpdate() {
  const taskId = context.tasks[(exec.vu.idInTest - 1) % context.tasks.length];
  waitForNextMinute();
  const status = exec.vu.iterationInScenario % 2 === 0 ? "in_progress" : "open";
  request("PATCH", `/events/${EVENT}/event-day/tasks/${taskId}`, { persona: "coordinator", name: "Coordinator updates a task", body: { status } });
  waitUntilVisible((dashboard) => (dashboard.tasks ?? []).some((task) => task.id === taskId && task.status === status));
}

export function urgentIssue() {
  waitForNextMinute();
  const title = `Load test issue ${RUN} ${exec.vu.idInTest}-${exec.scenario.iterationInTest}`;
  const created = request("POST", `/events/${EVENT}/urgent-issues`, { persona: "coordinator", name: "Coordinator reports an urgent issue", body: { title, affectedArea: "Load test" } }).data;
  waitUntilVisible((dashboard) => (dashboard.urgentIssues ?? []).some((issue) => issue.title === title));
  if (created?.id) {
    request("PATCH", `/events/${EVENT}/urgent-issues/${created.id}`, { persona: "pmcm", name: "PMCM resolves the load issue", body: { status: "resolved", resolution: "Load test issue closed by the test." } });
  }
}

export function supplierStatus() {
  const requestId = context.supplierRequest.id;
  waitForNextMinute();
  request("PATCH", `/supplier/quote-requests/${requestId}/event-status`, { persona: "supplier", name: "Supplier reports arrival", body: { status: "arrived", notes: `load ${RUN}` } });
  waitUntilVisible((dashboard) => (dashboard.supplierStatuses ?? []).some((entry) => (entry.requestId ?? entry.id) === requestId && (entry.status ?? entry.eventStatus) === "arrived"));
  request("PATCH", `/events/${EVENT}/quote-requests/${requestId}/event-status`, { persona: "pmcm", name: "PMCM resets the supplier status", body: { status: "not_started", reason: "Load test reset" } });
}

export function slaEscalations() {
  const slaDueAt = new Date(Date.now() + SLA_LEAD_SECONDS * 1000).toISOString();
  const probes = [];
  for (let index = 1; index <= SLA_PROBES; index += 1) {
    const title = `Load SLA probe ${RUN} ${String(index).padStart(2, "0")}`;
    const created = request("POST", `/events/${EVENT}/event-day/tasks`, { persona: "pmcm", name: "PMCM creates an SLA probe task", body: { title, assignedRole: "General Coordinator", slaDueAt } }).data;
    if (created?.id) probes.push({ id: created.id, title, noticed: false });
  }
  const breachAt = Date.parse(slaDueAt);
  const deadline = breachAt + SLA_WAIT_MS;
  while (Date.now() < deadline && probes.some((probe) => !probe.noticed)) {
    sleep(2);
    const inbox = get("/notification-inbox/me", { persona: "pmcm", name: "PMCM notifications" }).data;
    for (const item of inbox?.items ?? []) {
      const probe = probes.find((candidate) => !candidate.noticed && String(item.message ?? "").includes(candidate.title));
      if (!probe) continue;
      probe.noticed = true;
      escalationLatency.add(Math.max(0, Date.parse(item.createdAt) - breachAt));
      const deliveries = get(`/notifications/${item.notificationId}/deliveries`, { persona: "pmcm", name: "Notification deliveries" }).data;
      for (const delivery of Array.isArray(deliveries) ? deliveries : deliveries?.items ?? []) {
        const sentAt = delivery.deliveredAt ?? delivery.sentAt;
        if (delivery.channel !== "in_app" && sentAt) deliveryLatency.add(Math.max(0, Date.parse(sentAt) - breachAt), { channel: delivery.channel });
      }
    }
  }
  for (const probe of probes) {
    if (!probe.noticed) escalationMissed.add(1);
    request("PATCH", `/events/${EVENT}/event-day/tasks/${probe.id}`, { persona: "pmcm", name: "PMCM closes the SLA probe", body: { status: "done", notes: "Load test probe closed." } });
  }
}

export function handleSummary(data) {
  return { [summaryFile("st-02")]: JSON.stringify(data) };
}
