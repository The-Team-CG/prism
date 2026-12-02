import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const DASHBOARD_REFRESH_MS = 30_000;

function summary(runDir, name) {
  const path = join(runDir, `${name}.summary.json`);
  return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : null;
}

function metric(data, name) {
  return data?.metrics?.[name]?.values ?? null;
}

const ms = (value) => (value == null ? "n/a" : value >= 10_000 ? `${(value / 1000).toFixed(1)} s` : `${Math.round(value)} ms`);
const pct = (value) => (value == null ? "n/a" : `${(value * 100).toFixed(2)}%`);
const count = (data, name) => metric(data, name)?.count ?? 0;
const verdict = (passed) => (passed ? "Pass" : "Fail");

function failedChecks(data) {
  const failed = [];
  const walk = (group) => {
    for (const item of group?.checks ?? []) if (item.fails) failed.push(`${item.name} (${item.fails} of ${item.passes + item.fails})`);
    for (const child of group?.groups ?? []) walk(child);
  };
  walk(data?.root_group);
  return failed;
}

function durationOf(data) {
  const seconds = (data?.state?.testRunDurationMs ?? 0) / 1000;
  return seconds >= 3600 ? `${(seconds / 3600).toFixed(1)} h` : `${Math.round(seconds / 60)} min`;
}

function st01(data) {
  if (!data) return null;
  const standard = metric(data, "http_req_duration{kind:standard}");
  const failed = metric(data, "http_req_failed");
  const requests = metric(data, "http_reqs");
  const passed = (standard?.["p(95)"] ?? Infinity) < 2000 && (failed?.rate ?? 1) === 0;
  return {
    row: ["ST-01 Peak concurrent multi-persona load", "SC-01, SC-02", `50 virtual users (2 PMCM, 9 client, 14 supplier, 17 coordinator, 8 guest), ${durationOf(data)}`, `${requests?.count ?? 0} requests; p95 ${ms(standard?.["p(95)"])}, max ${ms(standard?.max)}; errors ${pct(failed?.rate)}`, verdict(passed)],
    failures: failedChecks(data),
  };
}

function st02(data) {
  if (!data) return null;
  const visible = metric(data, "state_visible_ms");
  const missed = count(data, "state_missed");
  const escalation = metric(data, "escalation_notice_ms");
  const escalationMissed = count(data, "escalation_missed");
  const delivery = metric(data, "escalation_delivery_ms");
  const failed = metric(data, "http_req_failed");
  const sc03 = missed === 0 && (visible?.["p(95)"] ?? Infinity) < DASHBOARD_REFRESH_MS && (failed?.rate ?? 1) === 0;
  const seen = escalation?.max != null ? 10 - escalationMissed : 0;
  const sc04 = escalationMissed === 0 && (escalation?.max ?? Infinity) <= 30_000;
  return {
    row: [
      "ST-02 Live Operations Dashboard real-time stress",
      "SC-03, SC-04",
      `30 dashboards refreshing every 30 s; 15 coordinators updating tasks and 5 reporting urgent issues together once a minute; 10 SLA breaches; ${durationOf(data)}`,
      `SC-03: changes visible to the dashboard read in p95 ${ms(visible?.["p(95)"])} (max ${ms(visible?.max)}), ${missed} missed; the dashboard refreshes every 30 s, so a user sees a change within 30 s + that time. SC-04: ${seen} of 10 breach notices, the slowest ${ms(escalation?.max)} after the breach${delivery?.max != null ? `; email delivered within ${ms(delivery.max)}` : "; no email delivery receipt recorded"}`,
      `SC-03 ${verdict(sc03)}; SC-04 ${verdict(sc04)}`,
    ],
    failures: failedChecks(data),
  };
}

function st03(data) {
  if (!data) return null;
  const server = metric(data, "upload_server_ms");
  const total = metric(data, "upload_total_ms");
  const transfer = metric(data, "upload_transfer_ms");
  const stored = count(data, "uploads_stored");
  const renamed = count(data, "uploads_uuid_renamed");
  const megabytes = Math.round((metric(data, "upload_file_bytes")?.max ?? 0) / (1024 * 1024));
  const passed = stored === 10 && renamed === 10 && (server?.max ?? Infinity) < 5000;
  return {
    row: ["ST-03 Concurrent file upload", "SC-05", `10 simultaneous ${megabytes} MB PDF uploads (floor plans, conformes, contracts)`, `${stored}/10 stored after type validation, ${renamed}/10 under generated ids; server time per upload max ${ms(server?.max)}; byte transfer max ${ms(transfer?.max)} (depends on the tester's connection); end to end max ${ms(total?.max)}`, verdict(passed)],
    failures: failedChecks(data),
  };
}

function st04(data) {
  if (!data) return null;
  const availability = metric(data, "availability");
  const failed = metric(data, "http_req_failed");
  const standard = metric(data, "http_req_duration{kind:standard}");
  const passed = (availability?.rate ?? 0) >= 0.995;
  return {
    row: ["ST-04 Extended sustained load", "SC-06", `30 virtual users, ${durationOf(data)}`, `Availability ${pct(availability?.rate)} (${availability?.passes ?? 0} of ${(availability?.passes ?? 0) + (availability?.fails ?? 0)} health probes); request errors ${pct(failed?.rate)}; p95 ${ms(standard?.["p(95)"])}`, verdict(passed)],
    failures: failedChecks(data),
  };
}

function st06(data) {
  if (!data) return null;
  const safe = count(data, "payloads_handled_safely");
  const unsafe = count(data, "payloads_unsafe");
  const rejected = count(data, "mime_spoof_rejected");
  const accepted = count(data, "mime_spoof_accepted");
  const safeHandling = unsafe === 0 && safe === 40 && accepted === 0;
  return {
    row: ["ST-06 Security attack resistance", "SC-08", "20 SQL injection and 20 XSS payloads against search, path, public and free-text inputs; 5 disguised file uploads", `${safe}/40 payloads handled safely (no server error, no SQL error text, no extra rows; script text is stored as plain text and shown escaped); ${rejected}/${rejected + accepted} disguised uploads rejected. Rejected input is not written to the audit trail, which records state changes and sign-ins only`, safeHandling ? "Partial: no exposure; rejections not audited" : "Fail"],
    failures: failedChecks(data),
  };
}

function st07(data, context) {
  if (!data) return null;
  const duration = metric(data, "compliance_check_ms");
  const foreign = count(data, "compliance_cross_event_results");
  const mismatched = count(data, "compliance_baseline_mismatch");
  const passed = (duration?.max ?? Infinity) < 5000 && foreign === 0 && mismatched === 0;
  const types = (context?.complianceEvents ?? []).map((event) => event.eventType).filter(Boolean).join(", ");
  return {
    row: ["ST-07 Compliance engine concurrency", "SC-09", `5 simultaneous compliance checks${types ? ` (${types})` : ""}`, `Slowest ${ms(duration?.max)}, average ${ms(duration?.avg)}; ${foreign} results from another event; ${mismatched} classifications differing from a one-at-a-time run`, verdict(passed)],
    failures: failedChecks(data),
  };
}

export function writeReport(runDir) {
  const context = existsSync(join(runDir, "context.json")) ? JSON.parse(readFileSync(join(runDir, "context.json"), "utf8")) : null;
  const rows = [
    st01(summary(runDir, "st-01")),
    st02(summary(runDir, "st-02")),
    st03(summary(runDir, "st-03")),
    st04(summary(runDir, "st-04")),
    { row: ["ST-05 Offline queue sync", "SC-07", "3 devices offline", "Not executed: the coordinator portal has no offline queue (NFR-20 is not built), so there is nothing to sync", "Not executed"] },
    st06(summary(runDir, "st-06")),
    st07(summary(runDir, "st-07"), context),
    { row: ["ST-08 AI concurrent requests", "SC-10", "3 AI calls", context?.aiProviderCallsEnabled ? "Not automated: run the three AI features by hand and read the AI audit log" : "Not executed: AI provider calls are switched off in this environment (no provider key or ZDR agreement)", "Not executed"] },
  ].filter(Boolean);

  const lines = [
    `# Stress test results`,
    "",
    `Target: ${context?.target ?? "unknown"} (${context?.apiUrl ?? "?"}); load event ${context?.event?.name ?? "?"} (${context?.event?.id ?? "?"}); prepared ${context?.preparedAt ?? "?"}.`,
    "",
    "| Scenario | Criteria | Condition | Measured result | Pass/Fail |",
    "| --- | --- | --- | --- | --- |",
    ...rows.map((entry) => `| ${entry.row.join(" | ")} |`),
    "",
  ];
  const failures = rows.filter((entry) => entry.failures?.length);
  if (failures.length) {
    lines.push("## Failed checks", "");
    for (const entry of failures) lines.push(`- ${entry.row[0]}: ${entry.failures.join("; ")}`);
    lines.push("");
  }
  const path = join(runDir, "results.md");
  writeFileSync(path, lines.join("\n"));
  return path;
}
