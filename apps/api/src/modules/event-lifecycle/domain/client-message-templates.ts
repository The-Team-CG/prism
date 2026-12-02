import type { PrismAccountInvitationOutcome } from '@prism/types';

/** The wording of the automated messages a client gets about their inquiry and conforme. */
type Invitation = PrismAccountInvitationOutcome['outcome'] | null;

/** Only these reasons are explained to the client; every other reason, including none, uses the generic wording. */
const DISCLOSED_DECLINE_REASONS = new Map([
  ['Date Unavailable', "We're not available on your requested date."],
  ['Outside Service Scope', 'The event is outside the services we currently offer.'],
]);

export function inquiryReceivedText(eventName: string, editLink?: { hours: number; link: string }) {
  const received = `We received your inquiry for ${eventName}. PMCM will review it and reply by email.`;
  return editLink ? `${received} You can change the details for ${editLink.hours} hours, until PMCM reviews it: ${editLink.link}` : received;
}

/**
 * Sent only when no invitation went out: a client who was invited learns of the acceptance from the invitation email
 * itself, so they get one email, not two.
 */
export function inquiryAcceptedText(eventName: string, invitation: Exclude<Invitation, 'invited'>) {
  const next = invitation === 'existing_account'
    ? 'Sign in with your existing P.R.I.S.M account to continue.'
    : 'PMCM will send you a link to set up your account shortly.';
  return `PMCM accepted your inquiry for ${eventName}. The next step is to answer your event briefing in the P.R.I.S.M client portal, so PMCM can prepare your proposal. ${next}`;
}

/** The first sentence becomes the mail subject, so it names the event and stays a plain headline. */
export function inquiryDeclinedText(eventName: string, declineReason?: string | null) {
  const disclosure = declineReason ? DISCLOSED_DECLINE_REASONS.get(declineReason) : undefined;
  return [
    `About your inquiry for ${eventName}.`,
    'Thank you for thinking of PMCM.',
    `We can't take on ${eventName} this time.`,
    disclosure,
    'We would welcome the chance to work with you on future events, so please reach out anytime.',
  ].filter(Boolean).join(' ');
}

export const CONFORME_REMINDER_TEXT = 'Reminder: signed conforme is still outstanding';
