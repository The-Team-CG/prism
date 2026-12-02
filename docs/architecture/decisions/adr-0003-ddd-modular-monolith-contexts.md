---
type: "Decision"
title: "Modular monolith backend"
status: canonical
decision_date: "2026-10-29"
---
# ADR-0003: Modular monolith backend

**Status:** Accepted.

## Context

Prism needs clear business boundaries with the operational simplicity of one API, one database and one Prisma client.
Many small top-level modules would hide ownership without creating independent deployables, and a whole-system demo
state would duplicate the role-scoped workflows and widen what a shared non-production host exposes.

## Decision

### Contexts and kernel

One NestJS deployable organizes business code by bounded context under `apps/api/src/modules/<context>/` and technical
infrastructure under `apps/api/src/kernel/`. `AGENTS.md` and `current-architecture.md` list the contexts. Each context
has one composition-root module and a public `index.ts`; internal folders (`api/`, `application/`, `contracts/`,
`domain/`, `infrastructure/`) appear only when the capability needs them. The kernel never imports a business context.

### Seams between contexts

Cross-context production code uses exactly one of:

1. the owner's public `index.ts`;
2. a serialisable contract (a context `contracts/` folder or `@prism/types`);
3. a focused port owned by the consumer, bound to the owner's adapter at a composition root.

```text
consumer application -> consumer-owned port/token
composition root     -> concrete adapter -> owning context implementation
```

A port describes one consumer need with serialisable inputs and has a test fake. Module imports between contexts are
composition wiring only. Private services, repositories, DTOs and deep paths are never interfaces.
`context-contracts.md` holds the seam inventory.

`modules/read-models` is the only cross-context read composition. It maps owner data to role-scoped read contracts and
never writes, owns commands or moves authorization out of the owner.

### Persistence

- Every table has one owning write domain and lives in that domain's PostgreSQL schema, declared with `@@schema`.
  `apps/api/prisma/domain-ownership.json` assigns every model exactly once.
- Foreign keys stay within one domain. Cross-domain identifiers are scalars; the writing owner validates them through a
  focused capability when liveness matters.
- Schemas organize ownership; they are not a security boundary. Authorization stays in the API session policy.
- Migration history starts from owner-scoped baselines for clean databases; `database-migrations.md` covers adoption.

### Fixtures

- There is no whole-system state route or browser-local demo mode. Portals use the role-scoped APIs.
- Development data lives in `apps/api/src/fixtures/`, loaded only by the guarded seed CLI and never by `AppModule`.
  API startup never seeds.
- Scheduled payment-risk evaluation runs in the commercial scheduler; each milestone transition and its audit share a
  transaction, so duplicate runs write no duplicate audit. `PRISM_DISABLE_PAYMENT_RISK_JOB=1` turns it off.

## Rejected alternatives

- A top-level Nest library per capability, provider or deployment mode: many artificial roots, hidden ownership.
- A shared `event-ops`, `WorkflowService` or `PlatformService` hub: a god dependency under any name.
- Ports for every class: ceremony without a seam.
- A writing `read-models`: blurs command ownership and accountability.
- Microservices now: data, session, audit and operations boundaries are not independently proven.
- A whole-system state route (even behind authentication), a browser-local fallback, or seeding at startup: a second
  wide API contract, hidden API failures, and startup that mutates data.

## Consequences

- Ownership and composition are visible and statically checked. A context could later be extracted from its index,
  contracts and ports, but that needs its own transport, data and operations decision.
- An in-process port does not stop shared-table writes; the domain-persistence guard does.
- Fresh databases cascade no deletes across domains. Owner retention, redaction and missing-owner behavior is explicit.
- Local walkthroughs need an explicitly seeded database and the same APIs as production.

## Verification

`npm run check:boundaries`, `npm run check:domain-persistence`, `npm --workspace prism-api run db:check:references`,
the query audit and the fixture-seed guard tests enforce this record.
