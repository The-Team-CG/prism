---
type: "Persistence Ownership Register"
title: "P.R.I.S.M persistence ownership and intentional joins"
description: "At-a-glance ownership of Prisma models, physical database schemas, allowed cross-context reads, and documented transitional writes."
tags: [architecture, persistence, prisma, ddd, modular-monolith, data-ownership]
status: canonical
updated: "2026-11-18"
authority: normative
audience: [agents, engineers, reviewers]
scope: "apps/api/prisma/schema.prisma and apps/api/src/modules"
last_verified: "2026-11-18; offline domain-persistence guard passed for 162 models and 136 relations with no cross-domain relations or private writes; ownership map checked against domain-ownership.json; no live database inspected"
sources:
  - id: prisma-schema
    resource: "apps/api/prisma/schema.prisma"
    title: "Prism Prisma schema"
  - id: context-modules
    resource: "apps/api/src/modules"
    title: "Bounded-context modules and services"
  - id: read-models
    resource: "apps/api/src/modules/read-models/application/queries"
    title: "Role-scoped read-model queries"
  - id: approved-domain-ownership
    resource: "apps/api/prisma/domain-ownership.json"
    title: "Approved table owners and target schema map"
  - id: migration-policy
    resource: "apps/api/prisma/migration-policy.json"
    title: "Prisma migration ownership policy"
  - id: migration-guard
    resource: "apps/api/scripts/check-prisma-migrations.mjs"
    title: "Prisma migration guard"
  - id: persistence-guard
    resource: "apps/api/scripts/check-domain-persistence.mjs"
    title: "Domain persistence guard"
---
# P.R.I.S.M persistence ownership and intentional joins

## At a glance

- **Purpose:** Make database ownership and cross-context joins visible without
  pretending that one Prisma client is already several services.
- **Authority:** Normative for new writes and new cross-context queries.
- **Use when:** Adding a Prisma read/write, changing a model, or designing a
  context extraction seam.
- **Rule:** The owning context controls invariants and writes. Other contexts
  use an owning public capability, focused port, or the read-model composition
  boundary. A physical PostgreSQL schema is useful evidence, not permission to
  write.
- **Verify with:** Context tests, query audit, Prisma validation, the
  domain-persistence guard, and the repository/backend boundary checks.

## Ownership vocabulary

| Term | Meaning |
| --- | --- |
| **Owner** | Context responsible for the model's invariants, write policy, and public mapping. |
| **Owner schema** | The single PostgreSQL schema assigned to a write domain in ADR-0008 and the ownership manifest; Prisma `@@schema` declares it. |
| **Read** | A scoped projection or lookup explicitly allowed by the join register. |
| **Transitional write** | A known cross-context update retained for a workflow; it must be named, tested, and replaced by a command/event seam before service extraction. |
| **Read-model join** | Composition of owner-provided records for a role-safe response; it is never a business write authority. |

## Owner schema map

ADR-0008 establishes one PostgreSQL schema per owning write domain. The
database stays one PostgreSQL database with one Prisma client; this policy does
not create microservices or a database authorization boundary.

| Write domain | Schema | Owns |
| --- | --- | --- |
| event-lifecycle | event_lifecycle | Inquiry, events, documents, briefing, planning templates and task plans, compliance, risk, ocular visits, decisions, change requests, freeze/addenda, closure, client floorplan grants, conforme signing, client closeout |
| commercial | commercial | Suppliers, quotes, communications and their attachments, estimates, proposals, billing, receipts, PMCM payment details, supplier evidence, payables and payout confirmations, client option reviews, post-event charges and post-event addenda |
| operations | operations | Coordinator pool, availability, coverage, assignments, acknowledgment/reliability, guest operations, registration platforms |
| live-ops | live_ops | Event-day tasks, schedule, operators, handoffs, end-of-day, urgent issues/logs |
| floorplan | floorplan | Plans (Pascal scenes), templates, official drafts, projection clock, snapshot versions, versioned client reviews |
| identity-access | identity_access | Accounts, invitations, approvals, password reset, per-device sessions, email-change requests and authentication state |
| platform-ops | platform_ops | Privacy requests and legal holds, retention, security, login history, audit, notifications, PARE dispatch, AI, storage, command receipts and integration settings |
| event-games | event_games | Game catalog, lobbies, config versions, sessions, PINs, participant credentials and grants, submissions, scores, awards, moderation, rate limits |

The machine-readable domain ownership manifest linked above is the complete
per-model inventory and current counts: model, owner, owner schema, legacy
physical schema, scalar column count, and foreign-key definitions. Run
`npm --workspace prism-api run db:check:domain-persistence` for the current
guard result. Counts are not copied into this ownership policy.
The model tables below name
only models with notable boundary rules; do not treat them as a second
inventory. The migration history starts with seven owner-schema baselines;
later owner migrations add event games and portal workflow records. The schema
allows same-domain foreign keys and no cross-domain relation.

Before the baselines, the pre-production database used ten physical schemas,
some mixing owners, with 45 cross-domain foreign keys. The manifest and the
[external-reference lifecycle register](external-reference-lifecycle.md) retain
that history; a database still on the retired ledger is adopted only through
the [cutover runbook](../runbooks/database-migrations.md#databases-with-the-retired-ledger).

The rule is based on owning domain: a key between two Commercial tables is
permitted; a key from Commercial to Lifecycle is prohibited. Cross-domain IDs
remain scalar values, with writes validated through the referenced owner's
public capability. Read-only composition remains scoped in read-models.

Approved domain ownership decisions:

- Lifecycle owns document metadata for every document kind; Commercial owns
  contract and billing decisions and references document IDs through the
  lifecycle capability.
- Commercial owns billing rows. Current Lifecycle briefing/conforme workflows
  do not initialize billing because they provide no priced-source input; a
  future initializer requires an approved product contract, owner-validated
  eligibility, and replay safety. Lifecycle-issued addenda request
  transaction-aware Commercial billing-source and selected-quote changes,
  while Lifecycle owns addendum impact history.
- Operations owns coordinator reliability notes and every assignment,
  attendance, replacement, cancellation, and acknowledgment mutation.
- Floorplan owns official plan and review state; lifecycle-facing status fields
  are temporary versioned projections during migration.
- Platform-ops owns command-receipt persistence behind the kernel technical
  port, and coordinates privacy work through domain-owned retention/redaction
  capabilities.
- Event-games owns all game records; event scope comes from read-models and
  game media bytes are platform-ops stored objects.
- The read-models context composes authorized reads and never becomes a write
  owner.

## Column change rules

Before changing a column's type, default, nullability, JSON payload, time or
money representation, or retiring it:

- Keep DATE values as calendar-day values. Classify true instants separately
  from venue-local schedules; do not use implicit session-timezone casts on
  `timestamp without time zone` columns.
- Keep numeric and integer money representations until services, forms, and
  issued evidence establish units, currency, rounding, and bounds. Do not treat
  integers as minor units without evidence or use floating point for money.
- Keep issued, sanitized, versioned, and review JSON snapshots historically
  readable; add validation and versions at new boundaries.
- Keep cached payment totals until query and concurrency evidence justifies a
  replacement; preserve transactional overpayment behavior.
- `OpsEventDecision.storageIntent` (`storage_intent`) is the one reviewed trim
  candidate. The decision list returns full rows, so establish response
  compatibility and historical-value handling before a retirement migration.
- A lexical search with no hits does not prove a column is unused (relations
  and nested creates are invisible to it). Retirement needs owner approval,
  populated-data review, compatibility evidence, and a recovery path.

Owners still need to confirm currency/unit/rounding, instant versus venue-time
meaning, JSON writer authority and payload versions, blank versus unknown versus
NULL, and sensitivity/retention duration before any conversion.

## Migration placement

Prism keeps one Prisma migration history under
`apps/api/prisma/migrations`. It remains a flat, append-only runtime tree because
Prisma's migration engine owns discovery, checksums, and the `_prisma_migrations`
ledger. Migration directory names carry the owning context:
`YYYYMMDDHHmmss_<owner>_<change_slug>`. Applied directories are immutable; the
baselines are checksum-pinned in the policy.

The migration policy maps each owner to exactly one physical schema, matching ADR-0008:

| Migration owner | Physical schema | Boundary note |
| --- | --- | --- |
| `event-lifecycle` | `event_lifecycle` | Inquiry, event, briefing, compliance, closure, and lifecycle records. |
| `commercial` | `commercial` | Supplier network, communications, estimates, proposals, and billing. |
| `operations` | `operations` | Coordinator pool, assignments, reliability, and guest operations. |
| `live-ops` | `live_ops` | Event-day tasks, schedule, handoffs, issues, and logs. |
| `floorplan` | `floorplan` | Official plans, drafts, templates, and snapshots. |
| `identity-access` | `identity_access` | Authentication, invitation, approval, password-recovery, device-session and email-change records. |
| `platform-ops` | `platform_ops` | Privacy, audit, notification, security, storage, receipts, and AI governance. |
| `event-games` | `event_games` | Game definitions, sessions, participation, scoring, and moderation. |

A migration that touches another owner's schema fails the guard, so a physical
schema is never permission to write another context's records. `read-models`,
the kernel, and local fixture seed tooling do not own business migrations.

`apps/api/scripts/check-prisma-migrations.mjs` enforces the policy for future
migrations: direct Prisma directory structure, immutable baseline names and
checksums, unique future versions and calendar timestamps, owner-aware names
and headers, schema-qualified SQL and relation references, allowed physical
schemas, documented table-owner exceptions, inferred change kind, and a risk
declaration that cannot understate static risk. Unsupported procedural/dynamic
migration SQL fails closed. It is a static guard and does not authorize
database repair or deployment.

## Model ownership

### Floorplan

| Models | Physical schema | Write owner and boundary |
| --- | --- | --- |
| `FloorPlan`, `VenueTemplate`, `OpsFloorPlanDraft` | `floorplan` | `floorplan`; official layout authoring, draft, and snapshot workflows. |
| `OpsFloorPlanClientDecision`, `OpsFloorPlanClientAnnotation` | `floorplan` | `floorplan`; primary-client decisions and annotations bound to an official snapshot hash, separate from PMCM authoring/approval. |

Floorplan owns authoritative official-plan and review state. Event-scoped
mutations ask Lifecycle's `FLOORPLAN_EVENT_REFERENCE_READER` to lock and return
current conforme, ocular, archive, freeze, portal, and projection facts in the
same transaction. Official-draft eligibility is checked from those owner
facts; archived or frozen events reject writes, while authorized historical
reads remain available. Floorplan sends lifecycle-facing status through the
versioned projection writer; direct writes do not transfer event ownership.
Drafts reference the event by scalar ID only. Other contexts read drafts for a
set of events through the `floorplan/event-drafts` subpath.

`floor_plans.scene` (JSONB) and `scene_format` hold the Pascal editor's scene
graph, written only by the Pascal engine and validated by
`@prism/floorplan-scene` on every save. Every plan has a scene (the legacy
canvas columns and `floor_plan_objects` were converted and dropped by migration
`20261127090000`). Submitted and approved snapshots carry the scene.

An event has at most one active draft. Approval deactivates the previous active
draft inside the event-locked transaction, and a partial unique index on
`floorplan.floor_plan_drafts(event_id) WHERE is_active` enforces it for every
writer. Inactive drafts stay as history.

### Identity and access

| Models | Physical schema | Write owner and boundary |
| --- | --- | --- |
| OpsUser, OpsAccountInvitation, OpsApprovalRequest, OpsPasswordResetToken, OpsPasswordResetRateLimit, OpsUserSession, OpsEmailChangeRequest | identity_access | identity-access; authentication, invitation, approval, lockout, password recovery, signed-in browser sessions, sign-in email changes and account-authentication state. |

OpsLoginHistory and OpsSecurityAlert are platform-ops-owned and live in
platform_ops. Identity reaches platform audit behavior through AUTH_AUDIT.

Account emails are canonical: trimmed and lower-cased on every write and
lookup through `canonicalAccountEmail`, and enforced by CHECK constraints on
`identity_access.users.email` and `identity_access.approval_requests.email`
beside the existing unique key. Accounts are never merged automatically.

An approval request belongs to its account through a same-schema foreign key
(`approval_requests.user_id`, `RESTRICT`). The request is the retained history of
the account's approval decisions and keeps its own snapshot of name, email, role
and organization, so an account is retired by disabling it (approval status or
lockout), not by deleting it.

### Event lifecycle and compliance

| Models | Physical schema | Write owner and boundary |
| --- | --- | --- |
| `OpsInquiry`, `OpsEvent`, `OpsBriefing` | `event_lifecycle` | `event-lifecycle`; inquiry intake, event creation, onboarding, and briefing state. |
| `OpsEventClientFloorplanAccessGrant` | `event_lifecycle` | `event-lifecycle`; audited event-scoped grants for approved secondary Client floorplan access. |
| OpsDocument (all kinds) | event_lifecycle | event-lifecycle; document metadata, registration, eligibility and retention. |
| `OpsComplianceRule`, `OpsComplianceCheck`, `OpsPostEventDocument`, `OpsEventInsight` | `event_lifecycle` | `event-lifecycle`; compliance, closure gates, post-event records, and lifecycle insights. |
| `OpsConformeExecution`, `OpsConformeSignature`, `OpsClientCloseoutResponse` | `event_lifecycle` | `event-lifecycle`; immutable signing evidence, activation, client feedback and testimonial consent. |

Lifecycle CHECK constraints in the current history cover the event guest-privacy
classification, conforme and addendum version numbers, addendum status, SHA-256
format and signer role, client closeout rating and consent, planning template
versions, and plan item status with its completion time. Counters, guest counts,
budgets and deadlines are validated by the shared contracts and services, not by
database checks; the broader row-level checks of the retired pre-baseline history
were not carried into the owner baselines.

OpsDocument metadata has one owner: event-lifecycle. Commercial retains
business decisions and statuses, but validates and registers document IDs
through the document-vault capability. New kinds require an explicit
business owner and lifecycle metadata contract.

### Commercial

| Models | Physical schema | Write owner and boundary |
| --- | --- | --- |
| `OpsSupplier`, `OpsSupplierApplication`, `OpsSupplierCertification`, `OpsSupplierReview`, `OpsSupplierReliabilityNote` | `commercial` | `commercial`; supplier directory, onboarding, certification, review, and reliability policy. |
| `OpsSupplierCategory`, `OpsSupplierReviewDimension`, `OpsSupplierReviewDimensionRating` | `commercial` | `commercial`; reference and review-dimension configuration. Some rows are currently fixture-seeded and have no separate administration workflow. |
| `OpsSupplierQuoteRequest`, `OpsSupplierQuote` | `commercial` | `commercial`; request, submission, revision, selection, and withdrawal lifecycle. Deleting a request referenced by submitted quote evidence is restricted; requestId remains nullable for manually entered quotes. |
| `OpsBillingSource`, `OpsBillingStatement`, `OpsPaymentMilestone`, `OpsPaymentRecord` | `commercial` | `commercial`; proposal-to-billing conversion, statements, milestones, and payment history. Scalar document IDs are validated through Lifecycle's public capability. |
| `OpsPaymentReceipt`, `OpsPmcmPaymentDetails`, `OpsPmcmPaymentQrImage` | `commercial` | `commercial`; receipts with client-reported or PMCM-recorded payments, and PMCM's single payment-details row (ordered methods in JSON validated by `paymentMethodSchema`, a revision for optimistic saves, and the last 50 changes without account numbers). QR images are stored once per SHA-256 as bytes in this schema, not as platform stored objects. A statement keeps the methods it was issued with (`billing_statements.payment_methods`) and that details revision (`payment_details_revision`); clients are shown the live details. |
| `OpsCommunicationThread`, `OpsCommunicationParticipant`, `OpsCommunicationMessage`, `OpsCommunicationMessageAttachment` | `commercial` | `commercial`; conversations, membership and messages. An attachment row points at a platform stored object (scalar, unique) that is a copy owned by the conversation, never a link to another owner's file; Platform authorizes its download through Commercial's attachment gate. |
| `OpsSupplierContractVersion`, `OpsSupplierCreativeTask`, `OpsSupplierCreativeSubmission`, `OpsSupplierPayableMilestone`, `OpsSupplierPayoutRecord`, `OpsClientReviewItem`, `OpsClientReviewDecision` | `commercial` | `commercial`; versioned supplier handoff, payable releases/reversals and client venue/styling decisions. |

Commercial child rows agree with their parent's event through composite
same-schema foreign keys on `(parent id, event_id)`: payment records to payment
milestones, proposal versions to cost estimates, supplier schedules to quote
requests, and billing corrections and disputes to statements (disputes also to
milestones). Payment history, proposal versions, corrections and disputes use
`RESTRICT`, so deleting a parent cannot remove evidence; a supplier schedule is
derived data and still goes with its request.

Commercial CHECK constraints in the current history cover supplier contract and
creative submission versions, positive supplier payable and payout amounts with a
known payout kind, client review item kinds and decision actions, positive payment
receipt and refund amounts with a known receipt status and a live reference key,
and the sign of payment records. Ratings, milestone percentages, quote, estimate and
billing amounts, schedules and capacity are validated by the shared contracts and
services; milestone balances and adjustments stay signed so refunds remain legal.

Suppliers answer quote requests only in the supplier portal, signed in: each
request route checks the request belongs to the caller's supplier record.
Quote requests carry no link token; `20261203095500_commercial_drop_quote_request_links`
dropped `access_token` and its expiry and revocation columns. A supplier PMCM
adds without an account is invited along with its first quote request.

### Operations and live operations

| Models | Physical schema | Write owner and boundary |
| --- | --- | --- |
| `OpsCoordinatorAssignment` | `operations` | `operations`; owns assignment, attendance, replacement, cancellation, acknowledgment, and reliability mutations. LiveOps and Lifecycle callers use the Operations capability; event decisions pass the initiating transaction context. |
| `OpsCoordinatorReliabilityNote` | `operations` | `operations`; coordinator reliability history, matching its focused writer. |
| `OpsGuestCheckIn`, `OpsGuestRosterEntry`, `OpsGuestRosterImport`, `OpsGuestFeedback`, `OpsGuestFeedbackMedia`, `OpsRegistrationPlatform` | `operations` | `operations`; guest roster identity/contact data, check-in, consent, feedback, moderation, feedback filename metadata, and registration workflows. Event command checks use Lifecycle's scoped reference capability; Commercial owns supplier/category/selection checks for registration links. Stored media bytes remain in the storage provider and are outside database redaction. |
| `OpsCoordinator` | `operations` | Reference data is currently fixture-seeded and read through operations; add a real directory owner before introducing administration writes. |
| `OpsEventDayTask`, `OpsUrgentIssue`, `OpsEventDayLog` | `live_ops` | `live-ops`; event-day task, issue, log, and escalation workflows. |

Guest provenance stays inside Operations and agrees on the event: a roster entry
references its import batch, and a check-in references its roster entry, through
composite same-schema foreign keys on `(id, event_id)` with `RESTRICT`.
Roster entries and imports are only withdrawn or retained, never deleted, so the
links protect check-in evidence. Walk-in check-ins keep a null roster link. The
import batch row is written before the entries that reference it.

The unauthenticated guest endpoints (access-code lookup, check-in, feedback and
consent withdrawal) are bounded by an in-process fixed-window limiter in the
Operations API layer: lookups per client address and writes per client address and
access code, refused with 429 and a Retry-After header, with denials logged using
a hashed address. The limits are deliberately generous so a venue entrance sharing
one address can still check guests in. The counters are per API instance, so a
multi-instance deployment multiplies the effective ceiling; a shared store is the
next step if abuse is observed.

Operations tables have no CHECK constraints in the current history; availability
windows, coverage, feedback ratings, media sizes and registration headcounts are
validated by the shared contracts and Operations services.

LiveOps event-day records agree with their parent on the event through
composite same-schema foreign keys on `(id, event_id)`: a task reassignment
request to its task, and a handoff or end-of-day report to its schedule day. They
use `RESTRICT` because they are event-day evidence and nothing in the application
deletes them. Assignment IDs on handoffs stay external references with no foreign
key; Operations validates them through its capability.

LiveOps tables have no CHECK constraints in the current history; schedule segment
order, operator designation and reassignment timing are enforced by LiveOps services.

### Platform trust, notifications, and AI governance

| Models | Physical schema | Write owner and boundary |
| --- | --- | --- |
| OpsAuditLog, OpsAuditChainLock, OpsNotificationLog, OpsSecurityAlert, OpsPrivacyRequest, OpsLoginHistory | platform_ops | platform-ops; audit, outbox, security, privacy governance, and login history. Each data owner executes redaction through a focused capability. |
| OpsCommandReceipt | platform_ops | platform-ops owns technical receipt persistence behind the kernel `CommandReceiptStore` port. Business authorization and replay remain in the caller transaction; reservation, command writes, and completion are atomic. |
| `OpsPrivacyLegalHold` | `platform_ops` | `platform-ops`; PMCM-admin placement/release, subject and optional event scope, with release provenance. `event_id` is a scalar reference and has no cross-domain FK. |
| `OpsRetentionPolicy`, `OpsRetentionReviewItem` | `platform_ops` | `platform-ops`; retention policy and review queue. |
| `OpsAiAuditLog`, `OpsAiApprovalRecord`, `OpsAiDailyTokenUsage`, `OpsPareDispatch`, `OpsConformeCommsDraft` | `platform_ops` | `platform-ops`; AI sanitisation, usage budgets, human approval, PARE dispatch outbox, and drafted conforme communications. |
| `OpsNotificationDelivery`, `OpsNotificationProviderOutcome`, `OpsNotificationChannelPreference` | `platform_ops` | `platform-ops`; one delivery per recipient per notice (read and acknowledgment times, escalation marks), provider outcomes (pruned after 30 days) and per-account email/Viber preferences. Deliveries and preferences key the person by account email, so the email-change composition root relinks them. |
| `OpsCanvaConnection`, `OpsCanvaOauthState` | `platform_ops` | `platform-ops`; the organization's sealed Canva tokens and single-use PKCE states. |
| `OpsStoredObject` | `platform_ops` | `platform-ops`; verified object bytes, provider identity and lifecycle. Domain owners bind authorized object references. |

AI governance records keep their provenance through same-schema foreign keys
with `RESTRICT`: an approval record names its AI audit log, and a PARE dispatch
may name the approval record it produced. Event IDs on these tables remain
nullable external references, so the governance service, not a composite key,
checks that linked records belong to the same event.

### Event games

All `EventGame*` models live in `event_games` and are written only by
`event-games`. Event IDs are scalar references; host/admin access and public
lobby scope come from the `read-models/event-scope` seam, and game media are
`event_game_definition`/`event_game_lobby` stored objects owned by platform-ops.

## Structured JSON columns

JSON columns that default to an empty array or object have no database shape
check in the current migration history; the `NOT VALID` top-level shape checks of
the retired pre-baseline history were not carried into the owner baselines. The
one exception is `event_games` `wheel_result`, which must be null or an object.
Payload versions and shapes are enforced by the shared Zod contracts at write time,
so a writer outside those contracts can store any JSON. Issued, sanitized and
review snapshots are stored as written and read with explicit compatibility handling. For floorplans, the Pascal scene is the only layout
authority; the snapshot versions are the revision history.

## Intentional cross-context joins and writes

Read-model collection queries use named per-collection `take` limits and a
deterministic timestamp or business-key order with an ID tie-breaker. Nested
history (floorplan drafts, supplier history, acknowledgements, and event-day
logs) is bounded independently. Where a response derives readiness or
attendance counts from a collection, the query runs an exact count alongside
the bounded rows so a high-volume result cannot silently change the aggregate.
Consumers should treat these arrays as bounded windows until an explicit paged
contract is introduced.

| Caller | Owner/resource | Allowed operation | Reason and guardrail |
| --- | --- | --- | --- |
| `read-models` | `event-lifecycle`, `commercial`, `operations`, `live-ops`, `floorplan`, `platform-ops`, `event-games` | Read scoped rows and map to role contracts | Build PMCM/client/supplier/coordinator projections. Queries stay bounded and read-only; authorization remains in the owning context/controller. |
| `identity-access` | event, inquiry, supplier, and coordinator participant facts | `@prism/contexts/read-models/participant-facts`; caller transaction is forwarded when supplied | Identity keeps approved-account and role policy, email matching, verified actor stamping, and EventAccessPolicy checks. The read module returns only scoped event identity, supplier assignment/contact, and coordinator assignment/user-link facts; no cross-domain FK or write is introduced. |
| `event-lifecycle` | Commercial addendum-impact and confirmed-cancellation-fee capabilities | Request owner-applied billing-source/selected-quote changes and fee sources | Implemented through `COMMERCIAL_ADDENDUM_IMPACT_WRITER` and `CONFIRMED_CANCELLATION_FEE_WRITER` in the caller transaction. Signing the conforme records the contract amounts on the event and requests billing; Commercial's billing sweep issues the statement. |
| `event-lifecycle` | Commercial conforme source | Read the approved proposal package (the client's chosen option) and PMCM's live payment details | Implemented through `CONFORME_COMMERCIAL_SOURCE` (`ConformeCommercialSourceModule`), read-only and in the caller transaction. Lifecycle builds and signs the conforme; it never reads proposals or payment details itself. |
| `commercial` | event-lifecycle document-vault capability | Register and validate contract/billing document references | Commercial retains business state; lifecycle owns metadata and validates event, kind, and eligibility. |
| `floorplan` | event-lifecycle reference and projection capabilities | Validate event/conforme/ocular/freeze/archive state and publish a versioned floorplan-state projection | Implemented through `FLOORPLAN_EVENT_REFERENCE_READER` and Lifecycle's compare-and-set `FLOORPLAN_PROJECTION_WRITER`. Floorplan locks Lifecycle state before local draft changes and projection-clock reservation; Lifecycle rejects stale versions. |
| `live-ops` | Operations staffing and LiveOps-reference capabilities; Lifecycle event-reference capability | Request owner-validated assignment transitions; validate current operator and handoff references and event state | Operations locks and rechecks coordinator profile and event-assignment eligibility in the caller transaction. Lifecycle supplies event state. LiveOps owns designation/handoff history and action authorization. |
| `event-lifecycle` | Operations staffing capability | Request owner-validated cancellation and postponement transitions | Implemented: Lifecycle passes its transaction to Operations, which validates and applies assignment transitions atomically. |
| `platform-ops` privacy workflow | identity, event, commercial, guest records | Invoke focused owner redactors (`LIFECYCLE_`, `COMMERCIAL_`, `OPERATIONS_`, `IDENTITY_PRIVACY_REDACTOR`) for an approved request | Legal holds are checked first (ADR-0009); per-owner receipts and the audit summary commit in one transaction. No generic cascade orchestrator exists; physical event deletion is unsupported. |
| `commercial` | `OpsEvent`, `OpsInquiry` | Read event scope/client source; invoke lifecycle/public capabilities where needed | Additional billing uses Lifecycle's locked post-event reader and supplier/proposal review uses `read-models/commercial-facts-reader`; other direct event and inquiry reads in billing and quote services remain transitional. Commercial does not mutate Lifecycle status. |
| `operations` | `OpsEvent` | Validate event state in guest and staffing commands; use narrowly scoped client-access facts | The Lifecycle reference capability locks event rows in command transactions. Guest access-code and coordinator workspace projections use the public read-model capability; its Prisma composition selects only required fields and bounds related floorplan drafts. |
| `operations` | `OpsSupplier`, `OpsSupplierCategory`, selected quote requests | Validate registration supplier eligibility through Commercial | Commercial owns supplier/category/selection reads and row locks. Existing links remain editable when a category becomes inactive; active category is required for a new or changed supplier link. |
| `identity-access` | platform trust records | Login-history and lockout telemetry via `AUTH_AUDIT` | Keeps the platform implementation out of identity application code; platform-ops owns the login-history and security-alert tables. |
| `kernel/access-control` | platform audit | Emit forbidden-access evidence via kernel `AUDIT_WRITER` | Kernel stays business-context-free; the composition root binds the platform adapter. |
| `composition/account-email-change` | every owner's rows keyed by account email | Each owner's `*_ACCOUNT_EMAIL_RELINKER` moves its own rows inside the one confirmation transaction | Identity switches the account address and ends its sessions; Lifecycle, Commercial, Operations and Platform relink their own rows. History (signatures, audit, login history, notification log) keeps the old address. |
| Local fixture seed tooling | selected development-reference models | Inserts only through the explicit seed CLIs (`db:seed`, `db:seed:fixtures`); the API has no fixture routes or reset workflow. | Fixture setup is not a product write path and does not own ongoing business writes. |

## Join rules for new work

Before adding a cross-context query or write, record:

1. the owner and physical model/schema;
2. the exact fields and row scope needed;
3. whether the operation is a read, owner command, focused port, or named
   transitional write;
4. the actor/authorization boundary and audit requirement;
5. the replacement contract and data-isolation implication if extraction is a
   real future goal.

Do not add a general-purpose Prisma repository, context-wide workflow facade,
or read-model write. A model move without a change to the ownership manifest
and this register is incomplete.

## Verification

```powershell
npm run check:boundaries
npm run test:boundaries
npm --workspace prism-api run db:check:domain-persistence
npm --workspace prism-api run db:check:references
npm --workspace prism-api run db:audit:queries
npm --workspace prism-api run prisma:validate
npm --workspace prism-api run typecheck
```

Live schema/index audits require database credentials; offline query and Prisma
checks remain required for a source-only change.
