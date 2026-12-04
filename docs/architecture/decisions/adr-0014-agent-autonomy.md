---
type: "Decision"
title: "Agent autonomy follows ITIL change type"
status: canonical
decision_date: "2026-12-03"
---
# ADR-0014: Agent autonomy follows ITIL change type

## Summary

- **Decision:** what P.R.I.S.M may do on its own depends on the ITIL change type of the action, not on the
  feature that suggests it. Every action the agent can take is one entry in a catalog in code
  (`AI_ACTION_CATALOG` in `@prism/types`), with its change type, the role that owns it, its undo and a daily limit.
- **Standard:** runs without anyone saying yes. Allowed only when the action has an undo, or is a message to a
  supplier built from a PMCM template. The main switch ("Small jobs on its own" in Settings › Assistant) ships off;
  while it is off, or the job is set to "Ask me first", or today's limit is reached, the job becomes a suggestion
  that asks first. A paused event gets no small jobs at all.
- **Normal:** a suggestion that waits until the owning role says yes. Messages to clients are always normal.
- **Emergency:** event-day suggestions that a coordinator assigned to the event may say yes to. PMCM reviews them the
  next day. If nobody answers by the 15-minute deadline, P.R.I.S.M logs the problem itself and escalates it to PMCM;
  it never takes the on-site steps without a yes. Fifteen minutes after a yes, it checks back and closes or escalates
  the problem it logged.
- **Never:** people only. Payments, discounts and waivers, the conforme, accepting or declining inquiries, approving
  floor plans and lowering a risk level. These kinds cannot be written into a suggestion at all.
- **Who acts:** an approved step runs as the person who said yes, so existing role checks apply unchanged. A standard
  step runs as the `system` actor named P.R.I.S.M. The audit log records the run, the suggestion and who approved it.
- **Settings only tighten:** PMCM admins may switch a standard job to "ask me first", or pause the agent for one
  event. Letting the agent do more is a reviewed code change to the catalog.
- **Model limits:** the model picks catalog kinds and record IDs from the facts it was given. Recipients, amounts,
  names and message text come from the server and from templates, never from model output.
- **Chat:** "Ask P.R.I.S.M" may propose only the chat actions in `PRISM_CHAT_ACTIONS`, and each becomes a suggestion
  that asks first, even for a kind that is standard elsewhere. It reuses the suggestion the event-day loop or the
  small jobs would have made for the same record, so the same thing is never suggested twice.
- **Event categories:** event types are filed into fixed categories by `eventCategoryOf` in `@prism/types`
  (corporate, activation, celebration, public, gala, other). Compliance rules, reports and evaluations group events
  by it. PMCM does not run weddings or debuts, so neither is a category or a rule group.

## Words on screen

People using P.R.I.S.M are not technical, so screens never show the ITIL terms above.

| Here | On screen |
| --- | --- |
| suggestion awaiting approval | "Needs your OK" |
| approve / reject | "Yes, do it" / "Not now", with a one-tap reason |
| standard | "Does it for you"; Inbox group "Done for you today" |
| normal | "Asks first" |
| emergency | "Asks the coordinator at the event" |
| never | "Only people do these" |
| expiry | "Please decide by …" |
| verification | "I'll check again at …", then a short timeline |

## Why

Until now, AI in P.R.I.S.M drafted and ranked, and people did the rest by hand; only the PARE replacement acted on
approval, through code written for that one flow. Being agentic means closing the loop: notice, suggest, act, check
the result. ITIL change types are the standard way to decide how much of that may happen without a person, and the
system already uses ITIL practices (change freeze, addenda, the risk register, live-issue response targets). A
catalog in code keeps the list of what the agent may do reviewable in one place, and settings that only tighten
mean an admin cannot widen it by mistake.

## Consequences

- The AI data and activation policy changes when the action runner ships: AI output stops being only advisory for
  catalog actions, and supplier template reminders may send without a person. Client messages still need one.
- Each action kind needs a command port in its owning context; the runner lives in a composition root and never
  writes another context's tables.
- The claim is "aligned with ITIL 5 practices", not compliance with the framework.
