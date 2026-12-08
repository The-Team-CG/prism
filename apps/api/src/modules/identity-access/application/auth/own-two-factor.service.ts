import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { PrismOwnTwoFactorSetup, PrismVerifiedEventActor } from '@prism/types';
import { PrismaService } from '@prism/kernel/database';
import { AuditActionType, AuditCategory } from '@prism/kernel/event-core';
import { writeAudit } from '@prism/kernel/access-control';
import { AUTH_AUDIT, type AuthAuditPort } from '../../contracts/auth-audit.port';
import { ACCOUNT_PASSWORD_CONFIRMATION, type AccountPasswordConfirmation } from '../../contracts/account-password-confirmation.port';
import { TotpService } from './totp.service';
import { twoFactorRequired } from './two-factor-policy';
import { clearTwoFactorRecovery, issueBackupCodes } from './two-factor-recovery';

const SESSION_REVOKED = 'Session has been revoked or account access is no longer eligible';

@Injectable()
export class OwnTwoFactorService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(AUTH_AUDIT) private readonly authAudit: AuthAuditPort,
    @Inject(ACCOUNT_PASSWORD_CONFIRMATION) private readonly passwords: AccountPasswordConfirmation,
    private readonly totp: TotpService,
  ) {}

  async start(actor: PrismVerifiedEventActor, password: string): Promise<PrismOwnTwoFactorSetup> {
    await this.passwords.confirmPassword(actor.id, password);
    const user = await this.prisma.opsUser.findUnique({ where: { id: actor.id }, select: { twoFactorSecret: true, twoFactorPendingSecret: true, email: true } });
    if (!user) throw new UnauthorizedException(SESSION_REVOKED);
    if (user.twoFactorSecret) throw new ConflictException('Two-step sign-in is already on.');
    const waiting = user.twoFactorPendingSecret ? this.readable(user.twoFactorPendingSecret) : null;
    if (waiting) return { secret: waiting, otpauthUri: this.totp.otpauthUri(waiting, user.email) };
    const secret = this.totp.generateSecret();
    const saved = await this.prisma.opsUser.updateMany({
      where: { id: actor.id, sessionVersion: actor.sessionVersion, twoFactorSecret: null, twoFactorPendingSecret: user.twoFactorPendingSecret },
      data: { twoFactorPendingSecret: this.totp.encryptSecret(secret) },
    });
    if (saved.count !== 1) throw new ConflictException('Two-step sign-in changed meanwhile. Start again.');
    return { secret, otpauthUri: this.totp.otpauthUri(secret, user.email) };
  }

  async enable(actor: PrismVerifiedEventActor, code: string): Promise<{ backupCodes: string[] }> {
    const user = await this.prisma.opsUser.findUnique({ where: { id: actor.id }, select: { twoFactorSecret: true, twoFactorPendingSecret: true } });
    if (!user) throw new UnauthorizedException(SESSION_REVOKED);
    if (user.twoFactorSecret) throw new ConflictException('Two-step sign-in is already on.');
    if (!user.twoFactorPendingSecret) throw new BadRequestException('Start again: add the account to your app first.');
    const step = this.totp.acceptedStep(this.totp.decryptSecret(user.twoFactorPendingSecret), code);
    if (step === null) {
      throw new ForbiddenException('That code is not right. Enter the newest code your app shows.');
    }
    await this.prisma.$transaction(async (tx) => {
      const saved = await tx.opsUser.updateMany({
        where: { id: actor.id, sessionVersion: actor.sessionVersion, twoFactorSecret: null, twoFactorPendingSecret: user.twoFactorPendingSecret },
        data: { twoFactorSecret: user.twoFactorPendingSecret, twoFactorPendingSecret: null, twoFactorLastStep: step },
      });
      if (saved.count !== 1) throw new ConflictException('Two-step sign-in changed meanwhile. Start again.');
      await this.audit(tx, actor, 'Turned on two-step sign-in');
    });
    return { backupCodes: await issueBackupCodes(this.prisma, actor.id) };
  }

  async regenerateBackupCodes(actor: PrismVerifiedEventActor, password: string): Promise<{ backupCodes: string[] }> {
    await this.passwords.confirmPassword(actor.id, password);
    const user = await this.prisma.opsUser.findUnique({ where: { id: actor.id }, select: { twoFactorSecret: true } });
    if (!user) throw new UnauthorizedException(SESSION_REVOKED);
    if (!user.twoFactorSecret) throw new ConflictException('Turn on two-step sign-in first.');
    const backupCodes = await this.prisma.$transaction(async (tx) => {
      const codes = await issueBackupCodes(tx, actor.id);
      await this.audit(tx, actor, 'Made new two-step backup codes');
      return codes;
    });
    return { backupCodes };
  }

  async disable(actor: PrismVerifiedEventActor, password: string): Promise<void> {
    const account = await this.prisma.opsUser.findUnique({ where: { id: actor.id }, select: { role: true, twoFactorOptional: true } });
    if (!account) throw new UnauthorizedException(SESSION_REVOKED);
    if (twoFactorRequired(account)) throw new ForbiddenException('Two-step sign-in is required for PMCM staff.');
    await this.passwords.confirmPassword(actor.id, password);
    await this.prisma.$transaction(async (tx) => {
      const saved = await tx.opsUser.updateMany({
        where: { id: actor.id, sessionVersion: actor.sessionVersion },
        data: { twoFactorSecret: null, twoFactorPendingSecret: null },
      });
      if (saved.count !== 1) throw new UnauthorizedException(SESSION_REVOKED);
      await clearTwoFactorRecovery(tx, actor.id);
      await this.audit(tx, actor, 'Turned off two-step sign-in');
    });
  }

  private readable(encrypted: string): string | null {
    try {
      return this.totp.decryptSecret(encrypted);
    } catch {
      return null;
    }
  }

  private audit(tx: Prisma.TransactionClient, actor: PrismVerifiedEventActor, action: string) {
    return writeAudit(this.authAudit, undefined, actor.name, action, {
      actorRole: actor.role,
      actorEmail: actor.email,
      actionType: AuditActionType.Update,
      category: AuditCategory.Access,
      affectedType: 'account',
      affectedId: actor.id,
      affectedLabel: actor.email,
    }, { prisma: tx, correlationId: actor.id, actorId: actor.id });
  }
}
