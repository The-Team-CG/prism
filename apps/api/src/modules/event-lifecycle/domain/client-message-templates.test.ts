import { describe, expect, it } from 'vitest';
import { inquiryAcceptedText, inquiryDeclinedText, inquiryReceivedText } from './client-message-templates';

describe('client inquiry messages', () => {
  it('names the event, points at the next step, and explains only the disclosable decline reasons', () => {
    expect(inquiryReceivedText('Gala')).toBe('We received your inquiry for Gala. PMCM will review it and reply by email.');
    expect(inquiryReceivedText('Gala', { hours: 24, link: 'https://x.test/e' })).toMatch(/for 24 hours, until PMCM reviews it: https:\/\/x\.test\/e$/);
    expect(inquiryAcceptedText('Gala', 'existing_account')).toContain('Sign in with your existing P.R.I.S.M account');
    expect(inquiryAcceptedText('Gala', null)).toContain('PMCM will send you a link');

    expect(inquiryDeclinedText('Gala', 'Date Unavailable')).toContain("We're not available on your requested date.");
    // Internal reasons are never disclosed.
    expect(inquiryDeclinedText('Gala', 'Budget too low')).not.toMatch(/budget/i);
    expect(inquiryDeclinedText('Gala').split('. ')[0]).toContain('Gala');
  });
});
