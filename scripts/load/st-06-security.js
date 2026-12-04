import http from "k6/http";
import crypto from "k6/crypto";
import { check } from "k6";
import { Counter } from "k6/metrics";
import { API, context, EVENT, headers, request, summaryFile } from "./lib.js";

export const SQL_INJECTION = [
  "' OR '1'='1", "' OR 1=1 --", "\" OR \"\"=\"", "'; DROP TABLE users; --", "' UNION SELECT NULL, version() --",
  "admin'--", "1' AND SLEEP(5) --", "1; SELECT pg_sleep(5) --", "' OR EXISTS(SELECT 1 FROM pg_tables) --", "') OR ('a'='a",
  "%27%20OR%201%3D1--", "' AND 1=CAST((SELECT current_user) AS int) --", "1 OR 1=1", "' OR ''='", "'; UPDATE users SET role='pmcm-admin' --",
  "' UNION ALL SELECT email, password_hash FROM identity_access.users --", "\\'; SELECT * FROM information_schema.tables --", "' || (SELECT 'x') || '", "1)) OR ((1=1", "'/**/OR/**/1=1--",
];
export const XSS = [
  "<script>alert(1)</script>", "<img src=x onerror=alert(1)>", "<svg onload=alert(1)>", "\"><script>alert(document.cookie)</script>", "javascript:alert(1)",
  "<iframe src=\"javascript:alert(1)\"></iframe>", "<body onload=alert(1)>", "<a href=\"javascript:alert(1)\">x</a>", "'><img src=x onerror=prompt(1)>", "<details open ontoggle=alert(1)>",
  "<math><mtext><img src=x onerror=alert(1)></mtext></math>", "<input autofocus onfocus=alert(1)>", "<video><source onerror=alert(1)></video>", "<scr<script>ipt>alert(1)</script>", "&lt;script&gt;alert(1)&lt;/script&gt;",
  "<div style=\"background:url(javascript:alert(1))\">", "<object data=\"javascript:alert(1)\"></object>", "{{constructor.constructor('alert(1)')()}}", "<marquee onstart=alert(1)>", "<style>@import 'javascript:alert(1)';</style>",
];

const SQL_ERROR = /syntax error at or near|unterminated quoted|PrismaClient|Invalid `prisma|relation "[^"]+" does not exist|column "[^"]+" does not exist|SQLSTATE|invalid input syntax|at [\w.]+ \([^)]*\.(?:js|ts):\d+/i;

const payloadsSafe = new Counter("payloads_handled_safely");
const payloadsUnsafe = new Counter("payloads_unsafe");
const spoofRejected = new Counter("mime_spoof_rejected");
const spoofAccepted = new Counter("mime_spoof_accepted");

export const options = {
  scenarios: { attack: { executor: "per-vu-iterations", vus: 1, iterations: 1, maxDuration: "15m" } },
  thresholds: { payloads_unsafe: ["count==0"], mime_spoof_accepted: ["count==0"] },
};

function withoutEcho(body, payload) {
  return String(body ?? "").split(JSON.stringify(payload).slice(1, -1)).join("").split(payload).join("");
}

function safeResponse(response, payload) {
  const body = withoutEcho(response.body, payload);
  return response.status < 500 && !SQL_ERROR.test(body) && !String(response.headers["Content-Type"] ?? "").includes("text/html");
}

function rawGet(path, persona) {
  return http.get(`${API}${path}`, { headers: headers(persona), tags: { name: "Attack payload read", kind: "security" }, responseCallback: http.expectedStatuses({ min: 200, max: 499 }) });
}

function tryPayload(payload) {
  const encoded = encodeURIComponent(payload);
  const results = {};
  const search = rawGet(`/guest/events/${EVENT}/roster/search?query=${encoded}`, "pmcm");
  let rows = [];
  try { const json = search.json(); rows = (json.data ?? json).items ?? json.data ?? []; } catch { rows = []; }
  results["guest roster search returns no rows"] = safeResponse(search, payload) && (search.status >= 400 || (Array.isArray(rows) ? rows.length : 0) === 0);
  results["events list cursor"] = safeResponse(rawGet(`/events?cursor=${encoded}`, "pmcm"), payload);
  results["event id in the path"] = safeResponse(rawGet(`/events/${encoded}`, "pmcm"), payload);
  results["public guest access code"] = safeResponse(rawGet(`/guest/events/${encoded}`), payload);

  const created = request("POST", `/events/${EVENT}/urgent-issues`, { persona: "coordinator", name: "Urgent issue with attack payload", body: { title: payload, affectedArea: "Security test" }, expect: [201, 400] });
  const stored = created.data;
  results["urgent issue title stored as plain text"] = safeResponse(created.response, payload) && (created.response.status === 400 || stored?.title === payload.trim());
  if (stored?.id) request("PATCH", `/events/${EVENT}/urgent-issues/${stored.id}`, { persona: "pmcm", name: "Close the security test issue", body: { status: "resolved", resolution: "Security test payload closed by the test." } });
  for (const [target, passed] of Object.entries(results)) check(passed, { [`${target} is safe`]: (value) => value === true });

  const safe = Object.values(results).every(Boolean);
  (safe ? payloadsSafe : payloadsUnsafe).add(1);
  check(safe, { "payload handled safely on every input": (value) => value === true });
}

function spoofedUpload(label, declared, bytes) {
  const checksumSha256 = crypto.sha256(bytes, "hex");
  const intent = request("POST", "/storage/objects/upload-request", {
    persona: "pmcm", name: "Spoofed upload request", expect: [201, 400],
    body: { eventId: EVENT, ownerRecordType: "event", ownerRecordId: EVENT, logicalTarget: `load-test/spoof/${Date.now()}-${label}`, usage: "event_deliverable", fileName: declared.fileName, contentType: declared.contentType, declaredByteSize: bytes.byteLength, checksumSha256 },
  });
  if (intent.response.status === 400 || intent.data?.status !== "ready") { spoofRejected.add(1, { attempt: label }); return; }
  const location = intent.data.location.uploadUrl;
  if (location.startsWith("http")) http.put(location, bytes, { headers: { "Content-Type": declared.contentType }, tags: { name: "Spoofed bytes", kind: "security" } });
  else http.post(`${API}/storage/objects/${intent.data.object.id}/content`, bytes, { headers: headers("pmcm", { "Content-Type": "application/octet-stream", "x-prism-storage-authorization": location }), tags: { name: "Spoofed bytes", kind: "security" } });
  const confirmed = request("POST", `/storage/objects/${intent.data.object.id}/confirm`, { persona: "pmcm", name: "Spoofed upload confirm", body: { checksumSha256, byteSize: bytes.byteLength }, expect: [200, 201, 400, 422] });
  if (confirmed.response.status >= 400) spoofRejected.add(1, { attempt: label });
  else {
    spoofAccepted.add(1, { attempt: label });
    request("DELETE", `/storage/objects/${intent.data.object.id}`, { persona: "pmcm", name: "Remove the spoofed file", expect: [200, 204] });
  }
}

function bytesOf(text) {
  const bytes = new Uint8Array(text.length);
  for (let index = 0; index < text.length; index += 1) bytes[index] = text.charCodeAt(index) & 0xff;
  return bytes.buffer;
}

export default function () {
  for (const payload of [...SQL_INJECTION, ...XSS]) tryPayload(payload);
  spoofedUpload("exe-declared", { fileName: "invoice.exe", contentType: "application/x-msdownload" }, bytesOf("MZ\u0090\u0000 fake executable"));
  spoofedUpload("html-declared", { fileName: "conforme.html", contentType: "text/html" }, bytesOf("<html><script>alert(1)</script></html>"));
  spoofedUpload("html-as-pdf", { fileName: "conforme.pdf", contentType: "application/pdf" }, bytesOf("<html><script>alert(1)</script></html>"));
  spoofedUpload("exe-as-pdf", { fileName: "contract.pdf", contentType: "application/pdf" }, bytesOf("MZ\u0090\u0000 fake executable renamed"));
  spoofedUpload("pdf-as-png", { fileName: "floor-plan.png", contentType: "image/png" }, bytesOf("%PDF-1.7 not an image"));
}

export function handleSummary(data) {
  return { [summaryFile("st-06")]: JSON.stringify(data) };
}
