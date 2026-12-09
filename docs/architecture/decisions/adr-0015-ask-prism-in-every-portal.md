---
type: "Decision"
title: "Ask P.R.I.S.M in every portal"
status: canonical
decision_date: "2026-12-09"
---
# ADR-0015: Ask P.R.I.S.M in every portal

## Summary

- **Decision:** clients, suppliers, guests and visitors to the home page can ask P.R.I.S.M questions. This is a
  separate use case, `portal.chat`, beside the PMCM and coordinator chat (`prism.chat`). Each portal shares one
  assistant (`@prism/ui/prism-assistant`), and the API decides what it can see.
- **What it answers from:** a guide that PMCM writes about how PMCM, its events and each portal work
  (`portal-chat-guide.ts`), plus lookups of the person's own records. Clients see their inquiries, events and
  payment schedule. Suppliers see their quote requests and bookings. Guests see the event date, venue and programme
  for their access code. Visitors get the guide only.
- **Scope comes from the server:** clients and suppliers must be signed in to their own role. Records are read with
  the same visibility rules as their portal pages. A confidential bid keeps its event name hidden, and a guest is
  scoped by the event access code, never by a name.
- **Model limits:** the model sees event types, dates, statuses, categories and amounts. It also sees programme titles
  and venue with contact details redacted. It never sees client, supplier, guest or event names. Rows are named by
  refs, and the server fills in the names. It cannot act, so it has no suggestion or action parts.
- **PMCM stays the authority:** the model must not promise prices, dates, refunds, approvals or exceptions. When the
  person needs PMCM, it adds a Contact part:
  - for clients and suppliers, it opens Messages;
  - for visitors, it opens the inquiry form;
  - for guests, it points to the event staff.
- **Limits per hour:**

  | Who | Questions | Measured per |
  | --- | --- | --- |
  | Client | 30 | person |
  | Supplier | 30 | person |
  | Guest | 40 | network address and event code |
  | Guest | 300 | event code |
  | Visitor | 10 | network address |
  | Visitor | 200 | all visitors together |

  After 30 unknown guest codes in an hour, that address is refused. Questions are not stored, and the audit record
  leaves them out.

## Consequences

- The [AI data policy](../../product/ai-data-policy.md) required a reviewed decision before AI output could go to
  clients. This ADR is that decision for `portal.chat` only. Other client-facing AI output still needs its own.
- Changing what a portal can see means changing its packs, the read model and the tests together. Prompt wording
  alone never widens access.
- PMCM owns the guide's wording. Until an editor exists, a change to the guide is a code change.
