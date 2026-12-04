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

## Identity and sign-in

- **Sign-in never reveals whether an email exists.** A missing password runs the same hashing work as a wrong one, and
  code and reset emails are sent without awaiting the provider, so known accounts answer no slower. Account requests and
  activations answer with the same body either way.
- **A wrong password never extends a lock:** the password is checked before a lock is disclosed, and a locked account's
  counters do not move.
- **PMCM admins always sign in with an authenticator; clients and suppliers may use emailed six-digit codes**
  (`email-sign-in.service.ts`). A code's hash is bound to its account and a newer code replaces the open one. The
  invitation link proves the email, so activation needs no password.
- **An authenticator code works once:** its time step must be newer than the last one accepted. Backup codes cover a lost
  phone; a trusted browser skips the step for 30 days, bound to the session version, with its token only in an
  HttpOnly cookie the API sets and reads. Turning the authenticator off ends
  both.
- **Proof-of-identity failures are 403, never 401,** because portals read a 401 as an expired session. A wrong password
  there still counts toward the sign-in lockout.
- **Changing the password, resetting it or changing the sign-in email bumps the session version,** which ends every
  session. A reset also voids the other reset links and any open email change.
- **An email change waits for the link sent to the new address,** with a masked notice to the current one, and is limited
  per day so it cannot be used to spam an address.
- **Links and codes exist only in memory:** activation, reset, sign-in and email-change secrets never enter the outbox,
  logs or HTTP responses, and a delivery failure carries no URL or recipient.
- **Accounts are keyed by one canonical email,** trimmed and lower-cased. Erasing an account keeps its row, so audit
  actor references stay valid, and clears any open email change.
- **Passwords are scrypt (N=2^14, r=8, p=5) with the parameters in each hash** (`password-hash.cjs`); any other format
  fails verification.

## Event games, guests and staffing

- **Guests hold no session.** Every guest request names the event by its access code.
- **Guests never receive answer keys or wheel weights;** a guest credential is reused only for the event or game it
  joined.
- **A guest calendar entry is timed only when the start is confirmed,** in Philippine time; otherwise it is all-day.
- **A shared round shows a guest's result only once answers close,** so it cannot leak the answer; a solo puzzle shows it
  at once. Every well-formed guess is recorded so wrong guesses are not an answer oracle, and Live Trivia refuses two
  options that normalize to the same answer.
- **Public game rate limits key on one-way source digests, never raw IPs.** A coarse budget applies before a PIN lookup;
  the tighter source and PIN limits apply only after a failed lookup, because guests at a venue share an address and a
  PIN. A missing and an out-of-event session get the same answer.
- **A host command's idempotency is the command,** not its random result. Scheduled starts keep their due state in
  PostgreSQL; a due session in a closed event is ended so it cannot stall the capped batch.
- **Presenter screens show only room-safe data.** Renderers never take moderation queues and check for themselves
  whether the room may see results. Countdowns run on the server's game clock: the client never learns a round's length,
  only its deadline, and paused time is frozen on the server.
- **A failed command never blanks a coordinator's screen mid-event;** the last good view stays with the error. An issue a
  coordinator takes names the assignment's coordinator name, which the API compares, never the session name. Marking a
  coordinator absent sends no note, because the note becomes permanent reliability text.
- **Audit rows are immutable,** so readers accept every role spelling the trail holds (`pmcm_admin` and `pmcm-admin`).
- **Guest endpoints are limited per address in memory per API instance,** generously, since a venue entrance shares one
  address; one address may write to only a few different access codes.
- **A flagged walk-in waits for PMCM;** the desk that flagged it cannot clear it.
- **A guest record is redacted by id, never by name;** a name only locates a candidate.
- **Coordinators acknowledge their own assignments; replacing one is PMCM's or the system's.** Coordinators record
  attendance only around the event day, and coordinator notices are keyed by assignment, so two roles on one event do
  not collide.
- **A submitted human decision is never rewritten by elapsed time;** `autoApproveAt` is metadata only. An urgent issue is
  never resolved without a note.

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

- **Event dates are stored as the Philippine calendar day at UTC midnight.** The Philippines has no daylight saving, so
  a day's Manila start is 16:00 UTC the day before; deadlines and reminder windows are computed in Manila days.

- **An undefined Prisma `where` field means no filter**, so an id that failed to resolve is refused before the query,
  never passed through (`file-requirement-commands.service.ts`).
- **Locks are taken in one order:** the Lifecycle event row first, then rows that hang off it, such as its ocular request
  (`floorplan-event-reference.service.ts`).
- **Audit metadata stays structural:** private notes, completion summaries and other free text never enter the chain.

## Read models

- **Projections select columns, never whole rows,** so PMCM reasons, decision notes, actors and review notes cannot reach
  a client or supplier read by accident.
- **Every list read is bounded.** A queue that combines sources pages each source on its own key, so no source's rows are
  dropped silently; a lookup whose truncation could hide a narrowing binding fails closed instead
  (`platform-reference-read-models.service.ts`).
- **Event-game writes lock the lifecycle row closure updates,** so a write commits before closure or sees it closed.
- **Guests see only arrival facts PMCM agreed to:** the briefing the client's approved proposal was built on. A briefing
  resubmitted after approval stays unconfirmed for guests.

## Event lifecycle

- **A client portal only opens further:** `locked`, then `limited` (briefing and proposal) on acceptance, then `unlocked`
  by the signed conforme. A signed conforme turns the inquiry into a live event; stopping it after that is an event
  decision.
- **Event dates are first come, first served** (`inquiries.service.ts`). A repeat inquiry from the same client within 14
  days of an open one stays logged but never becomes a second event. Organization and high-fit flags are derived on the
  server; public payloads cannot set them, and the public response carries no triage field.
- **A public inquiry's edit link lasts 24 hours and only its hash is stored.**
- **A client gets one email per outcome:** an invited client learns of the acceptance from the invitation. A decline
  explains only date and scope reasons; every other reason, budget included, uses the generic wording.
- **Signatures keep the IP and browser only as hashes,** and signed documents are stored as JSON with sorted keys, so the
  same document always hashes the same (`conforme-document.policy.ts`).
- **Scope freezes five days before event day** (`auto-freeze.policy.ts`). After that, scope changes need an approved
  freeze exception, which is single-use: a conditional update consumes it, and every read-only check runs first so a
  refused approval leaves it unused.
- **An addendum's commercial effect applies only when the client signs its conforme** (`addendum-conforme.service.ts`).
  Issuing stores it pending with its plan; one pending addendum per event, because a second would be planned against
  billing the first has not changed yet. A withdrawn addendum never applies. Supplier quote lines are PMCM cost data and
  never enter the signed text.
- **The recorded risk level is a revision chain** (`event-risk-assessment.service.ts`): the caller names the revision it
  read, lowering the level needs a reason, and the suggestion is the highest severity among open compliance risks.
- **Postponing keeps the event's status** so planning carries on to the new date; "date to be confirmed" pauses it, and
  a paused event resumes the status it had. The standard cancellation fee is 15% of the gross project amount and PMCM may
  go down to 10%.
- **Event day may start early:** an actual end is implausible only when it is before both its event day's date and the
  moment PMCM started event day.
- **Applying a planning template is preview, then apply with the preview's token** (`event-plan.service.ts`). The apply
  locks the event row and refuses if the plan moved since the preview; a task PMCM edited is never rewritten by a later
  apply. A published template version never changes, and archiving a template only stops new events from using it.
- **Supplier-owned file reminders reach PMCM by role and each supplier at its own contact;** the Supplier role label
  would reach every booked supplier.

## Billing and payments

- **Approved billing sources never exceed what the client agreed to** (`billing-operations.service.ts`): the signed
  conforme's total, or before it the latest issued proposal. The cap is checked under a per-event lock, so two
  simultaneous approvals cannot both fit. Post-event addendum charges sit outside the cap, because the client signs them
  separately, and a source whose statements were all replaced by a correction stops counting.
- **A statement copies the payment details it was issued with, but the client is told to pay to the live details**
  (`statement-of-account.service.ts`). A statement cannot be issued while no payment method is on, or the client would
  be told to pay nowhere.
- **One bank reference is one transfer** (`payment-ledger.store.ts`). Only a receipt that still counts holds its
  normalized reference key; rejecting or reversing one releases the key so the transfer can be entered correctly. Without
  a reference, a receipt that matches another on amount, method, day and payer is flagged, never blocked.
- **Money that did not arrive is undone, never deleted** (`payment-receipt.policy.ts`). Rejecting a receipt requires
  reversing what was applied from it first; reversing a receipt (a bounced cheque) writes a negative record for every
  payment applied from it. Money already paid back cannot be reversed.
- **A corrected statement carries earlier payments as credit** (`payment-ledger.store.ts`). A superseded milestone stays
  superseded whatever its records add up to; undoing a payment on it withdraws the credit from the statement now in
  force, so money that never arrived stops counting.
- **A client reads the last statement PMCM sent** (`client-visible-milestone.ts`). A corrected statement stays in force
  for the client until the correction is sent, so they never see "paid in full" with no milestones.
- **A client's payment report is held for checking, never applied** (`client-payment-submission.service.ts`). PMCM checks
  it against the bank or wallet statement and applies it.
- **A correction's requester is the verified actor id; rows from before `requested_by_id` match on display name**
  (`billing-operations.utils.ts`). Those ids cannot be backfilled, and dropping the match would let someone approve
  their own correction on an older row.
- **The billing sweep stops retrying a signed conforme after three days** (`conforme-billing.service.ts`) and leaves it
  to PMCM, so one failure is not retried for ever.
- **PMCM-internal billing facts never reach the client:** the reason for a reversal travels only on PMCM's receipt view,
  and a client's dispute view carries status and amount only.
- **Payment details save by revision** (`payment-details.service.ts`): a save based on a stale revision changes nothing
  and the editor reloads. QR images are stored by content, so a retried upload returns the same id; the declared type
  must match the image's own bytes, and change descriptions never contain account numbers.
- **An addendum may lower a supplier's amount only to what PMCM has already scheduled to pay them**
  (`commercial-addendum-impact.service.ts`), and every baseline in its plan is verified before the first write.

## Quotes, suppliers and conversations

- **Concurrent quote writes are compare-and-swap** (`commercial-workflow.service.ts`). A revision must name the version
  it read; a first submission claims the request, so of two first submissions only one creates the quote and the other
  replays it or is refused.
- **Suppliers never see PMCM's review data** (`supplier-quote.mappers.ts`): every supplier-reachable response, including
  a stored idempotency replay, goes through the supplier projection.
- **A client's approval is tied to one issued proposal version**, which is issued together with its document. The client
  copy never carries item prices.
- **A conversation's membership, status and attachments change under the thread row lock**
  (`communication.service.ts`), so they serialize with message sends and two sends cannot claim one file. Membership
  alone is not access: events the account can no longer read are removed before paging. PMCM reads a conversation only
  as a member; joining starts read, and other members' read times come only from the receipts endpoint.
- **A supplier's login is provisioned after the approval commits** (`supplier-application.service.ts`). A failure is
  audited and logged rather than thrown, so the approval stands and the login can be re-sent.
- **PARE approval state is authoritative even when audit logging is unavailable.**

## AI governance

- **AI advises or suggests; people decide.** Every output is advice, a draft PMCM edits and applies, or a suggestion
  whose catalog steps run only after the owning role says yes ([ADR-0014](adr-0014-agent-autonomy.md)). A client
  follow-up draft is refused when its trigger no longer applies.
- **Models see minimized facts:** never a client's name, email, phone, company or venue. Live PARE masks supplier
  identities as aliases ("Candidate 2") and maps the model's choice back only when it copied the candidate unchanged.
- **Routes are explicit** (`ai-gateway.config.ts`). With no provider configured every use case is blocked. Anthropic
  direct counts as zero data retention only when `AI_ZDR_CONFIRMED` says so; the fixtures-only profile refuses real data
  and is never selected automatically.
- **No audit row, no provider call:** if the gateway cannot persist its audit row, it stops first. The provider SDK makes
  exactly one attempt; retries belong to the gateway. A real-data PARE run's integrity is the gateway: each stage's audit
  row records the digest of the output, which must equal the saved output.
- **Live advice inputs are rounded** (minutes relative, to five) so a quiet event yields the same input and the cached
  advice is reused for up to ten minutes.

## Notifications

- **Email outcomes only move forward** (`email-outcome-order.ts`): a late `delivered` cannot undo `bounced`, and a spam
  complaint outranks everything. A provider report that arrives before the send is recorded is kept and applied once it
  is.
- **The notification id is the provider idempotency key;** a settled recipient is never sent to again, and an acceptance
  without a receipt is not an acceptance. Stored failure reasons never carry credentials, bodies or recipients.
- **An outbox row stored without a routing action still matches a re-queue of the same content with one**
  (`notification-outbox.service.ts`). Idempotency keys live as long as their rows and sweeps re-queue old keys, so an
  action added later must not turn a repeat into a conflict.
- **The outbox upsert keeps a non-empty no-op update** so Prisma stays on PostgreSQL's atomic `ON CONFLICT` path.
- **Email cannot be turned off;** account, security and invitation mail depend on it. Viber is the optional channel.
- **Viber links by a one-time code the user sends to the bot,** which also proves they subscribed; one Viber user
  receives one account's updates. Webhooks are public but signed: Resend with its Svix signature and a fresh timestamp,
  Viber with an HMAC of the raw body.
- **An unacknowledged notice escalates twice:** to PMCM at its deadline, then to PMCM and the event's coordinators a
  window later (`PRISM_NOTIFICATION_SECOND_ESCALATION_HOURS`, 1 to 720, default 24).
- **Notice links use configured portal origins only,** with the target in the query string, which survives the
  sign-in redirect where a fragment would not.

## Storage

- **Storage owners are an allowlist** (`storage-object.service.ts`): an owner pair without a production caller is closed,
  and each owner capability validates its own target row. The usage policy table is server-side; client hints are
  advisory.
- **Storage audit rows carry metadata only,** never bytes, provider keys or signed URLs.
- **A record is marked deleted by a guarded update before its bytes go.** Abandoned uploads (unfinished for three days)
  and conversation files never attached to a message (after a day) are swept; the conversation gate is asked again right
  before removal, because a send may attach the file meanwhile.
- **Stored logical targets are never rewritten;** they are part of an object's identity (a unique key, and what an
  upload retry matches). An event file whose target names no category reads as "Other".
- **Copies move bytes on the server** and go through the target's own upload rules.
- **An event's cover is readable by everyone who can read the event,** on purpose. A billing statement file stays hidden
  from everyone but PMCM until the statement is sent.
- **Provider writes never upsert;** the local file-system adapter is development-only and publishes by atomic hard link.

## Privacy and trust

- **Retention never deletes on its own** (`privacy-retention-sweep.service.ts`): the sweep queues review items, and only
  an operator's execution, re-checked against legal holds and the retention period, changes data, through the same owner
  redactors privacy requests use. Each category's anchor is fixed in code.
- **A self-service privacy request is about the verified session's account,** never anything in the body. Submissions
  serialize per requester; a request can be withdrawn only before PMCM reviews it; downloading one's own data needs the
  account password.
- **A person's own privacy requests are those under their email with their role's subject type or `account`**
  (`own-privacy-request.service.ts`): requests they file are about their account, which deletion and correction need,
  while their data downloads and PMCM-logged requests about their client or supplier records use the role.
- **Finance records are kept for accounting under the client contract,** not consent, so they never count as missing
  consent.
- **The audit chain is ordered by hash links, not ids or timestamps** (`audit-chain-order.ts`). An extra root is reported
  apart from a broken link, and the one approved historical two-chain state is accepted; any other fork fails. Appends
  take a real row update on the chain head, because an advisory lock would not refresh a caller's earlier snapshot.
  Chain-failure evidence is stored without another chain append.
- **Canva tokens are encrypted at rest** (AES-256-GCM); the PKCE verifier is sealed under the hash of a single-use,
  expiring state.

## Mail

- **Senders never write HTML;** the branded layout renders every email from its structured content.
- **Resend calls carry the message key as `Idempotency-Key`**, so a retry after an uncertain timeout cannot send twice.
  Adapters never log bodies, recipients, keys or credentials.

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
- **The showcase seed refreshes in place without touching the audit chain** (`showcase-seed.mjs`): it deletes every
  showcase record and anything attached to a showcase event since, but never audit rows. Files are written first, so a
  failed upload leaves the database untouched, and files of deleted records are removed only after the refresh commits.
  Existing accounts with the showcase emails are reused as they are.
- **Local 2FA reset touches only seeded test-domain accounts.** JSON backups publish by atomic link and never replace an
  earlier backup.
