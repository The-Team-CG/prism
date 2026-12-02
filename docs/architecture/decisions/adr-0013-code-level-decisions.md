---
type: "Decision"
title: "Code-level decisions"
status: canonical
decision_date: "2026-12-02"
---
# ADR-0013: Code-level decisions

**Status:** Accepted. A register of small decisions the code cannot state for itself. Each entry is a rule with its
reason; the code it governs is named so a change to that code updates the entry. `/delete-comment` adds to it.

## API transport and logging

- **JSON bodies up to 4 MB** (`common/http-transport.ts`). Express's 100 kB default refuses a floor plan save long before
  the scene validator's 2 MB cap; 4 MB covers that scene, its envelope and multi-byte names. The parser is installed
  before Nest initialises so Nest keeps it, with `rawBody`.
- **CORS preflight answers are cached** (`Access-Control-Max-Age`). Every authenticated JSON request from a portal on
  another origin is preflighted, and without a max age Chromium asks again after 5 s.
- **Logs name the route pattern, never the raw URL or body** (`prisma-exception.filter.ts`), so tokens and access codes
  in paths or query strings stay out of logs. Database errors are logged by Prisma code and meta; unserialisable meta
  is dropped rather than losing the line (`prisma-error.ts`).
- **The trust-proxy setting is required** (`trust-proxy-setting.ts`). Guessing wrong either puts every client in one
  rate-limit bucket or trusts spoofed client IPs.
- **Public rate limits are per route, not global** (`public-rate-limit.ts`). Signed-in portal reads reach the API from
  the portals' shared server egress, so a global per-address default would throttle every user together.
- **Runtime configuration fails at bootstrap** (`runtime-env.ts`, `session-config.ts`) with the full list of problems.
  Only `NODE_ENV=test` may start without a database URL, session secret or TTL. There is no built-in secret and no
  alternate variable name, and values are never echoed.

## Sessions

- **Each portal has its own HttpOnly session cookie** (`session-cookie.ts`), so page scripts never hold the token and
  different people can be signed in to different portals in one browser. A state-changing request must carry the Origin
  its cookie was matched by. A bearer token also works; `Bearer null` counts as no token.
- **Every token names a device session row** that can be signed out on its own.
- **A temporary lockout only blocks new sign-ins** (`event-session.guard.ts`). Anyone who knows an email can trigger one,
  so it must not end the person's sessions. A permanent lock needs PMCM and ends them.
- **Refreshing "last active" is best effort:** a failed refresh only makes the time older and never fails the request.
- **Sign-in and password endpoints answer 401 without ending the portal session** (`api-client/event-ops-client/auth.ts`);
  only a 401 on a request that carried a bearer token means the session expired.

## Data and transactions

- **Serializable conflicts are retried whole** (`serialization-retry.ts`). Every audited write updates the audit-chain
  head row, so overlapping writes anywhere in the API collide there. Postgres aborts one transaction (SQLSTATE 40001,
  Prisma P2034, or P2010 from raw SQL) and nothing was applied, so it runs again after a short jittered backoff.
  `$transaction` without the retry exists for callers and tests that must see the conflict.
- **The connection pool holds 5 connections** and keeps idle ones for 5 minutes (`prisma.service.ts`), half of pg's
  default ceiling, so several API instances fit a small database's connection limit.
- **Coordinator assignments are serialized per coordinator and UTC event day** with a transaction-scoped advisory lock
  (`coordinator-assignment-integrity.ts`), so two writers cannot double-book one person.
- **The audit trail has one writer.** It is a hash chain, so fixtures and tools append through the chain writer; a row
  inserted directly would start a second chain root and make every later append fail closed.
- **A workflow command key is bound to a hash of its input** (`workflow-command.service.ts`); reusing the key with
  different input is refused.
- **A migration the API ships must be applied, finished and checksum-identical;** rows the API does not ship are
  allowed, because the database may be ahead during a rollout (`migration-ledger-compatibility.cjs`).

## Mail

- **Senders never write HTML;** the branded layout renders every email from its structured content.
- **Resend calls carry the message key as `Idempotency-Key`**, so a retry after an uncertain timeout cannot send twice.
  Adapters never log bodies, recipients, keys or credentials.

## Guests and event games

- **Guests hold no session.** Every guest request names the event by its access code.
- **Guests never receive answer keys or wheel weights;** a guest credential is reused only for the event or game it
  joined.
- **A guest calendar entry is timed only when the start is confirmed,** in Philippine time; otherwise it is all-day.

## Portal data cache

- **One cache per portal** (`@prism/portal-query`). Data a screen just loaded is reused for 30 s before a background
  refresh, and a failed read is never retried automatically, so the error shows at once instead of after a hidden delay.

## Local tooling and fixtures

- **Local Supabase runs Postgres only** (`local-supabase.mjs`). The API talks to Postgres directly; Studio, pg-meta, Kong
  and PostgREST cost about 0.6 GB in the Docker VM. `PRISM_LOCAL_SUPABASE_STORAGE=1` adds the Storage service.
- **The primary checkout keeps the canonical ports; linked worktrees derive stable ports** from their path
  (`prism-ports.mjs`), so two stacks never fight over one port.
- **`prisma generate` runs only when the schema hash changed** (`prisma-generate-if-stale.mjs`).
- **The API watcher uses SWC,** which strips types only and saves about 0.9 GB; `typecheck`, CI and `nest build` keep tsc.
- **Seeding resolves every password before its first write and never updates an existing user;** only the selected env
  file supplies database settings, and a PostgreSQL error prints only its code, because the message can contain values.
- **Local 2FA reset touches only seeded test-domain accounts.** JSON backups publish by atomic link and never replace an
  earlier backup.
