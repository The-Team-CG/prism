---
type: "Architecture Reference"
title: "P.R.I.S.M current architecture"
status: canonical
---
# P.R.I.S.M current architecture

This document is the canonical current architecture reference. Read it with
[`../../AGENTS.md`](../../AGENTS.md) for invariants, the
[`../product/actual-system.md`](../product/actual-system.md) for current product
behavior, and [`../product/future-state.md`](../product/future-state.md) for
target direction. Accepted architecture decisions are indexed in
[`decisions/`](decisions/).

## Architecture principles

| Principle | Rule |
| --- | --- |
| One internal operating system | P.R.I.S.M serves PMCM's event lifecycle; it is not a public multi-tenant SaaS shell. |
| Role-specific apps | PMCM/coordinator, client, supplier, and guest experiences remain separate apps. |
| One shared API | `apps/api` remains one NestJS API and one Prisma client. |
| Scoped contracts first | New role surfaces use scoped APIs and shared types instead of whole-system demo aggregates. |
| Fixtures are seed-only | Standalone `db:seed` commands insert missing local/UAT fixtures into explicitly selected targets; the full fixture seed (`db:seed:fixtures`) is fresh-loopback-only. See [environment/fixture commands](../runbooks/environments-and-fixtures.md). |
| PMCM owns official operations | PMCM owns official floorplans, supplier decisions, billing, compliance overrides, privacy operations, and audit review. |
| Portals are constrained views | Client, supplier, and guest portals see only role-safe event data. |
| High-risk dependencies are gated | Real storage, external auth, production notifications, QR/camera, and live AI require explicit approval, tests, and fallback behavior. |

## Runtime topology

```mermaid
flowchart LR
  Public["Public visitor"] --> ClientApp["apps/client :3001"]
  Client["Client"] --> ClientApp
  Supplier["Supplier"] --> SupplierApp["apps/supplier :3002"]
  Guest["Guest"] --> GuestApp["apps/guest :3003"]
  PMCM["PMCM and coordinator"] --> EventApp["apps/event :3004"]

  ClientApp --> Api["apps/api NestJS :4000"]
  SupplierApp --> Api
  GuestApp --> Api
  EventApp --> Api
  Api --> Prisma["Prisma data access"]
  Prisma --> Postgres["Postgres; local fixtures use a dedicated dev database"]
  Api --> Audit["Audit log"]
  Api --> Notifications["Notification outbox"]
  Api --> PareDispatch["PARE dispatch outbox"]
  Api --> AiGov["AI governance records"]
```

## Application boundaries

| App | Port | Primary actors | Owns | Must not own |
| --- | ---: | --- | --- | --- |
| `apps/client` | 3001 | Public visitors and signed-in clients | Landing, inquiry, sign-in/sign-up, conforme-gated dashboard, client action center, client-visible billing/docs/floorplan status, layout preferences. | PMCM command center, official floorplan editing, supplier private reviews, PMCM costs, audit/privacy operations. |
| `apps/event` | 3004 | PMCM and admin under `/dashboard`; coordinators under `/coordinator` | Sign-in, command inbox, selected event workspace, official floorplans, supplier review/selection, billing, compliance, live ops, event game hosting, closure, privacy/audit review. The coordinator portal (`app/(coordinator)`, `features/coordinators`) loads only the coordinator workspace and may import only the shared event-day features; `check:boundaries` keeps PMCM-only features out of it. | Public marketing, supplier self-service, guest public access, client-only dashboard ownership. |
| `apps/supplier` | 3002 | Suppliers and supplier applicants | Sign-in, assigned quotes, quote submission/revision, assignment confirmation, readiness, contract metadata, event-day status. | Other bids, PMCM private reviews, client data, internal PMCM costs. |
| `apps/guest` | 3003 | Guests and walk-ins | Access-code entry, event pass, consented check-in, walk-in flagging, moderated feedback, event game participation. | Planning, client/supplier dashboards, PMCM internals, cross-event reads. |
| `apps/api` | 4000 | All apps through HTTP | Workflows, role scoping, built-in auth/RBAC, Prisma access, audit, notification outbox, and AI governance. | UI rendering, app-local session ownership, role-specific visual decisions. |

## Shared packages

| Package | Responsibility |
| --- | --- |
| `packages/types` | Shared Zod write schemas, inferred write types, read-model interfaces, session keys, and contract parsing. |
| `packages/api-client` | Shared request helpers and typed API-client functions for role apps. |
| `packages/portal-query` | Portal resource caches and role-neutral background refresh mechanics; role apps supply actor identity, fetchers, and refresh callbacks. |
| `packages/floorplan-canvas` | The Pascal editor host (ADR-0010): `/editor` (`PrismFloorplanEditor`) and `/plugin` (the `prism:event-layout` plugin), the editor's seating list, and the template store adapter that role-owned portal storage injects. It does not read app identity or authorize, persist, or submit workflows. |
| `packages/floorplan-scene` | Pure floor plan scene logic shared by the API, the editor host and the client: scene validation, table seating extraction, plan drawings for the client's 2D views, and the builders for blank rooms, venue surveys and scenes from a piece list. No UI, HTTP, or browser state. |
| `packages/ui` | Shared shells, brand, public blocks and presentation primitives, plus screens every portal renders the same way (Account, calendar, notifications, file library, event cards, work list, payment cards, privacy requests). They are presentational: each role app injects its own data, actions and permissions through props, and the package owns no workflow, HTTP call or role data rule. Subpaths are registered in `packages/ui/package.json`. |
| `packages/tokens` | Shared design tokens, theme values, and typography. |

Event-ops contracts and API-client endpoints are organized into capability
modules behind the existing package-root exports. Portal consumers keep stable
imports while ownership and changes stay local to each capability.

Portal role apps import `@prism/floorplan-canvas` through their local floorplan editor wrappers. The client app chooses read-only mode for official layouts and keeps preference workflows; the event app retains PMCM official-plan authoring. Template API adapters stay in each portal. The event app opens every draft in the Pascal editor, and scene saves go through `PUT /plans/:planId` one at a time against the returned version. The client reads each official layout and review pin from the plan's scene through `@prism/floorplan-scene/plan-drawing`, and draws its preference in the Pascal editor. The Pascal editor seats the event's guest roster; the API checks a scene's seats against that roster, and its zones against the event's booked suppliers, through the `read-models/floorplan-seating` reader.

Floorplan panel context and viewport rules live with the canvas shell UI state,
so the toolbar can consume them without importing the editor composition.
Guest access and check-in share `PrismGuestSession` from `@prism/types`.

## Portal data access and PMCM dashboard reads

Portal `lib/prism-api` modules are transport setup only: they construct the
shared API client with the role's stored bearer token and may expose thin URL or
request helpers. Feature HTTP calls belong in `features/**/data`, grouped by
their owning workflow or bounded context. A screen-level dashboard adapter may
compose those feature operations, but it must not depend on `Pick<typeof
prismApi>` or recreate an app-wide API facade. Authenticated actor identity is
derived from the verified session token; callers do not supply actor names or
role query parameters as identity evidence.

The initial PMCM home reads a compact summary and the paged command inbox. The
inbox queries nine actionable source streams with stable ordering, a page size
of ten per stream, and one extra row per stream to determine `hasMore`; exact
summary counts use aggregate queries. The selected-event workspace is fetched
when an event is selected. The broad PMCM dashboard read remains available to
secondary sections and loads only after navigation away from the home and inbox
sections. These bounds constrain records queried and returned; they do not claim
a measured latency improvement.

## Backend modular monolith

The backend is one NestJS modular monolith with one Prisma client. Its source tree
is:

```text
apps/api/src/
  modules/<bounded-context>/
    api/
    application/
    contracts/
    domain/             # only where a persistence-independent invariant exists
    infrastructure/     # only where an adapter exists
    <context>.module.ts
    index.ts
  kernel/<cross-cutting-concern>/
  composition/          # root-level adapters/controllers that combine several context ports
  common/               # HTTP interceptor, Prisma exception filter, proxy setting
  fixtures/             # explicit development-only seed module and data
```

There is one API project in `apps/api/nest-cli.json`. Public context aliases
(`@prism/contexts/<context>`, `@prism/kernel/<concern>` in
`apps/api/tsconfig.json`) resolve `index.ts`; private folders are not a
supported cross-context API.

### Business contexts

| Context | Owns | Internal sub-areas |
| --- | --- | --- |
| `modules/event-lifecycle` | Inquiry/onboarding, change requests, event decisions, ocular visits, client visibility, compliance, closure, file requirements | `api/{onboarding,change,decisions,ocular-visit,client-visibility,compliance,closure,files}`, matching `application/*`, `domain` |
| `modules/commercial` | Supplier sourcing, quotes, billing | `api/{quotes,suppliers,billing}`, matching `application/*`, `domain` |
| `modules/operations` | Staffing and guest workflows | `api/{staffing,guest}`, matching `application/*` |
| `modules/live-ops` | Event-day tasks, urgent issues, escalation, attendance/replacement, live status | `api`, `application`, `contracts`, `domain` |
| `modules/floorplan` | Official live floorplans and venue-template authoring | `api/{live,authoring}`, matching `application/*` |
| `modules/event-games` | Event game catalog, sessions, PIN join, participants, submissions, scoring, awards, moderation, public lobbies | `api`, `application`, `contracts`, `domain`, `infrastructure` |
| `modules/identity-access` | Authentication, account invitations and approval, per-device sessions, optional two-step sign-in, and the account's own profile, password and email-change requests | `api/auth`, `application/{auth,participants}`, `contracts` (email-change port), `infrastructure/auth` |
| `modules/platform-ops` | Trust/audit, notifications, AI governance, stored objects, retention, privacy | `api/{trust,notifications,ai-governance,storage}`, `application/*` (adds `retention`), `contracts`, `infrastructure/*` |
| `modules/read-models` | Role-scoped cross-context read composition | `api`, `application/{mappers,queries,services}`, `contracts/ports`, focused subpath readers; no writes |

PMCM hosts event games from `apps/event`; guests join from `apps/guest`.
`event-games` checks event scope through the `read-models/event-scope` seam and
stores game media through the platform-ops storage capability.

The merge decisions are ownership-based. `live-ops` stays separate from
`operations` because merging it creates a circular dependency through read
models. `platform-ops` remains a bounded context because its policies and
persistence are product-facing; it may be split later only after an explicit
ownership/deployment decision.

`AppModule` is also the API composition root for routes that require multiple
context ports: it registers the event closure controller and the
`src/composition` event-insight controller. Event insight generation reads
coordinator facts through the operations `COORDINATOR_INSIGHT_FACTS_READER`
port and delegates persistence to the event-lifecycle `CLOSURE_COMMANDS`
port; `modules/read-models` remains read-only. `PlatformReferenceReadersModule`
in `src/composition` binds platform-ops reference reads to read-models. The email change is a composition root too: `src/composition/account-email-change` confirms the change in one transaction and moves each context's copies of the address through the shared-kernel `AccountEmailRelinker` port, which Lifecycle, Commercial, Operations and Platform-ops each implement for their own tables (identity keeps the account row; history such as signatures, audit and login records keeps the old address). `src/composition/ai-suggestions` decides P.R.I.S.M suggestions ([ADR-0014](decisions/adr-0014-agent-autonomy.md)): it checks each step's owning role, records the yes or no through the suggesting feature (PARE through `SUPPLIER_COMMANDS`), then runs each step through the owning context's command port (`COMMERCIAL_WORKFLOW_COMMANDS` for quote requests) as the person who said yes. Platform-ops keeps the step state behind `AI_ACTION_RUN_STORE`; a failed step stops the run and can be retried on its own. Its `EventDayIncidentsScheduler` runs every minute (`PRISM_DISABLE_AI_EVENT_DAY_JOB=1` turns it off): it turns each newly late supplier booking into an emergency suggestion and alerts the event's coordinators on Viber, raises an unanswered one to PMCM after 15 minutes, and 15 minutes after a yes closes or escalates the issue it logged, as the `system` actor named P.R.I.S.M through `LIVE_OPS_COMMANDS`. `SmallJobsScheduler` (every five minutes, `PRISM_DISABLE_AI_SMALL_JOBS=1` turns it off) reminds suppliers whose quote is due within a day and who haven't replied after a day, through `AI_SMALL_JOBS_READ_MODEL` and the notification outbox; `AI_AUTONOMY_SETTINGS` (platform-ops) holds the main switch, "Ask me first" per job and paused events, served by `aiAutonomyRoutes`. `ItilPracticesScheduler` (hourly, `PRISM_DISABLE_AI_PRACTICES=1` turns it off) reads `AI_PRACTICES_READ_MODEL` for suppliers with 3 or more reliability notes in 90 days since their last noted problem and asks PMCM to note them; the step writes a `supplier-problem-note:` reliability note through `SUPPLIER_COMMANDS`, which PARE's candidate read uses to rank the supplier last. The same scheduler reads each upcoming event's risk facts (unreplaced withdrawals, overdue payments, open compliance risks) and, when they call for a higher level than the recorded one, asks PMCM to raise it through event-lifecycle's `EVENT_RISK_COMMANDS.raiseLevel`, which refuses a stale revision or a lower level. It also asks PMCM whether to send a holding email for each inquiry past its 24-hour reply target (`STAGE_TARGET_HOURS` in `@prism/types`), and drafts the likely impact of each client change request that nobody has started reviewing, starting the review through event-lifecycle's `SCOPE_CHANGE_COMMANDS` after a yes. Read-models' `LessonsReadModelsService` serves `lessonsRoutes` with a Postgres full-text query over event insights and wrap-up notes; it has no index, because Prisma's schema can't declare an expression GIN index and the table holds one row per closed event.

### Kernel and local fixtures

```text
apps/api/src/kernel/
  access-control  database  event-core  event-session
  health          mail      shared    shared-kernel
```

The kernel owns technical primitives: database access, event-core invariants and
command execution, verified session/auth primitives, access policy, health,
the `MAIL_TRANSPORT` port and its transports, shared validation, and transaction
helpers. `src/fixtures` contains the full fixture
seed module and the standalone CLI account/scenario catalogs. The full seed
module composes the database and audit append path; the repeatable CLI uses pg
directly. Neither is registered as an HTTP module or application runtime path.

### Boundary rules

```text
HTTP adapter -> application -> domain/contracts -> infrastructure ports
context -> another context's public index
context -> @prism/types serializable contract
context -> focused injected port/token
context -> kernel public index
read-models -> public readers/ports, read-only
```

`scripts/check-prism-boundaries.mjs` and the backend architecture checker enforce
the important rules: no private cross-context imports, no import
from local fixture tooling into runtime contexts or kernel, no Prisma writes from read models, budgeted raw
read queries, and no tracked source under the old API library roots.

The kernel does not import a business context. Where it needs business behavior it owns a focused port that a composition root binds: the command-receipt store (`PlatformOpsCommandReceiptModule`) and the forbidden-access `AUDIT_WRITER` (`PlatformOpsAuditWriterModule`). A command opts into a durable receipt with an actor- and event-scoped idempotency key and a payload hash; the receipt is reserved and completed in the command's transaction, and a retry replays the stored result after permission checks. It is a technical record, not the owner's domain record. Contexts use the same pattern for identity audit, document storage, notifications and read-model readers; the [context contracts](context-contracts.md) list every seam. These are in-process contracts, not separate services.

### Domain depth

`live-ops/domain` contains urgent-issue status, escalation, and SLA policies;
`commercial/domain` contains quote-request, payment-terms, and proposal
client-review policies; `event-lifecycle/domain` contains inquiry-triage,
archive-search, file-requirement-matrix, and client change-request rules;
`event-games/domain` contains anonymous participant aliasing. They are pure and
unit-testable. Other contexts use progressive depth: add a domain policy only when
an invariant must hold independently of HTTP and Prisma.

## Data domains and persistence target

Prism has eight write domains. Each owns one PostgreSQL schema. The database
remains one Postgres instance, one Prisma client, and one API deployment; this
is a namespace and write-ownership rule, not a microservice or authorization
boundary.

| Write domain | Schema | Ownership |
| --- | --- | --- |
| event-lifecycle | event_lifecycle | Inquiry, event lifecycle, document metadata, briefing, compliance, decisions, freeze/addenda, closure, client floorplan grants |
| commercial | commercial | Supplier network, quotes, communications, estimates, proposals, billing, payments |
| operations | operations | Coordinator pool, assignments, acknowledgments, reliability history, guest operations |
| live-ops | live_ops | Event-day tasks, schedules, operators, handoffs, end-of-day, issues and logs |
| floorplan | floorplan | Official plans (Pascal scenes), drafts, projection clock, templates, snapshot versions, review state |
| identity-access | identity_access | Accounts, invitations, approvals, password recovery, authentication state |
| platform-ops | platform_ops | Privacy requests and legal holds, retention, security, login history, audit, notifications, AI, storage, command receipts |
| event-games | event_games | Game definitions, sessions, PINs, participant credentials, submissions, scores, awards, moderation |

The per-table assignment and column counts are in
`apps/api/prisma/domain-ownership.json`; per-domain totals and model boundary
rules are in the [persistence ownership register](persistence-ownership.md).
Migrations start from seven owner-schema baselines; `event-games` was added by
later owner migrations.

A PostgreSQL foreign key may connect records owned by the same domain.
Cross-domain references remain scalar IDs and use an owner's public capability
for writes that need current eligibility. The read-models module composes
explicitly scoped, read-only projections. Do not introduce a Prisma relation or
FK between different domains; schema names do not provide database or
authorization isolation.

Supplier withdrawal is a durable asynchronous boundary: `commercial` records the withdrawal and enqueues an `OpsPareDispatch` in the same transaction through the platform-ops dispatch-writer contract. The platform-ops worker claims rows with a lease, runs PARE outside a database transaction, and settles success, bounded retry or terminal failure; the dispatch ID on the approval record makes redelivery after a crash safe.

## Lifecycle architecture

| Lifecycle step | Primary app | API ownership | Required boundary |
| --- | --- | --- | --- |
| Public inquiry | `apps/client` | `event-lifecycle` onboarding | Public submitters cannot set PMCM-only fields. |
| Inquiry review | `apps/event` | `event-lifecycle` plus `read-models` | PMCM owns accept, pend, decline, duplicate/referral review, and log-on-behalf metadata. |
| Conforme gate | `apps/event`, `apps/client` | `event-lifecycle`, identity/access, documents | Client dashboard and event creation require accepted inquiry plus signed conforme. |
| Briefing and proposal | `apps/event`, limited `apps/client` view | `commercial` and `event-lifecycle` | PMCM prepares; client sees approved/client-safe artifacts only. |
| Planning | `apps/event`, `apps/client`, `apps/supplier` | `floorplan`, `commercial`, `event-lifecycle`, `read-models` | PMCM owns official records; portals receive scoped views. |
| Event day | `apps/event`, `apps/supplier`, `apps/guest` | `live-ops`, `operations`, `read-models` | Role-safe run data only. |
| Closure/archive | `apps/event`, limited `apps/client` view | `event-lifecycle`, `read-models` | Archive is blocked unless gates pass or PMCM records an override reason. |

## Role-boundary matrix

| Data or action | PMCM/event app | Client portal | Supplier portal | Guest portal |
| --- | --- | --- | --- | --- |
| Public inquiry submit | Review and decision | Submit only | Not applicable | Not applicable |
| Accepted inquiry/conforme status | Full operational status | Own event status only | Not applicable | Not applicable |
| Official floorplan | Create, edit, submit, approve, lock | Read-only review plus preference/comment actions | Event-day logistics if assigned | Not visible |
| Supplier quotes | Create, compare, select, close | Approved proposal output only | Own request and submission | Not visible |
| Supplier private review/reliability | Full PMCM access | Not visible | Not visible | Not visible |
| Billing records | Full PMCM billing operations | Statements, milestones, receipts, client actions only | Contract metadata only where allowed | Not visible |
| Live ops | Full PMCM/coordinator-safe views | Client-safe status if exposed | Own assignment/status | Check-in/pass only |
| Audit and privacy | PMCM-only | Own request path if exposed | Own request path if exposed | Consent and own feedback only |
| AI suggestions | PMCM approval required | No autonomous action | No autonomous action | No autonomous action |

## State and session rules

1. Browser session storage key names belong in `@prism/types`.
2. Role apps use shared helpers instead of adding literal `prism:*` keys.
3. Built-in API auth/RBAC is the current implementation; external auth remains gated.
4. External auth is gated until provider, session migration, tests, and fallback
   behavior are approved.
5. Local/UAT fixtures are inserted only by explicit seed CLI commands; the repeatable runner preserves tester edits and refuses production. Portals use scoped API-backed repositories.

## Integration and adapter boundaries

| Integration | Current status |
| --- | --- |
| Database | Prisma-backed Postgres exists; schema separation and audit scripts are maintained. Live audits require the migrated target and credentials. |
| File storage | Platform-ops verifies and stores object bytes through `STORAGE_ADAPTER` (local filesystem or Supabase Storage; unconfigured by default). Hosted provider activation is an operational step in the [portal storage runbook](../runbooks/portal-storage.md). |
| Notifications | Outbox, retry, and acknowledgement model exists. Each notice records one delivery per recipient. Email goes through the kernel `MAIL_TRANSPORT` port, selected by `PRISM_MAIL_TRANSPORT`: Resend, any SMTP server, or log/local Mailpit outside production. Viber is optional and active only with `VIBER_*` configured ([external integrations](../runbooks/external-integrations.md)); no other channel exists. |
| AI | The gateway selects Anthropic or OpenRouter, applies data-policy and budget checks, and records audit evidence. Without a configured provider it blocks calls. Eligible routes can process minimized data under the [AI data policy](../product/ai-data-policy.md); provider qualification and deployment evidence remain separate. Outputs stay advisory and PMCM controls approval ([routing runbook](../runbooks/ai-provider-routing.md)). |
| QR/camera | Guest access codes and QR passes exist; registration staff scan passes with the browser's QR reader over HTTPS, and typed codes are the fallback where a browser has no reader. |

## Architecture verification

| Check | Command/evidence |
| --- | --- |
| App/package boundaries | `npm run check:boundaries` |
| Root type safety | `npm run typecheck` |
| Root build | `npm run build` |
| API typecheck/build | `npm --workspace prism-api run typecheck` / `npm --workspace prism-api run build` |
| API tests | `npm --workspace prism-api run test` |
| Fixture command safety | `npm --workspace prism-api run test:fixtures:seed` plus the fixture seeder behavior test |
| Prisma schema | `npm --workspace prism-api run prisma:validate` |
| Backend architecture boundaries | `npm run check:boundaries` plus the backend architecture boundary audit |
| UI smoke | `npm run smoke:ui` when the stack is available |
| Documentation consistency | `git diff --check` plus architecture/index updates |

## Architecture stop rules

Stop and update the plan if a change would:

1. Move PMCM command ownership into `apps/client`.
2. Let client, supplier, guest, or coordinator actors read PMCM-only records.
3. Reintroduce a whole-system demo aggregate instead of a scoped read model.
4. Add an app-local literal `prism:*` session key.
5. Ship real storage, production notifications, external auth, QR/camera, or
   live AI without required gate evidence.
6. Put workflow ownership inside `packages/ui`.
7. Claim completion without route, actor, contract, failure-state, and
   permission-boundary evidence.
