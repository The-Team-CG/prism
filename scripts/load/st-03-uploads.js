import http from "k6/http";
import crypto from "k6/crypto";
import exec from "k6/execution";
import { check } from "k6";
import { Counter, Trend } from "k6/metrics";
import { API, EVENT, headers, request, summaryFile } from "./lib.js";

const UPLOADS = 10;
const RUN = Date.now().toString(36);
const FILE_BYTES = Number(__ENV.LOAD_UPLOAD_BYTES ?? 25 * 1024 * 1024);
const KINDS = [
  ...Array(5).fill({ label: "floor plan", fileName: "floor-plan.pdf" }),
  ...Array(3).fill({ label: "signed conforme", fileName: "signed-conforme.pdf" }),
  ...Array(2).fill({ label: "supplier contract", fileName: "supplier-contract.pdf" }),
];

const uploadTotal = new Trend("upload_total_ms", true);
const uploadServer = new Trend("upload_server_ms", true);
const uploadTransfer = new Trend("upload_transfer_ms", true);
const uploadsStored = new Counter("uploads_stored");
const uploadsRenamed = new Counter("uploads_uuid_renamed");
const uploadSize = new Trend("upload_file_bytes");

function pdfBytes(seed) {
  const header = `%PDF-1.7\n% load test ${seed}\n`;
  const bytes = new Uint8Array(FILE_BYTES);
  for (let index = 0; index < header.length; index += 1) bytes[index] = header.charCodeAt(index);
  for (let index = header.length; index < FILE_BYTES; index += 1) bytes[index] = 32 + ((index * 31 + seed) % 90);
  return bytes.buffer;
}

export const options = {
  scenarios: { uploads: { executor: "per-vu-iterations", vus: UPLOADS, iterations: 1, maxDuration: "15m" } },
  thresholds: { upload_server_ms: ["max<5000"], "http_req_failed": ["rate==0"] },
};

export default function () {
  const slot = exec.vu.idInTest - 1;
  const kind = KINDS[slot % KINDS.length];
  const body = pdfBytes(slot);
  const checksumSha256 = crypto.sha256(body, "hex");
  const started = Date.now();

  const intent = request("POST", "/storage/objects/upload-request", {
    persona: "pmcm",
    name: "Upload request",
    body: {
      eventId: EVENT, ownerRecordType: "event", ownerRecordId: EVENT, logicalTarget: `load-test/${kind.label.replace(/ /g, "-")}/${RUN}-${slot}`,
      usage: "event_deliverable", fileName: kind.fileName, contentType: "application/pdf", declaredByteSize: FILE_BYTES, checksumSha256,
      idempotencyKey: `load-${RUN}-${slot}`,
    },
  });
  const requested = intent.data;
  if (!check(requested, { "upload request is ready": (value) => value?.status === "ready" })) return;

  const location = requested.location.uploadUrl;
  const transfer = location.startsWith("http")
    ? http.put(location, body, { headers: { "Content-Type": "application/pdf" }, tags: { name: "Upload bytes to storage", kind: "transfer" }, timeout: "10m" })
    : http.post(`${API}/storage/objects/${requested.object.id}/content`, body, { headers: headers("pmcm", { "Content-Type": "application/octet-stream", "x-prism-storage-authorization": location }), tags: { name: "Upload bytes to API", kind: "transfer" }, timeout: "10m" });
  check(transfer, { "upload bytes accepted": (r) => r.status >= 200 && r.status < 300 });

  const confirmed = request("POST", `/storage/objects/${requested.object.id}/confirm`, { persona: "pmcm", name: "Upload confirm", body: { checksumSha256, byteSize: FILE_BYTES } });
  const object = confirmed.data;
  uploadSize.add(FILE_BYTES);
  uploadTotal.add(Date.now() - started);
  uploadTransfer.add(transfer.timings.duration);
  uploadServer.add(intent.response.timings.duration + confirmed.response.timings.duration);
  if (check(object, { "upload stored and validated": (value) => value?.status === "stored" || value?.status === "available" || Boolean(value?.confirmedAt ?? value?.storedAt) })) uploadsStored.add(1);
  if (check(object, { "stored under a generated id, not the file name": (value) => /^obj_[0-9a-f-]{36}$/.test(value?.id ?? "") && !String(value?.storageKey ?? value?.objectKey ?? "").includes(kind.fileName) })) uploadsRenamed.add(1);

  request("DELETE", `/storage/objects/${requested.object.id}`, { persona: "pmcm", name: "Remove the load test file", expect: [200, 204] });
}

export function handleSummary(data) {
  return { [summaryFile("st-03")]: JSON.stringify(data) };
}
