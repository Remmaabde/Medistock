import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OutboxRelayHandle } from '@medistock/messaging';
import { PrismaService } from './prisma/prisma.service';

@Injectable()
export class OutboxRelayService implements OnModuleInit, OnModuleDestroy {
  private handle?: OutboxRelayHandle;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit() {
    const rabbitUrl = this.config.get<string>('RABBITMQ_URL');
    if (!rabbitUrl || process.env.NODE_ENV === 'test') return;

    this.handle = new OutboxRelayHandle({
      serviceName: process.env.npm_package_name || 'medistock-service',
      rabbitUrl,
      pollAndPublish: async (publishFn) => {
        return this.prisma.$transaction(async (tx) => {
          const rows = await tx.$queryRaw<
            Array<{
              id: string;
              event_type: string;
              event_version: string;
              tenant_id: string;
              branch_id: string | null;
              correlation_id: string;
              payload: Record<string, unknown>;
              occurred_at: Date;
            }>
          >`
            SELECT id, event_type, event_version, tenant_id, branch_id, correlation_id, payload, occurred_at
            FROM outbox_events
            WHERE published_at IS NULL
            ORDER BY occurred_at ASC
            LIMIT 20
            FOR UPDATE SKIP LOCKED
          `;

          for (const row of rows) {
            const ok = publishFn({
              eventId: row.id,
              eventType: row.event_type,
              eventVersion: row.event_version,
              occurredAt: row.occurred_at.toISOString(),
              tenantId: row.tenant_id,
              branchId: row.branch_id,
              correlationId: row.correlation_id,
              payload: row.payload,
            });
            if (ok) {
              await tx.$executeRaw`UPDATE outbox_events SET published_at = NOW() WHERE id = ${row.id}::uuid`;
            }
          }
          return rows.length;
        });
      },
    });
    await this.handle.start();
  }

  async onModuleDestroy() {
    await this.handle?.stop();
  }
}
