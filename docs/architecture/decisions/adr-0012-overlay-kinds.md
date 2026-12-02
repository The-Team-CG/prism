---
type: "Decision"
title: "Four kinds of overlay"
status: canonical
decision_date: "2026-12-01"
---
# ADR-0012: Four kinds of overlay

## Summary

- **Decision:** an overlay is one of four kinds from `@prism/ui/overlay`, picked by the task, not case by case.
- **Confirm (`ConfirmDialog`):** a yes-or-no before something that matters. Centered, 420 px; a bottom sheet on
  phones. The title is the question, one sentence under it, Cancel and an action named for what it does; red only
  when something is lost.
- **Form (`FormDialog`):** a few fields and done. Centered, 560 px (720 px for `size="lg"`); a bottom sheet on
  phones. The header and footer stay put while the fields scroll; Ctrl/⌘ Enter sends; closing with unsaved changes
  asks first, in the footer.
- **Details panel (`DetailsPanel`):** one record looked at without leaving the list. Right side, 480 px, and the page
  behind stays usable on wide screens, so opening another record replaces it; on phones it covers the screen.
  Editing hands off to a Form.
- **Focus page (`FocusPage`):** a document or long editor, such as a conforme, an addendum or a quote. Full screen
  with a bar holding ✕, the title and the actions; the live document the other side receives sits beside the editor
  (Edit / Preview on phones).
- **Shared rules:** the title is the task, with no small label above it; at most one line under it; one overlay at a
  time (hand-offs replace, nothing stacks); field errors under the field and server errors above the footer.
- **Visuals:** every header opens with a tinted icon tile whose colour says the stakes (`icon`, `iconTone`: green
  for money in, amber for a warning, red when something is lost). Money forms lead with the amount (`AmountHero`),
  short choices are cards to tap (`ChoiceCards`), files are drop zones that show what was picked (`FileDrop`), people
  carry an `Avatar`, a record with a picture shows it as a cover with a `DateTile`, and a Form that sends something
  ends on a check (`success`) instead of a toast.
- **Enforced:** portals import overlays only from `@prism/ui/overlay`; `check:boundaries` rejects the raw dialog and
  sheet primitives outside `packages/ui`.

## Why

The audit on 2026-12-01 found 54 overlays split between a 512 px dialog and a side sheet chosen file by file: short
forms in full-height panels, long signed documents in small boxes, footers that scrolled away, and a small label above
most titles. The four kinds follow what Stripe, Linear, GitHub, Apple and Material do for the same jobs, and the
boundary rule stops new overlays drifting back.

## Consequences

- A new overlay starts by naming its kind; if none fits, the kinds change here first.
- The phone bar's More menu is navigation, not an overlay, and keeps its own sheet.
- Phone sheets are not draggable, so they carry no grab handle.
