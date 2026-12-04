import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { DEFAULT_STATE_FILE, prepare } from "./prepare.mjs";
import { writeReport } from "./report.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..");
export const SCENARIOS = ["st-01", "st-02", "st-03", "st-04", "st-06", "st-07"];
const SCRIPTS = {
  "st-01": "st-01-peak.js",
  "st-02": "st-02-live-ops.js",
  "st-03": "st-03-uploads.js",
  "st-04": "st-04-sustained.js",
  "st-06": "st-06-security.js",
  "st-07": "st-07-compliance.js",
};

const { values } = parseArgs({
  options: {
    "env-file": { type: "string" },
    scenarios: { type: "string", default: SCENARIOS.join(",") },
    duration: { type: "string" },
    "run-dir": { type: "string" },
    "report-only": { type: "boolean", default: false },
  },
});

if (!values["env-file"] && !values["report-only"]) {
  console.error("Usage: node scripts/load/run.mjs --env-file <private load env file> [--scenarios st-01,st-07] [--duration 2m]");
  process.exit(2);
}

const runDir = resolve(values["run-dir"] ?? join(ROOT, ".local-dev", "load", new Date().toISOString().replace(/[:.]/g, "-")));
if (!values["report-only"]) {
  await prepare({ envFile: resolve(values["env-file"]), runDir, stateFile: DEFAULT_STATE_FILE });
  const selected = values.scenarios.split(",").map((name) => name.trim()).filter(Boolean);
  for (const name of selected) {
    if (!SCRIPTS[name]) throw new Error(`Unknown scenario ${name}; choose from ${SCENARIOS.join(", ")}.`);
    console.log(`\n=== ${name} ===`);
    const result = spawnSync("k6", ["run", "--quiet", join(HERE, SCRIPTS[name])], {
      stdio: "inherit",
      env: { ...process.env, LOAD_CONTEXT: join(runDir, "context.json"), LOAD_RUN_DIR: runDir, ...(values.duration ? { LOAD_DURATION: values.duration } : {}) },
    });
    if (result.error) throw result.error;
    if (!existsSync(join(runDir, `${name}.summary.json`))) console.error(`${name} wrote no summary (k6 exit ${result.status}).`);
  }
}
const reportPath = writeReport(runDir);
console.log(`\nResults: ${reportPath}`);
