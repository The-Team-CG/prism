import { Injectable } from '@nestjs/common';
import { PrismaService } from '@prism/kernel/database';
import type { AiSmallJobsReadModel, QuoteAwaitingReply } from '../../contracts/ports/ai-small-jobs-read-model.port';

@Injectable()
export class AiSmallJobsReadModelsService implements AiSmallJobsReadModel {
  constructor(private readonly prisma: PrismaService) {}

  async findQuotesAwaitingReply(input: { dueBefore: Date; requestedBefore: Date; now: Date; limit: number }): Promise<QuoteAwaitingReply[]> {
    const requests = await this.prisma.opsSupplierQuoteRequest.findMany({
      where: { status: 'open', supplierId: { not: null }, createdAt: { lte: input.requestedBefore }, dueDate: { gt: input.now, lte: input.dueBefore } },
      select: { id: true, eventId: true, supplierName: true, category: true, dueDate: true },
      orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
      take: input.limit,
    });
    return requests.flatMap((request) => (request.dueDate
      ? [{ requestId: request.id, eventId: request.eventId, supplierName: request.supplierName, category: request.category, dueDate: request.dueDate }]
      : []));
  }

  async findFirstQuoteAt(requestId: string): Promise<Date | null> {
    const quote = await this.prisma.opsSupplierQuote.findFirst({ where: { requestId }, select: { createdAt: true }, orderBy: { createdAt: 'asc' } });
    return quote?.createdAt ?? null;
  }

  async findQuoteRequestSupplierEmail(requestId: string): Promise<string | null> {
    const request = await this.prisma.opsSupplierQuoteRequest.findUnique({ where: { id: requestId }, select: { supplier: { select: { email: true } } } });
    return request?.supplier?.email.trim() || null;
  }
}
