
export type InquiryMatchBasis = 'organization' | 'email';

const HIGH_FIT_CLIENT_TYPES = new Set(['corporate', 'government']);

export function inquiryOrganizationKey(companyName: string | null | undefined): string | null {
  const key = (companyName ?? '').trim().toLocaleLowerCase('en-US').replace(/[^\p{L}\p{N}]+/gu, '');
  return key || null;
}

export function isDeterministicHighFitInquiry(
  input: { clientType: string; companyName?: string | null; eventDate: Date },
  now: Date,
): boolean {
  return (
    HIGH_FIT_CLIENT_TYPES.has(input.clientType.trim().toLowerCase()) &&
    Boolean(input.companyName?.trim()) &&
    input.eventDate.getTime() > now.getTime()
  );
}

export function resolveInquiryMergeBasis(
  source: { organizationKey: string | null; normalizedEmail: string },
  target: { organizationKey: string | null; normalizedEmail: string },
): InquiryMatchBasis | null {
  if (source.organizationKey && source.organizationKey === target.organizationKey) return 'organization';
  if (source.normalizedEmail && source.normalizedEmail === target.normalizedEmail) return 'email';
  return null;
}
