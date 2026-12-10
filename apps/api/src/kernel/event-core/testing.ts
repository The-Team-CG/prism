import { PrismTransactionRunner } from '@prism/kernel/shared-kernel';
import type { CommandReceiptCreate, CommandReceiptKey, CommandReceiptRecord, CommandReceiptStore } from './ports/command-receipt.port';
import { WorkflowCommandService } from './services/workflow-command.service';

const receiptKey = (key: CommandReceiptKey) => [key.commandName, key.idempotencyKey, key.actorId, key.eventScope].join('\u0000');

export class InMemoryCommandReceiptStore implements CommandReceiptStore {
  private readonly pending = new Map<string, CommandReceiptCreate>();
  private readonly completed = new Map<string, CommandReceiptRecord>();

  async find(key: CommandReceiptKey): Promise<CommandReceiptRecord | null> {
    return this.completed.get(receiptKey(key)) ?? null;
  }

  async create(input: CommandReceiptCreate): Promise<{ id: string }> {
    const id = `cmd_receipt_${this.pending.size + 1}`;
    this.pending.set(id, input);
    return { id };
  }

  async complete(id: string, result: unknown): Promise<void> {
    const receipt = this.pending.get(id);
    if (!receipt) throw new Error(`Unknown command receipt ${id}`);
    this.completed.set(receiptKey(receipt), {
      ...receipt,
      id,
      eventId: receipt.eventId ?? null,
      payloadHash: receipt.payloadHash ?? null,
      result,
      completedAt: new Date(),
    });
  }
}

export function testWorkflowCommands(prisma: object): WorkflowCommandService {
  const transactions = new PrismTransactionRunner({ $transaction: (work: (transaction: object) => Promise<unknown>) => work(prisma) } as never);
  return new WorkflowCommandService(transactions, new InMemoryCommandReceiptStore());
}
