---
type: "Playbook"
title: "P.R.I.S.M portal accounts"
status: canonical
---
# P.R.I.S.M portal accounts

## Portals

| Portal | App | URL | Who signs in |
| --- | --- | --- | --- |
| Client | `apps/client` | http://localhost:3001/sign-in | Approved client |
| Supplier | `apps/supplier` | http://localhost:3002/sign-in | Approved supplier |
| Guest | `apps/guest` | http://localhost:3003/open | Event access code (no password account) |
| Event command | `apps/event` | http://localhost:3004/sign-in | PMCM admin + coordinator |
| API | `apps/api` | http://localhost:4000 | Shared backend for all portals |

Anyone with an account can also start at http://localhost:3001/start ("Sign in to P.R.I.S.M."): clients stay on the
client portal, and suppliers and PMCM staff land in their own portal already signed in. Clients and suppliers sign in
with a six-digit emailed code by default (the password is the other choice); with `PRISM_MAIL_TRANSPORT=log` the code is
written to the API log. PMCM staff and coordinators use their password and authenticator, with backup codes for a lost
phone and an optional 30-day trusted device.

Sessions live in HttpOnly cookies the API sets, one per portal (`prism_api_client`, `prism_api_supplier`,
`prism_api_event`). The browser sends them only when the portals and the API share a site, and the API picks the
cookie by the request's origin, so `PRISM_*_PORTAL_URL` must match the portal's origin exactly (`localhost` and
`127.0.0.1` are different). Set `PRISM_SESSION_COOKIE_DOMAIN` when the API and portals are on different subdomains.

These are the primary checkout's ports; a linked worktree prints its own with
`npm run ports` (see [parallel worktrees](parallel-worktrees.md)).

## Account page and sign-in security

Every portal's account menu opens **Account** (`/dashboard/account`; the coordinator portal's `/coordinator?view=account`). Use it to check the
flows below on a fixture account; each one is audited and each confirmation takes the account's current password.

| Row | What to expect |
| --- | --- |
| Name, Password | A password change ends every session, so sign in again with the new one. A wrong current password is a 403, counts toward the sign-in lockout and does not sign the person out. The 10-minute lockout after repeated wrong passwords blocks new sign-ins only; devices already signed in keep working. |
| Two-step sign-in | Off by default for clients, suppliers and coordinators; on and not removable for PMCM admins. Enabling shows a QR and key for an authenticator app and turns on only after a correct code. Sign-in then asks for the six-digit code after the password. PMCM's account list shows who has it on and **Reset two-factor** works for any account. |
| Devices | Each sign-in records its browser. Any other device can be signed out on its own, or all of them at once; the menu's Sign out ends only this device. A session from before device sessions existed ends every session when it signs out. |
| Sign-ins | The last 10 sign-ins with browser and whether each worked. A banner shows only when sign-ins failed since the last visit. |
| Email | Enter the new address and the password. A link goes to the new address and a notice to the current one; the row shows the change as waiting until the link is opened (it can be sent again or withdrawn). The link opens `/confirm-email` on any portal and switches the account everywhere, ending all sessions. With `PRISM_MAIL_TRANSPORT=log` the link is written to the API log; with `mailpit` it arrives in the capture inbox. Confirming does nothing if another account took the address meanwhile. A password change or reset, a PMCM **Reset two-factor** and erasing the account each withdraw a waiting change, so its link stops working. |

Clients and suppliers also see their PMCM contact and a Privacy summary on the page. Changing an email for a fixture account moves its
events and records with it, so use a disposable database for that check.

## Development authenticator rescan

After password verification, an already enrolled PMCM administrator can select
**Show authenticator QR** on the code-entry screen when both the event portal
and API run with `NODE_ENV=development`. Scan it with the authenticator app,
then enter its current six-digit code. **Hide authenticator QR** removes it
from the screen.

The QR uses the existing enrollment; it does not reset the secret, consume the
challenge or complete sign-in. `POST /api/auth/2fa/development-qr` requires the
active signed sign-in challenge and returns a non-cacheable response. Production,
test and unspecified API environments return 404. Production portal builds omit
the rescan control. First-time authenticator enrollment retains its normal QR.

## Local accounts

The local database (local Supabase, `postgres` on port 54322) holds the
[`accounts`, `portal-uat` and `showcase` profiles](environments-and-fixtures.md#accounts-then-scenarios).
Every account accepts the privacy notice at first sign-in, and PMCM admins enroll an
authenticator. Coordinators sign in at the event sign-in and land on `/coordinator`.

### Showcase accounts

Seeded by `showcase`. The passwords come from `.local-dev/showcase-seed.env`.

| Portal | Role | Name | Email | Password |
| --- | --- | --- | --- | --- |
| Event command | `pmcm-admin` | Antone Torres | `antoneeeeetorres@gmail.com` | `JEURu5Sns-A52pi7-Aa1` |
| Event command | `coordinator` | Anthony Torres | `anthony.torres.cics@ust.edu.ph` | `ke0YpAf7kyosc_sL-Aa1` |
| Supplier | `supplier` | Torres Lights and Sound | `torres.antoneeeee@gmail.com` | `1nljxpJo8zGWkunO-Aa1` |
| Client | `client` | Anthony Torres (HIMAP) | `t.anthony.playz@gmail.com` | `j8eTWm-HVqU3aBGH-Aa1` |

The client owns every showcase event (`shw_evt_*`). Guest pass codes are in
[Showcase](environments-and-fixtures.md#showcase).

### UAT accounts

Seeded by `accounts`; `portal-uat` adds the six UAT events. The local database uses the full fixture seed's
passwords for these synthetic accounts.

| Portal | Role | Name | Email | Password | Notes |
| --- | --- | --- | --- | --- | --- |
| Event command | `pmcm-admin` | Ms. Mys | `mys@pmcm.test` | `prism-admin` | Authenticator enrolled |
| Event command | `pmcm-admin` | PMCM Approver | `approver@pmcm.test` | `prism-admin` | Approves billing corrections Ms. Mys requests |
| Event command | `coordinator` | Marco Santos | `marco@pmcm.test` | `prism-coordinator` | Assigned to UAT Live Ops Event and UAT Archived Event |
| Client | `client` | Ana Reyes | `ana@ayala.test` | `prism-client` | Client of every UAT event |
| Supplier | `supplier` | XPERTO Registration | `ops@xperto.test` | `prism-supplier` | Tier 1 digital registration |
| Supplier | `supplier` | Bloom Florals | `flowers@bloom.test` | `prism-supplier` | Tier 2 florals |

| Event id | Name | Status | Guest code |
| --- | --- | --- | --- |
| `evt_uat_ops_261121` | UAT Operations Supplier Booking | planning | `UAT-OPERATIONS-1121` |
| `evt_uat_gala_261201` | UAT Garden Celebration | planning | `UAT-GARDEN-1201` |
| `evt_uat_live_261024` | UAT Live Ops Event | planning | `UAT-LIVE-1024` |
| `evt_uat_guest_261020` | UAT Guest Feedback | completed | `UAT-GUEST-1020` |
| `evt_uat_closure_261019` | UAT Closure Event | completed | `UAT-CLOSURE-1019` |
| `evt_uat_archived_260815` | UAT Archived Event | completed | `UAT-ARCHIVED-0815` |

Guests enter any display name with the code.

### Hosted environments

These tables describe the local database only. Matching emails in staging/UAT do not mean the same passwords apply
there; check [environment identity](environments-and-fixtures.md#environment-identity) and exchange credentials
privately.

## How to load / refresh accounts

API startup does **not** seed data. Load the profiles above with the
[seed CLI](environments-and-fixtures.md#accounts-then-scenarios): `accounts`, then `portal-uat`, then `showcase`.
Reruns never change an existing account's password or 2FA.

### Full fixture seed

`db:seed:fixtures` creates the same six UAT emails on a new disposable database with fixed passwords
(`prism-admin`, `prism-client`, `prism-coordinator`, `prism-supplier`) and the Ayala Tech Summit event (guest code
`AYALA-TECH-YALA`).

1. Create a local PostgreSQL database named `prism_sample_disposable` and apply the Prisma migrations to it.
2. Set canonical `DATABASE_URL` to that local database. Runtime precedence is `DATABASE_URL`, `SUPABASE_DB_URL`, `PRISMA_DATABASE_URL`, then `DIRECT_URL`. A configured `DIRECT_URL` overrides migrations only; clear it or point it at the same local database, then apply migrations with `npm --workspace prism-api run db:setup`.
3. Run the explicit seed command from the repository root:

   ```bash
   npm --workspace prism-api run db:seed:fixtures -- --confirm-disposable-db prism_sample_disposable
   ```

   The command refuses production, remote URLs, a different database name, and populated fixture tables across all Prisma models. It writes directly through Prisma, does not start the API server, and never deletes existing rows. Stop the API and other database writers, and run only one seed command at a time: the empty-database check completes before fixture writes begin. Use a newly created disposable database.

After the command completes, the six fixture accounts sign in with the fixed passwords. The seed only runs on an empty database; to pick up accounts added to the seeder later, create a new disposable database.

## Portal boundaries

- **Client** only accepts `client` role sessions.
- **Event command** accepts `pmcm-admin` and `coordinator`.
- **Supplier** only accepts `supplier` role sessions.
- **Guest** does not use email/password login. Guests open an event pass with the access code shown in the PMCM selected-event workspace (and the codes above).

Signing into the wrong portal with a valid account from another role returns a portal-boundary message; use the URL for that role.

## Source of truth in code

| Concern | Location |
| --- | --- |
| UAT accounts, suppliers, coordinators | `apps/api/src/fixtures/seed-accounts.mjs` |
| UAT events | `apps/api/src/fixtures/portal-uat.json` |
| Showcase accounts and events | `apps/api/src/fixtures/showcase/showcase-catalog.mjs` |
| Full fixture seed (fixed passwords) | `apps/api/src/fixtures/local-fixture-seeder.ts` |
| Guest access-code derivation | `apps/api/src/modules/operations/application/guest/guest-workflow.service.ts` (`guestAccessCode`) |
| Product / ops docs | [`../index.md`](../index.md), [`../product/actual-system.md`](../product/actual-system.md) |

## Security note

These credentials are intentional development fixtures. Do not use them in production or shared environments.
