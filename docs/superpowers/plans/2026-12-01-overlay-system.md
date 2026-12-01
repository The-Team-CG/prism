# Overlay System Implementation Plan

> Status: implemented on `fix/uat-findings` (2026-12-01). The decision lives in [ADR-0012](../../architecture/decisions/adr-0012-overlay-kinds.md).

**Goal:** Every modal and side panel in the client, supplier, PMCM and coordinator portals becomes one of four kinds (Confirm, Form, Details panel, Focus page) with one look and one behaviour, on desktop and phone.

**Affected roles:** clients, suppliers, PMCM admins and coordinators (UX). Guests have no overlays today; new ones follow the same kinds.

**Mockups and decisions:** [docs/superpowers/specs/2026-12-01-overlay-system-mockups.html](../specs/2026-12-01-overlay-system-mockups.html). Decided on 2026-12-01:

1. Forms open centered (option A). Side panels are only for looking at a record.
2. Documents and long editors open as a full-screen Focus page, with a live preview of what the other side receives where a document exists.
3. Details panels on desktop leave the page usable (no dark scrim); on phones they cover the screen.

**Architecture:** Four components in a new `@prism/ui/overlay` subpath, built on the Radix dialog the existing `Dialog` and `Sheet` wrap. Portals stop importing `Dialog*`/`Sheet*` primitives directly; a boundary rule enforces it. Each overlay keeps its view-model and data; only its view changes. No API, contract or database change.

## The four kinds

| Kind | Desktop | Phone (< 640 px) | Content |
| --- | --- | --- | --- |
| Confirm | Centered, 420 px | Bottom sheet, buttons stacked, action first | Title as a question, one sentence, Cancel + named action; red action only when something is lost |
| Form | Centered, 560 px (`size="lg"` 720 px); fixed header and footer, fields scroll | Bottom sheet up to 92% height, full-width 46 px action above the home bar | Up to ~8 fields |
| Details panel | Right side, 480 px, no scrim, page stays clickable; opening another record swaps it | Full-height sheet with scrim | Facts first, actions in a fixed footer; editing hands off to a Form |
| Focus page | Full screen: bar with ✕, title, context, secondary and primary actions; editor left, preview right at ≥ 1024 px | Full screen, same bar; Edit / Preview toggle | Sections; live preview of the document |

Rules for all four: the title is the task (no small label above it); at most one line under the title; buttons name the action; Cancel left of the action; fixed footer; one overlay at a time (no dialog on a panel, hand-offs replace); focus lands on the first field; Ctrl/⌘ Enter submits a Form; Esc closes; closing with unsaved changes turns the footer into "Discard changes? Keep editing / Discard" instead of stacking a second dialog; field errors under the field, server errors above the footer; inputs 16 px on phones.

The mockups draw a grab handle on phone sheets. It is left out: the sheets are not draggable (no drawer library), and a handle that does not drag misleads.

## Component API

`packages/ui/src/overlay/` (exported as `@prism/ui/overlay`):

```ts
type OverlayBase = { open: boolean; onOpenChange: (open: boolean) => void; title: string; description?: ReactNode };

ConfirmDialog(props: OverlayBase & {
  actionLabel: string; cancelLabel?: string; tone?: "default" | "danger";
  busy?: boolean; error?: string | null; onAction: () => void;
  children?: ReactNode; // rare extra content, e.g. the double-booking alternatives
})

FormDialog(props: OverlayBase & {
  submitLabel: string; onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  size?: "md" | "lg"; busy?: boolean; error?: string | null; canSubmit?: boolean;
  dirty?: boolean; footerHint?: ReactNode; children: ReactNode;
})

DetailsPanel(props: OverlayBase & {
  status?: ReactNode; // e.g. "20 days late", shown in the header row, not above the title
  footer?: ReactNode; children: ReactNode;
})

FocusPage(props: Omit<OverlayBase, "onOpenChange"> & {
  onClose: () => void; context?: ReactNode; // "HIMAP Year End Party"
  primaryAction: ReactNode; secondaryActions?: ReactNode;
  preview?: ReactNode; previewLabel?: string; // "What the client signs"
  dirty?: boolean; children: ReactNode;
})
```

`OverlaySection` (title + body, divider between) replaces boxes inside overlays.

## Every overlay, by kind

Paths are under `apps/<app>/src/features/` unless they start with `packages/`.

### Confirm

| Overlay | File |
| --- | --- |
| Confirm a wrap-up item (client) | `client/.../client-dashboard/closeout/views/client-closeout-view.tsx` |
| Archive game | `event/.../event-games/host/views/event-game-setup-list.tsx` |
| Reset two-factor | `event/.../audit/trail/views/account-admin-panel.tsx` |
| Change the account number? | `event/.../finance/payment-details/views/payment-details-view.tsx` |
| Double booking (with alternatives as children) | `event/.../coordinators/desk/views/coordinator-assignment-desk.tsx` |
| Withdraw a supplier (reason field → Form if kept) | `event/.../suppliers/directory/views/quote-planner-sections.tsx` |
| Choose from Files (chat) | `packages/ui/src/chat/composer-attachments.tsx` (Form if it stays a picker) |

### Form

| Overlay | File |
| --- | --- |
| Question a charge | `client/.../billing/views/billing-disputes.tsx` |
| Tell PMCM you paid | `client/.../billing/views/report-payment-dialog.tsx` |
| Approve proposal (option A/B choice), Ask for changes | `client/.../proposal/views/client-proposal-tab.tsx` |
| Request a change | `client/.../change-requests/views/client-change-requests-panel.tsx` |
| Use a file from another event | `client/.../files/views/client-file-reuse-dialog.tsx` |
| Add a supplier you booked | `client/.../own-suppliers/views/client-own-suppliers.tsx` |
| Account: name, email, password, two-step, notification channels | `packages/ui/src/account-page.tsx` (panel → FormDialog; Devices and Sign-ins → Details) |
| Notification settings | `packages/ui/src/notifications/notification-center.tsx` |
| Privacy request | `packages/ui/src/privacy-requests.tsx` (the request list → Details) |
| I received this payment, Send official receipt | `supplier/.../workspace/views/sections/payout-receipt-dialog.tsx` |
| Supplier booking steps (confirm assignment, readiness) | `supplier/.../workspace/views/sections/bookings-page.tsx` (booking itself → Details) |
| Log inquiry on behalf, Decline inquiry | `event/.../inquiries/intake/views/inquiry-intake-sections.tsx` (Review → Details) |
| Add or edit a rule | `event/.../compliance/rules/views/compliance-rule-sheet.tsx` |
| Update risk | `event/.../compliance/review/views/compliance-risk-editor.tsx` |
| Record payment | `event/.../finance/workspace/views/financial-workspace-sections.tsx` |
| Record receipt and the receipt actions | `event/.../finance/receipts/views/receipt-dialogs.tsx` |
| Verify a payment | `event/.../finance/desk/views/finance-queue.tsx` |
| Log a quote | `event/.../suppliers/directory/views/awaiting-quotes.tsx` |
| Ask for a revised quote | `event/.../suppliers/directory/views/quote-revision-controls.tsx` |
| Supplier workflows (schedule, deliverable, milestone, onsite status) | `event/.../suppliers/workflows/views/pmcm-supplier-workflows-panel.tsx` |
| Edit task | `event/.../planning/event-plan/views/edit-task-dialog.tsx` |
| Apply a planning template | `event/.../planning/event-plan/views/apply-template-dialog.tsx` |
| Report an issue | `event/.../coordinators/desk/views/coordinator-on-site.tsx` |
| Log a task | `event/.../coordinators/desk/views/sections/coordinator-role-sections.tsx` |
| Payment-at-risk / acknowledgment deadline | `event/.../finance/workspace/views/notification-delivery-details.tsx` |
| Public landing "Sign in" | `event/.../event-public/landing/views/event-command-landing.tsx` → becomes a link to `/sign-in`, no overlay |

### Details panel

| Overlay | File |
| --- | --- |
| Calendar item (all portals) | `packages/ui/src/portal-calendar.tsx` |
| File details | `packages/ui/src/file-library/file-library.tsx` |
| Devices, Recent sign-ins | `packages/ui/src/account-page.tsx` |
| How to pay (client) | `client/.../billing/views/how-to-pay.tsx` |
| Addendum to read (client; signing hands off to a Focus page) | `client/.../addenda/views/client-addendum-dialog.tsx` |
| Request and submitted quote (supplier) | `supplier/.../workspace/views/sections/requests-page.tsx`, `quotations-page.tsx` |
| Booking (supplier) | `supplier/.../workspace/views/sections/bookings-page.tsx` |
| Review inquiry | `event/.../inquiries/intake/views/inquiry-intake-sections.tsx` |
| Supplier record | `event/.../suppliers/directory/views/supplier-detail-drawer.tsx` |
| People in a conversation | `event/.../event-dashboard/messages/views/conversation-management.tsx` |
| Payment history | `event/.../finance/workspace/views/payment-history-sheet.tsx` |
| Ask P.R.I.S.M | `event/.../event-dashboard/shell/views/sections/event-workspace-tabs.tsx` |

### Focus page

| Overlay | File | Preview |
| --- | --- | --- |
| Conforme (prepare, sign, send) | `event/.../conforme/signing/views/conforme-dialog.tsx` | `ConformeDocument` from `@prism/ui/conforme-document` |
| Sign and send (addendum, post-event addendum) | `event/.../conforme/approval/views/sign-and-send-dialog.tsx` | the same conforme-format document |
| Issue addendum | `event/.../change-management/register/views/issue-addendum-form.tsx` | addendum in the conforme format |
| Sign an addendum (client) | `client/.../addenda/views/client-addendum-dialog.tsx` | the document it signs |
| Preview as client | `event/.../commercial/proposal-issuer/views/pmcm-proposal-issuer-panel.tsx` | `ProposalDocument` (the page is the preview) |
| Request quotes | `event/.../suppliers/directory/views/quote-planner-sections.tsx` | what each supplier receives |
| Prepare / update a quote (supplier) | `supplier/.../workspace/views/sections/requests-page.tsx` | what PMCM compares |
| Create or edit a game | `event/.../event-games/host/views/event-game-setup-list.tsx`, `event-games-host-sections.tsx` | none at first |
| New or edit planning template | `event/.../planning/templates/views/template-editor-dialog.tsx` | none |

Stays as it is: the phone bar's "More" menu (`packages/ui/src/shell/phone-bar.tsx`) is navigation, not a task.

## Tasks

### Task 1: Overlay components and the decision record

**Files:** Create `packages/ui/src/overlay/{confirm-dialog,form-dialog,details-panel,focus-page,overlay-section,index}.tsx`, `packages/ui/src/overlay/overlay.test.tsx`; modify `packages/ui/package.json` (export `./overlay`); create `docs/architecture/decisions/adr-0012-overlay-kinds.md` and list it in that folder's `index.md`.

- [ ] Build the four components on `@radix-ui/react-dialog` (Details panel uses `modal={false}` at ≥ 640 px).
- [ ] Unsaved-changes footer state shared by Form and Focus page.
- [ ] Behaviour tests (one grouped file): Ctrl/⌘ Enter submits a Form and not when `canSubmit` is false; Esc on a dirty Form shows the discard footer instead of closing; first field receives focus; Confirm `tone="danger"` renders the red action; Details panel leaves a page button clickable; Focus page toggles Edit/Preview on a phone viewport.
- [ ] ADR-0012: the four kinds, when to use each, and the rule below.

### Task 2: Boundary rule

**Files:** the boundary scan used by `npm run check:boundaries` and its tooling test.

- [ ] Portals may not import `@prism/ui/components/dialog` or `@prism/ui/components/sheet`; the error names `@prism/ui/overlay`. Existing imports are listed as a shrinking allowlist that Tasks 3 to 6 empty.

### Tasks 3 and 4: Confirms, then Forms

- [ ] Move each overlay in the tables to its component; drop eyebrows (`DialogFrame` in receipt dialogs goes); shorten descriptions to one line; name buttons; keep each view-model untouched.
- [ ] Remove the file from the Task 2 allowlist as it moves.
- [ ] Update the existing view tests that assert old titles or button names; add none unless a behaviour gap appears.

### Task 5: Details panels

- [ ] Move to `DetailsPanel`; actions into the footer; editing inside a panel hands off to a `FormDialog` (panel closes, form opens, form returns to the panel on cancel).
- [ ] Calendar: clicking another item while one is open swaps the panel.

### Task 6: Focus pages

- [ ] Move to `FocusPage`; wire the previews listed above from the components that already render those documents.
- [ ] Phone: Edit/Preview toggle; primary action fixed at the bottom.

### Task 7: Verification and delivery

- [ ] Per touched workspace: typecheck and focused tests; `npm run check:boundaries`; `@prism/ui` typecheck.
- [ ] Screenshot every overlay at 1440 and 390 wide with the crawl used for the audit (the 54 in the mockups' mapping) and compare against the four kinds.
- [ ] One `CHANGELOG.md` entry for the whole change.

## Order and size

Task 1 and 2 first (one sitting). Tasks 3 and 4 next: most overlays, smallest risk. Task 5, then Task 6, the largest (previews). Each task leaves every portal working, so delivery can stop after any of them.

## Open questions

- Branch: start `feat/overlay-system` from `staging` after `fix/uat-findings` lands, or stack it on `fix/uat-findings`?

## Where the build differed from this plan

- Two-step sign-in and notification channels in Account are Details panels, not Forms: they hold several actions and save as you toggle.
- Sign and send (addendum, post-event addendum) is a Form: it is the signature and a short list; the document is reviewed when the addendum is issued.
- The supplier's quote page and the game editor are Focus pages without a preview pane for now; the conforme, issue addendum and request quotes have one.
- File pickers (reuse a file, attach from Files) send the chosen file on a button instead of on click.
- The event portal's public sign-in dialog was unreachable and was removed rather than moved.
