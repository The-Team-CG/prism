import type { PrismAccountInvitationOutcome } from '@prism/types';

export const ACCOUNT_PROVISIONING = Symbol('ACCOUNT_PROVISIONING');
export const ACCOUNT_INVITATION_DELIVERY = Symbol('ACCOUNT_INVITATION_DELIVERY');

export const ACCOUNT_INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type InvitableAccountRole = 'client' | 'supplier' | 'pmcm-admin' | 'coordinator';

export type AccountInvitationSource = 'inquiry_acceptance' | 'supplier_application' | 'supplier_directory' | 'admin';

export interface AccountInvitationActor {
  id: string;
  name: string;
  role: string;
}

export interface ProvisionAccountInput {
  email: string;
  name: string;
  role: InvitableAccountRole;
  organization: string;
  source: AccountInvitationSource;
  sourceId: string | null;
  actor: AccountInvitationActor;
}

export interface AccountProvisioningPort {
  provision(input: ProvisionAccountInput): Promise<PrismAccountInvitationOutcome>;
}

export interface AccountInvitationDeliveryPort {
  deliver(input: { recipient: string; name: string; role: InvitableAccountRole; source: AccountInvitationSource; activationUrl: string }): Promise<void>;
}
