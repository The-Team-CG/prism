import { ForbiddenException, Injectable } from '@nestjs/common';
import type { ResolvedEventOpsActor } from '@prism/kernel/access-control';
import { PrismaService } from '@prism/kernel/database';
import { CoordinatorAssignmentStatus, INACTIVE_COORDINATOR_ASSIGNMENT_STATUSES, OpsUserRole } from '@prism/kernel/event-core';
import type { PrismApprovedClientAccount } from '@prism/types';
import type { AccountContactReadModel } from '../../contracts/ports/account-contact-read-model.port';

const accountSelect = { id: true, name: true, email: true } as const;
const NON_OCCUPYING_ASSIGNMENT_STATUSES = [...INACTIVE_COORDINATOR_ASSIGNMENT_STATUSES, CoordinatorAssignmentStatus.Declined];
/** Selected quote requests per event; a bound event has a handful, so the cap only guards against runaway rows. */
const MAX_SELECTED_SUPPLIER_CONTACTS = 200;

@Injectable()
export class AccountContactReadModelsService implements AccountContactReadModel {
  constructor(private readonly prisma: PrismaService) {}

  async findApprovedPmcmAdminEmails(): Promise<string[]> {
    const now = new Date();
    const admins = await this.prisma.opsUser.findMany({
      where: {
        role: OpsUserRole.PmcmAdmin,
        approvalStatus: 'approved',
        permanentLockout: false,
        OR: [{ lockedUntil: null }, { lockedUntil: { lte: now } }],
      },
      select: { email: true },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return admins.map(({ email }) => email);
  }

  async findActiveCoordinatorEmailsForEvent(eventId: string): Promise<string[]> {
    const assignments = await this.prisma.opsCoordinatorAssignment.findMany({
      where: { eventId, status: { notIn: NON_OCCUPYING_ASSIGNMENT_STATUSES } },
      select: { coordinator: { select: { email: true } } },
      orderBy: { id: 'asc' },
    });
    return assignments.flatMap(({ coordinator }) => (coordinator ? [coordinator.email] : []));
  }

  async findEventNotificationContact(eventId: string): Promise<{ eventName: string; clientEmail: string | null } | null> {
    const event = await this.prisma.opsEvent.findUnique({
      where: { id: eventId },
      select: { eventName: true, inquiry: { select: { email: true } } },
    });
    if (!event) return null;
    return { eventName: event.eventName, clientEmail: event.inquiry.email.trim() || null };
  }

  async findEventNames(eventIds: string[]): Promise<Record<string, string>> {
    const ids = [...new Set(eventIds)];
    if (!ids.length) return {};
    const events = await this.prisma.opsEvent.findMany({ where: { id: { in: ids } }, select: { id: true, eventName: true } });
    return Object.fromEntries(events.map((event) => [event.id, event.eventName]));
  }

  async findSelectedSupplierContacts(eventId: string): Promise<Array<{ supplierId: string; email: string | null }>> {
    const requests = await this.prisma.opsSupplierQuoteRequest.findMany({
      where: { eventId, status: 'selected' },
      select: { supplierId: true, supplier: { select: { email: true } } },
      orderBy: { id: 'asc' },
      take: MAX_SELECTED_SUPPLIER_CONTACTS,
    });
    return requests.flatMap(({ supplierId, supplier }) => (supplierId ? [{ supplierId, email: supplier?.email.trim() || null }] : []));
  }

  async findApprovedRoleByEmail(email: string): Promise<string | null> {
    const account = await this.prisma.opsUser.findFirst({
      where: { email: { equals: email.trim(), mode: 'insensitive' }, approvalStatus: 'approved' },
      select: { role: true },
    });
    return account?.role ?? null;
  }

  async findApprovedEmailByRole(role: string): Promise<string | null> {
    const account = await this.prisma.opsUser.findFirst({
      where: { role, approvalStatus: 'approved' },
      orderBy: { createdAt: 'asc' },
      select: { email: true },
    });
    return account?.email ?? null;
  }

  async findApprovedEmailByName(name: string): Promise<string | null> {
    const account = await this.prisma.opsUser.findFirst({
      where: { name, approvalStatus: 'approved' },
      select: { email: true },
    });
    return account?.email ?? null;
  }

  async searchApprovedClientAccounts(
    query: string,
    requester: ResolvedEventOpsActor,
    limit: number,
  ): Promise<PrismApprovedClientAccount[]> {
    this.requirePmcm(requester);
    const term = query.trim();
    if (!term) return [];

    const take = Number.isFinite(limit) ? Math.max(1, Math.min(Math.trunc(limit), 25)) : 25;
    return this.prisma.opsUser.findMany({
      where: {
        role: OpsUserRole.Client,
        approvalStatus: 'approved',
        OR: [
          { name: { contains: term, mode: 'insensitive' } },
          { email: { contains: term, mode: 'insensitive' } },
        ],
      },
      select: accountSelect,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      take,
    });
  }

  async getApprovedClientAccounts(
    userIds: string[],
    requester: ResolvedEventOpsActor,
  ): Promise<PrismApprovedClientAccount[]> {
    this.requirePmcm(requester);
    if (userIds.length === 0) return [];
    return this.prisma.opsUser.findMany({
      where: {
        id: { in: [...new Set(userIds)] },
        role: OpsUserRole.Client,
        approvalStatus: 'approved',
      },
      select: accountSelect,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
  }

  async isApprovedClientAccount(userId: string): Promise<boolean> {
    if (!userId.trim()) return false;
    const user = await this.prisma.opsUser.findFirst({
      where: { id: userId, role: OpsUserRole.Client, approvalStatus: 'approved' },
      select: { id: true },
    });
    return Boolean(user);
  }

  private requirePmcm(requester: ResolvedEventOpsActor): void {
    if (
      !requester?.verified
      || (requester.role !== OpsUserRole.PmcmAdmin && requester.role !== OpsUserRole.System)
    ) {
      throw new ForbiddenException('Only verified PMCM Admin or System actors can read Client accounts');
    }
  }
}
