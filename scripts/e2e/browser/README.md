# Browser acceptance

Run `npx playwright install chromium` once, then `npm run test:browser` from the repository root. Docker Desktop and a prepared local Supabase database server are required. The runner reads only `DATABASE_URL` from `.local-dev/api.env` (or an explicitly selected `PRISM_ENV_FILE`); `BROWSER_DATABASE_URL` can select another loopback PostgreSQL server. Hosted servers are refused.

The runner creates a new uniquely named `prism_browser_*` database, applies migrations, seeds synthetic accounts/UAT scenarios, starts the API on 4300, portals on 3301–3304, and Mailpit on 58025. Busy ports cause refusal; existing servers are never reused or stopped. The four portals use separate `.next-acceptance` output so ordinary development builds remain available. Production mode builds each portal serially without Next's type check and runs `next start` with the same public URLs and fixture environment. The API and seed commands retain their established synthetic development environment. The run uses real API responses and rendered browser controls, with no business API interception or browser-local fixture state. Prerequisites are prepared through the API/guarded fixture CLI.

Desktop Chromium and mobile Chromium run each journey with separate browser sessions and no retries. Coverage: public inquiry and calendar, PMCM MFA/acceptance, client email activation/password reset/sign-in, supplier selection and quoting from the signed-in portal, guest code/consent/check-in, signed-out dashboard guards, refusal of client credentials in PMCM/supplier workspaces, and one cross-role lifecycle journey (inquiry, conforme, proposal and billing statement, supplier quote and readiness, coordinator assignment, official plan approval, event day, closeout and archive). The [API lifecycle suite](../lifecycle/README.md) remains the broader workflow and permission layer. Route checks cover every registered page as described below.

Operational journeys use synthetic prerequisites prepared through the API and drive the workflow through rendered controls:

| Spec | Handoff |
| --- | --- |
| `messages.spec.mjs` | PMCM starts a conversation; the client replies; PMCM reads it. |
| `client-money.spec.mjs` | Client reports a payment with proof; PMCM verifies it on the finance desk; the client sees it accepted. |
| `files.spec.mjs` | PMCM adds a client file requirement; the client uploads; PMCM rejects with a reason; the client replaces it; PMCM approves. |
| `supplier-delivery.spec.mjs` | PMCM assigns a deliverable; the supplier uploads its contract, acknowledges the schedule and submits work; PMCM accepts both and releases a payout; the supplier confirms it; both exchange messages. |
| `change-control.spec.mjs` | Client requests a scope change; PMCM reviews and approves it with a response the client reads. |
| `venue-options.spec.mjs` | PMCM issues a venue option; the client approves it; PMCM sees the decision. |
| `ocular-visit.spec.mjs` | Client asks for a venue visit; PMCM schedules it and marks it complete. |
| `floorplan-review.spec.mjs` | Client annotates the submitted official layout and asks for a revision; PMCM resubmits; the client approves; PMCM approves officially. |
| `coordinator-issues.spec.mjs` | A coordinator reports an event-day issue; PMCM resolves it in live ops with a resolution note; the coordinator sees it resolved with the note. |
| `uat-follow-ups.spec.mjs` | UAT follow-ups: coordinators see every issue, take one in their role, and only the designated operator resolves with a note; the operator logs an asset return PMCM sees with who handled it; a supplier saves a third quote version under the deadline disclaimer and withdraws a booking with a reason; PMCM cannot accept a repeat inquiry and declines it as Other in words; rules and compliance open from their own page with phase toggles, not from Post-event, and the client sees accepted file types. |
| `event-games.spec.mjs` | A guest joins a live poll with the host PIN and votes; the host dashboard shows the vote. |
| `post-event-feedback.spec.mjs` | After the recorded end, a guest sends feedback and the client a testimonial; PMCM approves both. |
| `privacy-requests.spec.mjs` | Client asks for a copy of its data; PMCM approves; the client sees it in progress. |
| `pmcm-records.spec.mjs` | PMCM signs and sends an addendum that takes effect when the client signs; moves a compliance risk to mitigated with a reason; logs a quote given by phone and selects it; edits, turns off and turns back on a workspace rule. |
| `client-planning.spec.mjs` | The client prefers one of PMCM's shortlisted venues; adds and confirms its own supplier and reads a risk PMCM raises; finds a sent statement in its notification inbox and marks all read. |
| `planning-operations.spec.mjs` | PMCM creates, previews and applies a planning template, completes a task, and confirms reapplying cannot duplicate it. PMCM previews and records a postponement, the client and booked supplier see the new date, and plan sync moves the eligible task while preserving completed work, bookings and payment milestones. |
| `run-sheet.spec.mjs` | PMCM authors a schedule day and segment. The PMCM printable run sheet and the assigned coordinator's run sheet show the programme. |
| `walk-in.spec.mjs` | PMCM opens walk-ins for a private event. A guest submits their arrival and an assigned registration coordinator registers and flags a second walk-in. PMCM verifies and checks both in, and the coordinator sees their arrivals. |
| `operational-records.spec.mjs` | PMCM requests and accepts an accreditation document with its own deadline, and records, rescores and mitigates a pre-event risk. |
| `floorplan-editor.spec.mjs` | PMCM places a registration desk in the 2D editor and reopens the saved draft. Desktop only because phones open the editor view-only. |
| `qr-pass.spec.mjs` | A guest opens their personal pass and staff check them in using its displayed code. The camera flow is also exercised with a simulated stream and decoded QR value. |

The supplier delivery and live-poll journeys prepare the supplier ingress/egress schedule and poll configuration through the API. The walk-in journey activates the seeded registration coordinator through a captured synthetic invitation. The camera test simulates QR decoding and does not verify a physical camera or the browser's native decoder.

The normal manual-test database is never reset. Owned test processes and the temporary inbox/database are removed after the run. Private logs, env files, synthetic MFA secrets and failure traces stay in the ignored `.local-dev/browser/<run-id>/` directory. Inspect a failed HTML report with `npx playwright show-report <report-directory>`. Traces may contain synthetic credentials and email tokens; CI uploads only failure reports/results for seven days, never environment, actor or API log files. A cancelled runner/job still needs its normal process/container teardown; do not kill unrelated Node processes.

Use `npm run test:browser -- --project=desktop` for one viewport and `--grep <title>` for a focused journey. Production mode is the default and always builds from the current source. `--server=development` selects the development servers; only that mode accepts `--skip-build`, after a successful API build from the same source. `npm run test:browser:guards` checks environment refusal, coverage completeness, execution selection and timing comparison without touching a database.

The harness prints elapsed time and pass/fail status for database creation, Mailpit, migrations, each fixture seed, API compilation/readiness, fixture preparation, each production portal build, portal readiness, Playwright, and cleanup. The private run directory contains `timings.json` with those phase durations and total elapsed time. Records also identify the revision, server mode, viewport, sample, runtime/runner configuration and complete-suite status. They exclude connection strings, credentials, process arguments, and exception details. Compare complete successful runs, including setup and builds, before attributing a change to faster test execution.

## First-load report

`BROWSER_FIRST_LOAD=1 npm run test:browser -- --project=desktop --grep "first load of key pages"` loads key pages of every portal three times each in fresh contexts and records when each API read starts and ends. It prints, per page, the reads, when the first starts and the last ends, the serial steps (a read that starts only after every earlier one has finished), the idle time between steps, and any path read twice, and writes `first-load-<project>.json` to the private run directory. Local timings are too noisy to gate on; use it to compare a change against `staging` on the same machine. A page whose own reads wait for its shell shows an extra step with about 150 ms idle: start those reads from the route (`EVENT_PAGE_READS` in the event portal, the route prefetch in the client dashboard view-model).

## Compare complete server modes

The manual Browser acceptance workflow accepts `server=production`, `development`
or `compare`, with one or five repetitions. Comparison mode runs both viewports
for each server and sample, alternating submission order. Every job checks out
the same immutable revision resolved by the bootstrap. Each gets a fresh runner,
database and complete fixture preparation. The installed-dependency and pinned
headless Chromium archives are prepared before sample jobs; system browser
libraries still install on each machine.

Replace `BRANCH` and `RUN_ID` with the branch and comparison workflow run:

```bash
gh workflow run browser-acceptance.yml --ref BRANCH -f server=compare -f repetitions=5
gh run download RUN_ID --pattern 'browser-timings-*' --dir .local-dev/browser-comparison/RUN_ID
node scripts/e2e/browser/compare-timings.mjs .local-dev/browser-comparison/RUN_ID 5
```

The analyzer requires every mode/viewport/sample exactly once, successful cleanup,
complete suites, matching revisions/runtime/image configuration, and all required
build/setup phases. Filtered or failed runs cannot establish a speedup. Its
critical-path statistic is the maximum desktop/mobile harness duration per
sample; it reports median and range for each mode and viewport. It includes API
and all four portal builds, migrations, fixtures, acceptance and cleanup, and
excludes runner queue/dependency bootstrap. Five samples with separated ranges
are required for `productionClearlyFaster=true`. Do not switch a default based
on an incomplete or inconclusive comparison.

The manual workflow also downloads only its own safe timing artifacts, runs this
analyzer, and uploads `browser-server-comparison-<run-id>` with JSON and Markdown
results. In comparison mode the required browser aggregate includes that job.
Failure reports/traces are uploaded for the first sample of each mode/viewport
only, bounding repeated diagnostic storage. Every sample still runs and gates
the complete suite, and all samples upload safe timings.

## Registered page coverage

Run `npm run test:browser -- --grep "all registered pages"` for the route sweeps. Each viewport has four independently selectable tests: `all registered pages render: client`, `supplier`, `event`, and `guest`. For example, `npm run test:browser -- --project=desktop --grep "all registered pages render: event"` checks PMCM's complete route group. This split preserves every route and the existing cross-role journeys. The sweeps carry the `@routes` tag, so `--grep @routes` runs all of them and `--grep-invert @routes` runs everything else.

Each group discovers its portal's `page.tsx` routes and expands dynamic views from the client and PMCM navigation registries. Supplier section variants come from the supplier navigation registry. An unresolved parameter or a page template without a case fails the sweep, so new routes require coverage. The completed group also requires a passing record for every expected route; a partially executed group cannot pass as complete.

Each sweep signs in real fixture actors and prepares the data needed by its portal: a new event/client, approved official layout, supplier invitation, or guest game session. It checks rendered main content, dashboard authentication, uncaught browser errors and failed API loads. Missing-link and unavailable-session states are separate cases; the lifecycle journeys exercise valid activation and conforme links. Passing route coverage establishes that pages render and load their initial data, not that every action or workflow state works.

On the mobile project, each signed-in dashboard route also checks that every current sidebar destination appears in the bottom tabs, phone header or More sheet; a page with a phone bar but no sidebar destinations to compare fails. The first page showing each distinct phone bar (a portal's, one inside an event) is then tapped through: every tab and top-bar icon must open its page, and More, opened by a tap without a keyboard focus ring, must open its first row and light up there.

The mobile and tablet projects record horizontal overflow by page (`document.documentElement.scrollWidth > document.documentElement.clientWidth`; mobile emulation zooms out to fit wide pages, so `window.innerWidth` grows with them and cannot show overflow), naming the elements that push the page wide. They also record text that a hidden-overflow box cuts off without an ellipsis. Both appear in the coverage report and console summary; neither fails the sweep, except overflow on the client calendar and PMCM client dossiers, which must fit a phone.

The `tablet` project (iPad Mini, 768px) runs only the route sweep. 768px is the narrowest width that keeps the sidebar, so it leaves pages the least room. Pull requests and the nightly run add it to the mobile job; manual timing comparisons leave it out. Phones and tablets run on Chromium. `BROWSER_WEBKIT=1` runs them on WebKit as an iPhone 14 and an iPad Mini, after `npx playwright install webkit`; no project emulates a notch, so safe-area padding is checked only on a device.

The coordinator portal's one `/coordinator` route is checked separately across its supported `?view=` pages using the seeded Marco actor, since the shared PMCM route sweep signs in as PMCM. The desk opens the coordinator's current event on its own. The mobile coordinator test uses the same navigation, tap-through and overflow reporting.

To inspect route screenshots at a narrower phone width, set `BROWSER_PHONE_WIDTH` to an integer from 320 to 767. For example, PowerShell: `$env:BROWSER_PHONE_WIDTH='390'; $env:BROWSER_SCREENSHOTS='1'; npm run test:browser -- --project=mobile --grep "all registered pages"`.

The supplier directory check creates 26 synthetic suppliers and verifies the 25-row boundary, distinct next-page records, return to the previous page, search resetting the page, and the 50-row option. This validates that directory's controls; it does not establish that other lists are paginated.

Each group writes `page-coverage-<viewport>-<portal>.json` into the private run directory after each route. Reports contain page paths and results with personal guest pass tokens redacted. Completed reports are attached to the Playwright test; partial reports remain available after a setup or route failure.

## History data and screenshots

`BROWSER_SEED_HISTORY=1` also seeds the five-year `history` profile into the disposable database, so lists,
calendars, archives and finance screens render with years of data. `BROWSER_SCREENSHOTS=1` saves a full-page
screenshot of every route the page-coverage sweep visits, per viewport and portal, under
`.local-dev/browser/<run-id>/screenshots/<viewport>/<portal>/`, numbered in visit order. A route that fails its
checks is saved with a `FAILED-` prefix. Invitation tokens are redacted from file names. With both set,
`history-gallery.spec.mjs` also signs in the seeded fixture accounts (Ana as client, XPERTO as supplier, PMCM and
Marco as coordinator) and saves their main screens over the history data under `history-<role>/`; the route sweep
signs in fresh actors, so this is where years of data show. Both are off in CI, where the gallery skips.

```powershell
$env:BROWSER_SEED_HISTORY='1'; $env:BROWSER_SCREENSHOTS='1'; npm run test:browser
```

## Local test inbox for manual development

Set `PRISM_LOCAL_MAILPIT=1` before the ordinary startup wrapper (PowerShell: `$env:PRISM_LOCAL_MAILPIT='1'; .\start-prism.cmd`). It starts a checkout-specific, loopback-bound Mailpit container and prints the inbox URL; generated Node and Docker env files select `PRISM_MAIL_TRANSPORT=mailpit` and `PRISM_MAILPIT_URL`. The API uses Mailpit's HTTP send endpoint through the existing mail transport seam. Both plain text and HTML are captured for auth and notification emails. No Resend key or external forwarding is configured, so no email-provider credits are used. Captured mail stays local and is not delivered to real recipients.

Without the opt-in, local mail still uses the API log. The local stop wrapper stops the checkout's inbox; it preserves unrelated containers. Production rejects `mailpit` and `log` transports and continues to require Resend. Mailpit is a test adapter and does not prove Resend delivery, DNS authentication or inbox placement.

## CI

`Browser acceptance` runs on affected pull requests, on demand, and daily at 03:00 Asia/Manila on the default `staging` branch code. Pull requests and the nightly run split each viewport across jobs (`browserJobMatrix` in `execution.mjs`): PMCM's route sweep (`@event-routes`, the longest test) in one job; the other route sweeps (`@routes`) in another; the tablet sweep in its own job; and the journeys in three Playwright shards (`--grep-invert @routes --shard=n/3`). Together the parts select every test once per viewport. Every job is a separate GitHub-hosted runner with its own disposable PostgreSQL/Mailpit, pinned Playwright Chromium and production build of the current source, so tests are written to run alone, as `--grep` already requires. The jobs restore the Turbopack build cache (`prism-next-v1-*`, saved once per revision by the desktop PMCM route job), so a job recompiles only what changed. Acceptance builds skip Next's type check (`PRISM_NEXT_SKIP_TYPECHECK`); `Node quality` typechecks and `Node build` runs the deployment `next build` with its type check. Manual comparison and development runs keep one complete suite per viewport. Each harness invocation retains one worker: MFA/session files, fixture accounts, and mutable game state are shared within that invocation and are not safe for unrestricted worker concurrency. No hosted credentials are needed.
