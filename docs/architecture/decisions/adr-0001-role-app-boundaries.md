---
type: "Decision"
title: "Role apps and frontend structure"
status: canonical
decision_date: "2026-10-29"
---
# ADR-0001: Role apps and frontend structure

**Status:** Accepted.

## Context

Prism is PMCM's internal event operating system with external participation surfaces. It is not an all-role SaaS
shell: a shared visual shell or a shared API does not let every actor see every workflow or field. Moving folders in a
Next app can break deep links, so structure and URL compatibility are separate concerns.

## Decision

### Four role apps

| App | Actors | Owns | Must not own |
| --- | --- | --- | --- |
| `apps/client` | public visitors, clients | landing, inquiry, client action center, client-visible status, layout preferences | PMCM commands, official floorplan edits, supplier private data, audit internals |
| `apps/supplier` | suppliers, applicants | assigned quotes, assignment confirmation, readiness, contract metadata, event-day status | other bids, client data, PMCM private reviews and costs |
| `apps/guest` | guests, walk-ins | access code, pass, consented check-in, moderated feedback, event games | planning, other portals, PMCM internals, cross-event reads |
| `apps/event` | PMCM, coordinators | command inbox, event workspace, official floorplans, suppliers, billing, compliance, live ops, game hosting, closure, trust | public marketing home, supplier/guest self-service |

`apps/api` serves all of them through role-scoped contracts and owns no UI or app session storage. `packages/ui` holds
domain-free shells and the screens every portal renders the same way (account, calendar, notifications, file library,
event cards); role apps pass data, actions and permission flags as props. The package owns no HTTP call, workflow or
rule about who may see what. Portal apps never import each other.

A new cross-app flow names its actor, event scope, allowed and forbidden fields, audit and notification expectation,
and empty and error states.

### Screen layering

```text
app route page -> View -> ViewModel -> use-case -> data -> @prism/api-client
```

- `page.tsx` composes the route and renders the feature view; no HTTP or business rules.
- Views render the state and commands a view-model supplies. View-models coordinate screen state and user-safe errors
  and are not repositories or cross-feature hubs. `data/` owns I/O through the shared client or a thin portal adapter.
- Features live under `src/features/<domain>/<action>/` with only the layers the action needs.
- Invisible route groups (`(access)`, `(portal)`, `(public)`) express layout and access without changing URLs.
- A dynamic segment or query state replaces literal URLs only after old deep links are proven equivalent. Structural
  moves keep URLs, actor boundaries and loading, error and empty states.

## Rejected alternatives

- One all-role dashboard in `apps/client`: hides actor ownership and invites PMCM data leaks.
- Cross-imports between portals: share through `packages/*` contracts and primitives instead.
- A backend service per role: app separation is a product and authorization boundary, not a deployment one.
- HTTP in pages, views or view-models: hard to test and reuse.
- A dashboard shell acting as a hidden pathname router: real route pages own real feature views.
- Big-bang portal moves: one route family per verified change.

## Consequences

- Route ownership and data scoping are visible in the source tree; a cross-role experience needs an explicit API
  contract, not a copied component.
- Route groups and feature slices can reorganize an app without changing role ownership or URLs.
- The event dashboard keeps one page-level coordinator view-model because its shell coordinates session, selected
  event, navigation and commands.

## Verification

`npm run check:boundaries` enforces the import rules. Sensitive flows need a role-forbidden test; a shared component
render is not proof of authorization.
