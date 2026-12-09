import type { PrismAccountInvitationOutcome } from '@prism/types';

type Invitation = PrismAccountInvitationOutcome['outcome'] | null;

const DISCLOSED_DECLINE_REASONS = new Map([
  ['Date Unavailable', "We're not available on your requested date."],
  ['Outside Service Scope', 'The event is outside the services we currently offer.'],
]);

export function disclosedDeclineReason(declineReason: string | null | undefined): string | null {
  return (declineReason ? DISCLOSED_DECLINE_REASONS.get(declineReason) : undefined) ?? null;
}

export function inquiryReceivedText(eventName: string, editLink?: { hours: number; link: string }) {
  const received = `We received your inquiry for ${eventName}. PMCM will review it and reply by email.`;
  return editLink ? `${received} You can change the details for ${editLink.hours} hours, until PMCM reviews it: ${editLink.link}` : received;
}

export function inquiryAcceptedText(eventName: string, invitation: Exclude<Invitation, 'invited'>) {
  const next = invitation === 'existing_account'
    ? 'Sign in with your existing P.R.I.S.M account to continue.'
    : 'PMCM will send you a link to set up your account shortly.';
  return `PMCM accepted your inquiry for ${eventName}. The next step is to answer your event briefing in the P.R.I.S.M client portal, so PMCM can prepare your proposal. ${next}`;
}

export function inquiryDeclinedText(eventName: string, declineReason?: string | null) {
  const disclosure = disclosedDeclineReason(declineReason);
  return [
    `About your inquiry for ${eventName}.`,
    'Thank you for thinking of PMCM.',
    `We can't take on ${eventName} this time.`,
    disclosure,
    'We would welcome the chance to work with you on future events, so please reach out anytime.',
  ].filter(Boolean).join(' ');
}

export const CONFORME_REMINDER_TEXT = 'Reminder: signed conforme is still outstanding';

export function inquiryQuestionsText(input: { eventName: string; askedBy: string; questions: string[]; note: string; link: string; days: number; reminder: boolean }) {
  return [
    input.reminder
      ? `Reminder: PMCM is still waiting on a few details about ${input.eventName} before it can reply.`
      : `${input.askedBy} from PMCM needs a few details about ${input.eventName} before replying.`,
    input.questions.length ? `They asked for: ${input.questions.join('; ')}.` : '',
    input.note ? `Their note: "${input.note}"` : '',
    `Answer here within ${input.days} days, no account needed: ${input.link}`,
  ].filter(Boolean).join(' ');
}

export function inquiryAnsweredNotice(input: { clientName: string; eventName: string; fields: string[]; hasMessage: boolean }) {
  const answered = input.fields.length ? `answered your questions about ${input.eventName} (${input.fields.join(', ')})` : `replied to your questions about ${input.eventName}`;
  return `${input.clientName} ${answered}${input.hasMessage ? ' and left a message' : ''}. Review it in the PMCM inquiry log.`;
}
