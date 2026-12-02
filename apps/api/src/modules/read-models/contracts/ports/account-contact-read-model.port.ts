import type { ResolvedEventOpsActor } from '@prism/kernel/access-control';
import type { PrismApprovedClientAccount } from '@prism/types';

export const ACCOUNT_CONTACT_READ_MODEL = Symbol.for('prism.readModels.accountContact');

export interface AccountContactReadModel {
  findApprovedEmailByRole(role: string): Promise<string | null>;
  findApprovedEmailByName(name: string): Promise<string | null>;
  findApprovedRoleByEmail(email: string): Promise<string | null>;
  searchApprovedClientAccounts(query: string, requester: ResolvedEventOpsActor, limit: number): Promise<PrismApprovedClientAccount[]>;
  getApprovedClientAccounts(userIds: string[], requester: ResolvedEventOpsActor): Promise<PrismApprovedClientAccount[]>;
  isApprovedClientAccount(userId: string): Promise<boolean>;
  findApprovedPmcmAdminEmails(): Promise<string[]>;
  findActiveCoordinatorEmailsForEvent(eventId: string): Promise<string[]>;
  findEventNotificationContact(eventId: string): Promise<{ eventName: string; clientEmail: string | null } | null>;
  findEventNames(eventIds: string[]): Promise<Record<string, string>>;
  findSelectedSupplierContacts(eventId: string): Promise<Array<{ supplierId: string; email: string | null }>>;
}
