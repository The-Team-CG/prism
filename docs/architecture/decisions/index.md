# Architecture decisions

* [ADR-0001: Role apps and frontend structure](adr-0001-role-app-boundaries.md) - four role apps, shared UI as props-fed presentation, page → View → ViewModel → use-case → data.
* [ADR-0003: Modular monolith backend](adr-0003-ddd-modular-monolith-contexts.md) - bounded contexts and kernel, cross-context seams and read-only read models, one schema per owning domain, seed-only fixtures.
* [ADR-0009: Privacy legal-hold scope and authority](adr-0009-privacy-legal-hold-scope-and-authority.md) - subject/event scope, PMCM-admin control, fail-closed redaction and retained release evidence.
* [ADR-0010: Floor plan editor on Pascal](adr-0010-floorplan-editor-on-pascal.md) - pinned Pascal packages, the `prism:event-layout` plugin, scenes stored through the API, clients reading scenes without the editor.
* [ADR-0011: Shared contracts and route contracts](adr-0011-shared-route-contracts.md) - Zod write contracts in `@prism/types`; each route written once, mounted by the API, called by role clients, every response parsed.
* [ADR-0012: Four kinds of overlay](adr-0012-overlay-kinds.md) - every modal and side panel is a Confirm, Form, Details panel or Focus page from `@prism/ui/overlay`.
* [ADR-0013: Code-level decisions](adr-0013-code-level-decisions.md) - small rules with their reasons, moved out of code comments: transport, sessions, transactions, mail, guests, caching, local tooling.
* [ADR-0014: Agent autonomy follows ITIL change type](adr-0014-agent-autonomy.md) - what P.R.I.S.M may do alone (standard), after a yes (normal, emergency) or never; tighten-only settings; plain words on screen; fixed event categories.
* [ADR-0015: Ask P.R.I.S.M in every portal](adr-0015-ask-prism-in-every-portal.md) - `portal.chat` for clients, suppliers, guests and visitors: PMCM's guide plus each person's own records, server-side scope, no actions, Contact hands off to PMCM.
