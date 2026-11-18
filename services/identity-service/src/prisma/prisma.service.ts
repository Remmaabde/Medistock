import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '../../generated/prisma';
import { assertValidUuid } from '@medistock/tenancy';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  /**
   * Executes a database transaction with PostgreSQL RLS session variables bound locally.
   */
  async withRlsContext<T>(
    params: { tenantId?: string; userId?: string },
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    const tenantId = params.tenantId ? assertValidUuid(params.tenantId, 'tenantId') : '';
    const userId = params.userId ? assertValidUuid(params.userId, 'userId') : '';

    return this.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_tenant_id', ${tenantId}, true), set_config('app.current_user_id', ${userId}, true)`;
      return fn(tx);
    });
  }
}
