---
type: "Playbook"
title: "Prism environments and fixture commands"
description: "Explicit database selection, repeatable portal scenarios, and migration history inspection."
tags: [runbook, environments, fixtures, uat]
status: canonical
updated: "2026-12-01"
authority: operational
audience: [developers, QA, agents]
scope: "database selection, synthetic accounts, and portal UAT scenarios"
last_verified: "2026-12-01 showcase profile applied, rerun, verified and read back through the client, supplier, coordinator, guest and PMCM APIs on local; 2026-11-18 seeded notification tables re-checked against portal-uat.json; 2026-11-11; seed CLI flags, target guards, account catalog, history profile (applied, verified and re-run on a disposable local database) and db-doctor history mode reviewed; hosted identity unverified"
sources:
  - id: seed-cli
    resource: "apps/api/scripts/seed.mjs"
    title: "Standalone seed CLI"
  - id: seed-target
    resource: "apps/api/scripts/seed-target.mjs"
    title: "Seed env-file loading and target guards"
  - id: seed-accounts
    resource: "apps/api/src/fixtures/seed-accounts.mjs"
    title: "Accounts profile catalog"
  - id: showcase-catalog
    resource: "apps/api/src/fixtures/showcase/showcase-catalog.mjs"
    title: "Showcase profile catalog"
---
# Environments and fixture commands

## At a glance

- **Purpose:** Prepare synthetic portal accounts and scenarios with an explicit CLI.
- **Use/change when:** Selecting environments or changing fixture prerequisites/commands.
- **Verify with:** Read-only dry-run/verify, migration comparison, and portal flows.

## Dashboard music

Set `NEXT_PUBLIC_SPOTIFY_PLAYLIST_URL` in each portal environment before building to enable its optional Spotify playlist dock. The value must be an HTTPS Spotify playlist URL; leave it blank to disable the dock. The listener starts playback in Spotify, and availability depends on their Spotify and browser session. Dashboard navigation keeps the dock open; closing it or leaving the dashboard stops playback. Restart development servers after changing this value.

## Environment identity

Local startup generates the checkout's database environment and applies
migrations, preserving data; seeding remains separate. Generated files, ports,
and per-worktree isolation are described in the
[local development runbook](docker-dev-testing.md#one-database-url).

Staging/UAT is a hosted test environment whose database and portal project IDs
must be verified from deployment configuration. **Talga** is an informal name
for a UAT seed target; its provider project ID, host, and relationship to
staging are **unverified in this repository**. Do not use the name as a database
selector. Matching usernames do not establish password scope. Production is
never seeded.

Use one `DATABASE_URL`; `DIRECT_URL` is migration-only. Port-5432 session poolers
are supported. Port-6543 transaction poolers are refused for transactional seeding.

## Disposable browser and mail testing

`npm run test:browser` (after `npx playwright install chromium`) creates and
removes its own disposable database, API/portal processes and Mailpit inbox;
normal development data is preserved. `PRISM_LOCAL_MAILPIT=1` before the
ordinary startup wrapper captures local mail in Mailpit instead of the API log.
Ports, focused commands, artifacts, and coverage are in the
[browser acceptance guide](../../scripts/e2e/browser/README.md).

## Select a private env file

The seed CLI loads only the selected file for database/seed settings. Inherited
URLs cannot redirect it; no implicit `.env` is loaded. Use absolute paths because
workspace npm commands run in `apps/api`. `PRISM_ENV_FILE` is also accepted.

```dotenv
DATABASE_URL=<local PostgreSQL URL>
PRISM_SEED_ENV=local
```

For hosted UAT set `PRISM_SEED_ENV=uat`, inspect the target without connecting,
and pin the printed fingerprint as `PRISM_SEED_TARGET` in the same private file:

```powershell
npm --workspace prism-api run db:seed -- --env-file <absolute-private-file> --show-target
```

Check the sanitized host/database against the intended project first. The
fingerprint includes the username to distinguish projects on shared poolers.
It pins operator-selected configuration; it cannot prove a mislabeled target
is non-production. `NODE_ENV=production` is always refused. URLs/passwords are not printed.

## Accounts then scenarios

`accounts` creates six missing users, two supplier categories, two suppliers,
and three coordinators (including a second general coordinator for handoff coverage). Existing passwords, 2FA, approval/lockout state, and edits
are preserved. New accounts are approved synthetic test actors. Missing users
need these private file values, at least 12 characters each:

```dotenv
PRISM_SEED_PASSWORD_ADMIN=<private value>
PRISM_SEED_PASSWORD_CLIENT=<private value>
PRISM_SEED_PASSWORD_COORDINATOR=<private value>
PRISM_SEED_PASSWORD_SUPPLIER=<private value>
```

The CLI uses the API's password hashing implementation and never prints values.
Dry-run/verify and reruns with existing users need no passwords. Account emails
and portal paths are in [portal accounts](portal-accounts.md). The old local
passwords apply only to the legacy local seed, not this command or hosted users.

```powershell
npm --workspace prism-api run db:seed -- --profile accounts --env-file <absolute-private-file> --dry-run
npm --workspace prism-api run db:seed -- --profile accounts --env-file <absolute-private-file>
npm --workspace prism-api run db:seed:verify -- --profile accounts --env-file <absolute-private-file>
npm --workspace prism-api run db:seed -- --profile portal-uat --scenario-date 2026-10-24 --env-file <absolute-private-file> --dry-run
npm --workspace prism-api run db:seed -- --profile portal-uat --scenario-date 2026-10-24 --env-file <absolute-private-file>
npm --workspace prism-api run db:seed:verify -- --profile portal-uat --scenario-date 2026-10-24 --env-file <absolute-private-file>
```

The explicit scenario date is the live event's calendar date. Times of day are **Asia/Manila**; calendar dates
(event, briefing, milestone and schedule-day dates) are stored at UTC midnight, the same as dates the app writes, so
the live event reads as today in every portal. Databases seeded before 2026-11-11 keep the earlier Manila-midnight
dates, which show one day early; reseed a new disposable database to correct them.
Planning is 28 days later; feedback/closure/archive examples are earlier. Other
scheduled dates shift equally. Stable legacy ID date suffixes remain identifiers.

Billing covers every client payment state on Ana's events: closure paid in full; guest feedback with the balance
overdue and part of it disputed; live ops part paid over three payments, with a payment still to verify, a rejected
transfer and a pending correction; the operations booking unpaid with money the client reported held unapplied; and a
draft source on the archived event. Bloom Florals has a late deposit and a scheduled balance; both selected supplier
quotes are locked, as selection locks them in the app. PMCM's payment details are seeded too (a BPI account, a GCash
account with a small stand-in QR image, and a cheque payee that is turned off), because statements cannot be issued and
clients are shown no account without them. The stand-in QR only shows how the image displays; it does not scan.

Notifications give Ana, XPERTO, Ms. Mys and Marco each an inbox: new and opened notices from the last hour to 40 days
back across several events, some on email and Viber together, notices that ask for acknowledgment (one overdue and
already escalated, others due soon), and one with no event or link. Times are relative to when the seed runs, so
"Today" and "Yesterday" are always populated.

Each event has a different type (product launch, conference, gala, corporate event, workshop), so the events cards show
each generated cover. A sixth event, UAT Garden Celebration (a private celebration), is on track with nothing waiting
on PMCM, and XPERTO has a second booking on it, confirmed and still to sign its contract.

Dry-run/verify are read-only. Verify fails for missing rows. Apply inserts missing
rows in one transaction and serializes seed commands with an advisory lock.
Identity/link conflicts fail before writes; constraint errors roll back all inserts.
Reruns preserve tokens, statuses, dates, and tester edits. A new scenario date or
clean replay needs a new disposable database. There is no implicit reset/delete.

### Five-year history

`history` adds five years of synthetic events on top of `accounts`, anchored to the
same `--scenario-date`: four years back and one year ahead, four events a month
(about 240 events and 4,900 rows). Each event carries the records of its stage:

| Stage (event date vs scenario date) | Records |
| --- | --- |
| Archived (more than 45 days ago) | Inquiry, signed conforme, briefing, selected quotes, cost estimate, issued proposal, sent billing statement, paid deposit and balance, coordinator attendance, check-ins, guest feedback, and for most clients a closeout survey and testimonial |
| Closing out (last 45 days) | As archived, but not archived: balances partly paid or open, testimonials pending moderation |
| Live (the scenario date) | Two events on event day, one for the client fixture account, with check-ins from the last hours |
| Planning (next 75 days) | Signed conforme, briefing, confirmed suppliers, approved proposal, billing with a paid deposit for the next 45 days, acknowledged coordinators |
| Briefing (75–200 days ahead) | Signed conforme, briefing and open quote requests |
| Inquiry (more than 200 days ahead) | Accepted, pending and new inquiries; earlier dates also include declined inquiries |

Every fifth event belongs to the client fixture account (`ana@ayala.test`), so the
client portal shows a history too. Four history suppliers (catering, lights and sound,
photo and video) join the accounts profile's two. The data is deterministic: the same
scenario date produces the same rows, and reruns insert nothing.

```powershell
npm --workspace prism-api run db:seed -- --profile history --scenario-date 2026-11-11 --env-file <absolute-private-file> --dry-run
npm --workspace prism-api run db:seed -- --profile history --scenario-date 2026-11-11 --env-file <absolute-private-file>
npm --workspace prism-api run db:seed:verify -- --profile history --scenario-date 2026-11-11 --env-file <absolute-private-file>
```

It can share a database with `portal-uat`; their records do not overlap.

### Showcase

`showcase` fills every portal for four real accounts with 30 events, five at each lifecycle stage. Unlike the other
profiles it is meant to be edited and rerun: the catalog is
[`showcase-catalog.mjs`](../../apps/api/src/fixtures/showcase/showcase-catalog.mjs) (accounts, suppliers,
coordinators, and each event's stage, step, company, venue, guests and package lines), and
[`showcase-rows.mjs`](../../apps/api/src/fixtures/showcase/showcase-rows.mjs) turns every entry into the records its
stage and step would have. Change the catalog and run the command again.

| Account | Role | Portal |
| --- | --- | --- |
| `antoneeeeetorres@gmail.com` | PMCM admin | event (3004) |
| `anthony.torres.cics@ust.edu.ph` | Coordinator, leads every event from pre-planning on | event (3004) |
| `torres.antoneeeee@gmail.com` | Supplier (Torres Lights and Sound), quotes on every event from briefing on | supplier (3002) |
| `t.anthony.playz@gmail.com` | Client, owns all 30 events | client (3001) |

| Stage | The five events |
| --- | --- |
| Inquiry | new web inquiry; logged by phone and pending; bid being prepared; bid submitted; declined |
| Briefing & proposal | briefing not started; briefing submitted (ocular visit requested); proposal in draft (the supplier account still has to quote); proposal sent with Options A and B; revision requested |
| Conforme | approved, conforme not prepared; approved Option B; conforme sent; resent as version 2; sent 12 days ago with a reminder |
| Pre-planning | downpayment due, booking and coordinator assignment to confirm; client reported a payment to check; suppliers confirmed with a creative task and a scope change to review; HIMAP Year End Party with guests, run of show and games; final week, frozen |
| Onsite (the scenario date) | registration open; program running; urgent audio issue; lights and sound crew late; wrapping up |
| Post-event | wrap-up pending; collecting guest feedback; balance overdue and disputed, one supplier payout late; closeout complete; archived |

Each event carries what its stage would have: briefing, ocular visit, competing supplier quotes, cost estimates and
the issued proposal, a conforme built and hashed by the app's own `buildConformeQuotation` (contract amounts on the
event, billing issued from them with 12% VAT), statements, payments and receipts, supplier bookings, schedules,
payables and payouts, coordinators and coverage, guests with check-ins, run of show, event-day tasks and issues, word
scramble games, messages, file requests, wrap-up, feedback, closeout and supplier reviews, plus each account's
notifications.

Floor plans follow the floorplan workflow: the client's layout ideas from the proposal on; PMCM's official layout once
the conforme is signed, as a draft (downpayment due), in client review (payment reported), then approved with the
client's approval recorded, and the invited guests seated at their tables. Each layout is a real scene sized to the
venue's guest count (stage, LED wall, round tables of 10, buffet, registration, photo wall), built with the app's
scene converter and clear of every layout check.

Files are real PDFs in storage, recorded the way the app records them: each issued proposal and billing statement
rendered by the app's own renderers, every confirmed supplier's signed contract (accepted, or waiting for review while
the downpayment is checked), the client's program flow and brand guide from the signed conforme on, and the client's
proof for the reported payment. The conforme, receipts and statements of account are rendered on request, as in the
app.

**Rerun replaces the showcase.** Apply deletes every showcase record (ids start with `shw_`) and everything the app
has since attached to a showcase event, children first by the database's foreign keys, then inserts the catalog
again, in one transaction; edits made by clicking around showcase events are lost. Audit log entries are kept
(the log is hash-chained). Accounts, suppliers, supplier categories and coordinators are matched by email or slug:
an existing record is reused as it is, and a missing one is created once and never changed by later runs, so
passwords, 2FA and trusted devices survive. An existing user with one of the account emails but another role stops
the run before any change. New accounts need these private file values (12 characters or more); reruns need none:

```dotenv
PRISM_SEED_PASSWORD_SHOWCASE_PMCM=<private value>
PRISM_SEED_PASSWORD_SHOWCASE_COORDINATOR=<private value>
PRISM_SEED_PASSWORD_SHOWCASE_SUPPLIER=<private value>
PRISM_SEED_PASSWORD_SHOWCASE_CLIENT=<private value>
```

The files go to the storage the API reads, so the env file also needs the API's storage settings
(`PRISM_STORAGE_PROVIDER` and its `PRISM_STORAGE_*` values); the run stops without them. Locally, start the stack with
storage (`PRISM_LOCAL_SUPABASE_STORAGE=1` before `start-prism.cmd`; see [portal storage](portal-storage.md)) and copy
the four `PRISM_STORAGE_*` lines from `.local-dev/api.env`. Files the app stored on showcase events are deleted with
their records when the refresh commits.

```powershell
npm --workspace prism-api run db:seed -- --profile showcase --scenario-date 2026-12-02 --env-file <absolute-private-file> --dry-run
npm --workspace prism-api run db:seed -- --profile showcase --scenario-date 2026-12-02 --env-file <absolute-private-file>
npm --workspace prism-api run db:seed:verify -- --profile showcase --scenario-date 2026-12-02 --env-file <absolute-private-file>
```

Use the day you want "today" to be as the scenario date; rerun with a new date to move everything. For hosted UAT,
pin the target first (`--show-target`, `PRISM_SEED_ENV=uat`, `PRISM_SEED_TARGET`) as above. The running API reacts to
the seeded events like real ones: compliance checks, payment-at-risk and wrap-up reminders, and readiness requests.
On a hosted environment with mail turned on, those reach the four real inboxes; synthetic suppliers and coordinators
use `.test` addresses. Accounts accept the privacy notice and PMCM enrolls an authenticator at first sign-in.

Guest pass codes (guest portal `/open`):

| Event | Code |
| --- | --- |
| Ayala Land Brokers Summit | `AYALA-LAND-OSIT` |
| Mabuhay Airlines Cabin Crew Graduation | `MABUHAY-AIRLINES-HECK` |
| Orion Tech Hackathon Finals | `ORION-TECH-IERS` |
| HIMAP Year End Party | `HIMAP-YEAR-REND` |
| Sterling Bank Christmas Gala | `STERLING-BANK-OZEN` |
| Philippine Fintech Forum | `PHILIPPINE-FINTECH-TION` |
| Unilab Wellness Fair | `UNILAB-WELLNESS-GRAM` |
| Robinsons Retail Excellence Awards | `ROBINSONS-RETAIL-SSUE` |
| DLSU Alumni Homecoming | `DLSU-ALUMNI-LATE` |
| Jollibee Foods Team Builder | `JOLLIBEE-FOODS-PING` |
| Megaworld Lifestyle Malls Tenant Night | `MEGAWORLD-LIFESTYLE-APUP` |
| Globe Business Innovation Day | `GLOBE-BUSINESS-BACK` |
| Cebu Pacific Pilots Ball | `CEBU-PACIFIC-RDUE` |
| San Miguel Brewery Oktoberfest Kickoff | `SAN-MIGUEL-EOUT` |

Scenarios cover conforme/briefing, supplier workflows, guest/coordinator operations,
live schedules, games, and privacy review. Seeded notices are written straight into
the notification log and per-recipient inbox deliveries; no outbox row is queued, no
delivery worker or provider runs, and nothing is sent. Synthetic conforme records are marked as fixtures, not legal signatures.
Verify checks presence/ownership; check sign-in, 2FA, event access, and forbidden-role
behavior separately through the selected API/portals.

## Read-only migration comparison

```powershell
$env:PRISM_ENV_FILE = '<absolute-private-file>'
npm --workspace prism-api run db:doctor -- --mode=runtime --migration-history
```

Existing doctor/Prisma wrappers retain process-over-file environment precedence.
Clear stale database URL variables first. The doctor prints its URL source and
sanitized target. The comparison reads local SQL checksums and `_prisma_migrations`.
Pending, unfinished, mismatched, or missing-local-file entries cause nonzero status.
LF/CRLF-only checksum differences are reported separately as `lineEndingOnly`;
they do not indicate changed SQL and do not block seeding across Windows/Linux.
It never repairs records and does not detect every live-schema drift condition.
The seed refuses inconsistent history; apply schema migrations separately first.

The six published `20261021…_uat_*` migrations are gated on the
`prism.uat_seed_enabled` database setting; keep them immutable and maintain
scenarios in the CLI catalog instead. The CLI never enables that setting or
needs `ALTER DATABASE`. For a reported checksum mismatch, run this comparison
against the identified database and follow
[migration recovery](database-migrations.md#drift-and-failed-migration-recovery)
from exact evidence; do not rewrite applied SQL or ledger checksums to silence it.
