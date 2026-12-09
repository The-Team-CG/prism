---
type: "Product Policy"
title: "AI data and activation policy"
status: canonical
---
# AI data and activation policy

## Approved scope

PMCM inquiry triage and proposal drafting may send minimized inquiry and event
data to an external provider. PARE may use masked event context on an eligible
route. AI output remains advisory: triage does not change inquiry status, a
proposal draft stays in the form until PMCM issues it, and messages require a
human action before delivery. A suggestion's steps come from the action catalog
in [ADR-0014](../architecture/decisions/adr-0014-agent-autonomy.md) and run only
after the owning role says yes: an approved PARE suggestion asks the chosen
supplier for a quote with PMCM's quote request notice, and no AI-written text is
sent. Event-day suggestions for late suppliers are rule-based and make no model
call: their steps, wording and check-back come from the catalog and live-ops facts.
Supplier quote reminders are the one job P.R.I.S.M may do without a yes, and only
when PMCM turns on "Small jobs on its own": they use PMCM's reminder template and
go to suppliers only, never clients. "Ask P.R.I.S.M" answers from role-filtered
fact packs; the model sees categories, statuses and redacted titles, never
supplier, client, guest or staff names, and a chat action only creates a
suggestion that asks first. Chat questions and answers are not stored.
Clients, suppliers, guests and home-page visitors may also ask P.R.I.S.M
([ADR-0015](../architecture/decisions/adr-0015-ask-prism-in-every-portal.md)):
it answers from PMCM's guide and each person's own records, the model sees no
names, and it cannot act.

The maintainer accepted non-ZDR routing for UAT/test data on 2026-11-06 and
attested an Anthropic zero-data-retention agreement on 2026-11-09. Real data may
therefore use the approved route. The attestation is not independent proof
of the agreement, a running deployment, or a qualified second provider.

The [use-case inventory](../runbooks/ai-provider-routing.md#use-cases) describes
the current registered capabilities. Registration and an API key establish
technical availability; neither establishes product acceptance or live-provider
qualification. Broader data classes or other client-facing AI output require a
new reviewed policy decision.

## Route conditions

| Route basis | Allowed data and activation condition |
| --- | --- |
| `provider-enforced` | Minimized data under the reviewed use-case contract. OpenRouter requests ZDR and disables provider fallback. Anthropic requires an operator attestation backed by the organization's agreement. |
| `test-data-only` | UAT/test inquiry and event data only. A production-mode UAT deployment needs the explicit `AI_ALLOW_TEST_DATA_IN_PRODUCTION=true` override. Remove that override before loading real client data. |
| `none` | Server-verified synthetic fixtures only. The `anthropic-synthetic` profile is an explicit lockdown and is never selected automatically. |

Without a configured provider, gateway calls are blocked. There is no mock AI
provider. PARE's deterministic rules engine is a separate offline path, described
in the routing runbook.

An empty `AI_LIVE_USE_CASES` value enables all registered use cases once a
provider is configured. Operators who need a smaller scope must set an explicit
allowlist; an empty value is not an off switch.

## Conditions that remain in force

- Use cases declare their data fields and budgets. Identity fields are omitted
  or masked; declared free text is redacted for recognized personal-data patterns.
  Pattern redaction is not a guarantee that arbitrary names in prose are removed.
- Every run records route, data-policy and token evidence. PMCM approval and
  authorization stay with the owning workflow.
- Changing a model or endpoint changes the route under review. Configuration-only
  selection does not qualify that route or permit automatic provider fallback.
- AI records about a client's inquiries (triage advice and drafted conforme
  reminders) are erased with the inquiry or its retention action, and included in
  the client's access export. P.R.I.S.M suggestions and their step runs hold event
  facts, PMCM staff names and supplier names; they have no time-based retention
  period yet, which PMCM still has to set.

## Qualification and go-live

Before real client data is loaded, verify the provider agreement and exact route,
remove the UAT production override, review the enabled use cases, and confirm
retention, audit and PMCM approval behavior. Record actual deployment settings
and runtime results without storing prompts, provider keys, or private records
in the documentation.

OpenRouter endpoint qualification, measured staging evaluation, and a switch
between two independently qualified providers remain evidence tasks in the
[routing runbook](../runbooks/ai-provider-routing.md#qualification-evidence).
A configured adapter or successful unit test does not close those tasks.
