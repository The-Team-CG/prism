import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import type { Prisma } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import connectionConfig = require('./db-connection-config.cjs');
import { retryOnSerializationConflict } from './serialization-retry';

export const toPrismaJson = (value: unknown): Prisma.InputJsonValue => value as Prisma.InputJsonValue;

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  readonly transactionOnce: PrismaClient['$transaction'];

  constructor() {
    const database = connectionConfig.selectDatabaseConnection({ purpose: 'runtime' });
    console.log(`Prisma connecting to ${database.target} via ${database.source}.`);

    const pool = new Pool({
      connectionString: database.connectionString,
      ssl: database.ssl,
      max: 5,
      idleTimeoutMillis: 300_000,
      connectionTimeoutMillis: 30_000,
    });

    const adapter = new PrismaPg(pool);
    super({ adapter });

    const transaction = this.$transaction.bind(this);
    this.transactionOnce = transaction;
    const withRetry = ((...args: Parameters<typeof transaction>) =>
      typeof args[0] === 'function' ? retryOnSerializationConflict(() => transaction(...args)) : transaction(...args)) as typeof transaction;
    Object.defineProperty(this, '$transaction', { value: withRetry });
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
