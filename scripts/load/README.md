# Stress tests

k6 scripts for the stress test scenarios ST-01 to ST-08 (manuscript Section 3.6.2.2, criteria SC-01 to SC-10). They run against **staging or a local stack, never production**: `prepare.mjs` refuses an API host containing `prod`.

The suite writes data on the target: 15 load test tasks and 10 SLA probe tasks on the load event, urgent issues it resolves itself, compliance runs on five events, and uploads it deletes again. Run it on a UAT event, never on a real client's event.

## Prerequisites

- [k6](https://grafana.com/docs/k6/latest/set-up/install-k6/) on `PATH`, and a built `@prism/types` (`npm --workspace @prism/types run build`).
- An ignored private env file, for example `.local-dev/load-staging.env`:

```dotenv
LOAD_TARGET_NAME=staging
LOAD_API_URL=https://<staging api host>/api
LOAD_PMCM_EMAIL=<pmcm admin>
LOAD_PMCM_PASSWORD=<private>
LOAD_PMCM_CODE=<six-digit authenticator code, first run only>
LOAD_COORDINATOR_EMAIL=<coordinator assigned to the load event>
LOAD_COORDINATOR_PASSWORD=<private>
LOAD_CLIENT_EMAIL=<client>
LOAD_CLIENT_PASSWORD=<private>
LOAD_SUPPLIER_EMAIL=<supplier>
LOAD_SUPPLIER_PASSWORD=<private>
LOAD_EVENT_ID=<optional; defaults to the coordinator's nearest open event>
```

The PMCM account signs in with its authenticator once. Instead of `LOAD_PMCM_CODE` you can give `LOAD_PMCM_TOTP_SECRET`. The first sign-in trusts the test machine for 30 days, and `.local-dev/load/sign-in-state.json` keeps that trusted-device cookie, so later runs need no code. Keep that file private.

Use the **oldest approved PMCM admin** as `LOAD_PMCM_EMAIL` for SC-04: overdue-task notices go only to that account, so another account never sees them and ST-02 reports them missed.

## Run

```powershell
npm run load:test -- --env-file .local-dev/load-staging.env
npm run load:test -- --env-file .local-dev/load-staging.env --scenarios st-07,st-06
npm run load:test -- --env-file .local-dev/load-staging.env --scenarios st-01 --duration 2m
```

`--duration` shortens the timed scenarios for a trial; leave it out for the real run (ST-01 30 min, ST-02 15 min, ST-04 2 h). Each run writes to `.local-dev/load/<timestamp>/`: `context.json` (with session tokens, keep it private), one k6 summary per scenario, and `results.md`, Table 4.4.2.2.1 filled from the measurements. `--report-only --run-dir <dir>` rebuilds `results.md` from summaries already there.

## What each scenario measures

| Scenario | Script | How |
| --- | --- | --- |
| ST-01 | `st-01-peak.js` | 50 virtual users in the manuscript's persona ratios read their home screens with 3–8 s pauses. p95 under 2 s and no failed request. Each persona shares one signed-in account. |
| ST-02 | `st-02-live-ops.js` | 30 dashboards read live operations every 30 s, as the dashboard does. Once a minute 15 coordinators change a task and 5 report an urgent issue at the same moment; each writer times how long the dashboard read takes to show its change. Ten tasks breach their SLA, and the PMCM inbox is read for the overdue notices. |
| ST-03 | `st-03-uploads.js` | 10 simultaneous 25 MB PDF uploads: request, byte transfer to storage, confirm (size, checksum and file signature), then delete. Server time is reported apart from the transfer, which depends on the tester's connection. |
| ST-04 | `st-04-sustained.js` | 30 virtual users for 2 hours plus a health probe every 10 s; availability is the share of healthy probes. |
| ST-05 | none | Not executable: the coordinator portal has no offline queue (NFR-20 is not built). |
| ST-06 | `st-06-security.js` | 20 SQL injection and 20 XSS payloads against a search, a cursor, a path id, the public guest code and a free-text field; 5 disguised uploads. Rejected input is not audited, so SC-08's audit condition cannot pass. |
| ST-07 | `st-07-compliance.js` | Runs each of five events' compliance checks one at a time, then all five at once, and compares the classifications. |
| ST-08 | none | Not executed while AI provider calls are off (no key or ZDR agreement). |
