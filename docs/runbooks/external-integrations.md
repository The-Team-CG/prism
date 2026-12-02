---
type: "Playbook"
title: "Viber and Canva integrations"
status: canonical
---
# Viber and Canva integrations

## Viber (FR-25, and the Viber legs of FR-13, FR-34, FR-64, FR-75 and New-C4)

| Variable | Value |
| --- | --- |
| `VIBER_AUTH_TOKEN` | The bot's authentication token from the Viber Admin Panel. Secret. |
| `VIBER_BOT_URI` | The bot's URI (the `chatURI` in its share link). |

Provider setup: create a Viber bot (new bots are commercial and need Viber's partner approval), then register the
webhook once with `POST https://chatapi.viber.com/pa/set_webhook` and the URL
`https://<api-host>/api/integrations/viber/webhook`. Every callback must carry `X-Viber-Content-Signature`; an
unsigned or wrongly signed callback is refused with 401.

How it works:

- Each signed-in account opens **Notifications** from its navigation on every portal; the email and Viber channel
  settings are in the panel beside the list (also reachable from the Account page's Notifications row). Email always
  stays on.
- **Link Viber** creates a 15-minute, single-use code and a deep link that opens the bot. The bot callback links the
  Viber user to the account's email. Only the code's SHA-256 is stored.
- Outbox rows on the `viber` channel resolve to account emails exactly like email rows. They are sent to accounts
  that linked Viber and kept it on. A row whose recipients all use email only ends `skipped`, not `failed`. Without
  `VIBER_AUTH_TOKEN` and `VIBER_BOT_URI` every Viber row ends `skipped` ("Viber is not configured").
- A user who leaves the bot (`unsubscribed`, or Viber status 5 or 6 on send) is unlinked automatically.

Verify: `notification-preference.service.test.ts` covers linking, signature refusal, single use, unsubscribe and
delivery. On a deployment, link one account, trigger a billing statement send, and check the outbox row is `sent`.

## Presentation meetings (FR-61, UAT 7.6)

No integration is needed. PMCM picks Zoom, Google Meet or Microsoft Teams and pastes the meeting link; the client books
a time, and both get the time and the link by email and can download a calendar file. The Zoom API integration was
removed because PMCM only needs the link; remove any `ZOOM_*` variables left in a deployment.

## Canva (FR-59, New-P3)

| Variable | Value |
| --- | --- |
| `CANVA_CLIENT_ID`, `CANVA_CLIENT_SECRET` | The Canva Connect integration's credentials. The secret is secret. |
| `CANVA_REDIRECT_URI` | `https://<api-host>/api/integrations/canva/callback`, also set as the integration's redirect URL. |
| `CANVA_TOKEN_KEY` | 32 random bytes in base64 (`openssl rand -base64 32`). It seals the stored Canva tokens. Secret. |
| `CANVA_PROPOSAL_TEMPLATE_ID` | Optional. The brand template behind **Open in Canva** on an issued proposal. |
| `CANVA_TESTIMONIAL_TEMPLATE_ID` | Optional. The brand template behind **Make a Canva testimonial card**. |

Canva autofill needs a Canva Enterprise team. The integration needs the scopes `design:content:write`,
`design:meta:read`, `brandtemplate:content:read` and `brandtemplate:meta:read`.

Template data fields (text fields in the brand template, named exactly):

| Template | Fields |
| --- | --- |
| Proposal | `title`, `summary`, `total`, `alternative_total`, `client_name`, `event_name`, `event_date`, `version` |
| Testimonial | `testimonial`, `rating`, `client_name`, `event_name` |

How it works:

- A PMCM admin opens **Workspace settings → Canva → Connect Canva** once for the organization (Workspace settings is
  reached from the Account page). The OAuth request uses PKCE.
  Its state is single use and expires in 10 minutes. The access and refresh tokens are stored sealed with
  AES-256-GCM and refreshed when they expire.
- **Open in Canva** fills the proposal template from the latest issued proposal.
- **Make a Canva testimonial card** works only for a testimonial PMCM approved and the client agreed to share.
- Both open the new design in Canva for PMCM to finish. Each fill is audited with the Canva design ID.

Verify: `canva-connection.service.test.ts` covers the PKCE state, sealed tokens, refresh, the template gate and the
testimonial consent rule.

## Rotating a credential

Change the variable and restart the API. Rotating `CANVA_TOKEN_KEY` makes the stored Canva tokens unreadable;
reconnect Canva from Workspace settings afterwards. Rotating the Viber token keeps every link: Viber user IDs do not change.
