import { Injectable } from '@nestjs/common';
import { PrismaService } from '@prism/kernel/database';
import type { PrismTransactionContext } from '@prism/kernel/shared-kernel';
import { paymentMethodLine, proposalPackage } from '@prism/types';
import type { ApprovedProposalPackage, ConformeCommercialSource } from '../../contracts/conforme-commercial-source.port';
import { readLivePaymentDetails } from '../billing/live-payment-details';

@Injectable()
export class ConformeCommercialSourceService implements ConformeCommercialSource {
  constructor(private readonly prisma: PrismaService) {}

  async approvedPackage(eventId: string, context?: PrismTransactionContext): Promise<ApprovedProposalPackage | null> {
    const db = context?.prisma ?? this.prisma;
    const version = await db.opsProposalVersion.findFirst({
      where: { eventId, status: 'issued' },
      orderBy: { versionNumber: 'desc' },
      select: { versionNumber: true, title: true, costEstimateId: true, alternativeCostEstimateId: true, approvedOption: true },
    });
    if (!version?.approvedOption) return null;
    const option = version.approvedOption === 'B' ? 'B' : 'A';
    const estimateId = option === 'B' && version.alternativeCostEstimateId ? version.alternativeCostEstimateId : version.costEstimateId;
    // QUERY_AUDIT_ALLOW_UNBOUNDED: the lines of one cost estimate.
    const lines = await db.opsCostEstimateLine.findMany({
      where: { estimateId },
      orderBy: [{ position: 'asc' }, { id: 'asc' }],
      select: { category: true, description: true, quantity: true, totalAmount: true },
    });
    return {
      versionNumber: version.versionNumber,
      title: version.title,
      option: version.alternativeCostEstimateId ? option : null,
      package: proposalPackage(lines.map((line) => ({ ...line, quantity: Number(line.quantity) }))),
    };
  }

  async payTo(context?: PrismTransactionContext) {
    const details = await readLivePaymentDetails(context?.prisma ?? this.prisma);
    return details.methods.map((method) => paymentMethodLine(method));
  }
}
