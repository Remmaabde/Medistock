import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Channel, ChannelModel } from 'amqplib';
import { DomainEventEnvelope } from '@medistock/contracts';
import { connectRabbitMq, subscribeDomainEvents } from '@medistock/messaging';
import { createServiceLogger } from '@medistock/observability';
import { PrismaService } from '../prisma/prisma.service';

function toAddisAbabaDate(iso: string): Date {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Addis_Ababa',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return new Date(`${formatter.format(new Date(iso))}T00:00:00.000Z`);
}

@Injectable()
export class ReportingConsumerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = createServiceLogger('reporting-service');
  private rabbit?: { connection: ChannelModel; channel: Channel };

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  async onModuleInit() {
    const url = this.config.get<string>('RABBITMQ_URL');
    if (!url) return;

    try {
      this.rabbit = await connectRabbitMq(url);
      await subscribeDomainEvents(
        this.rabbit.channel,
        'reporting-service.projections',
        ['#'],
        'reporting-service',
        (event) => this.projectEvent(event),
      );
      this.logger.info('Subscribed to RabbitMQ medistock.events (#)');
    } catch (err) {
      this.logger.warn(
        `RabbitMQ connection deferred: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  async onModuleDestroy() {
    await this.rabbit?.channel.close().catch(() => undefined);
    await this.rabbit?.connection.close().catch(() => undefined);
  }

  async projectEvent(event: DomainEventEnvelope) {
    const exists = await this.prisma.processedEvent.findUnique({
      where: { eventId: event.eventId },
    });
    if (exists) return;

    const summaryDate = toAddisAbabaDate(event.occurredAt);

    await this.prisma.withTenantRls(event.tenantId, async (tx) => {
      if (event.eventType === 'sales.order.completed' && event.branchId) {
        const subtotal = Number(event.payload.subtotalEtb ?? 0);
        const discount = Number(event.payload.discountEtb ?? 0);
        const tax = Number(event.payload.taxEtb ?? 0);
        const total = Number(event.payload.totalEtb ?? 0);
        const method = String(event.payload.paymentMethod ?? 'CASH');

        await tx.dailySalesSummary.upsert({
          where: {
            tenantId_branchId_summaryDate: {
              tenantId: event.tenantId,
              branchId: event.branchId,
              summaryDate,
            },
          },
          create: {
            tenantId: event.tenantId,
            branchId: event.branchId,
            summaryDate,
            orderCount: 1,
            grossSalesEtb: subtotal,
            discountEtb: discount,
            taxEtb: tax,
            netSalesEtb: total,
            cashTotalEtb: method === 'CASH' ? total : 0,
            telebirrEtb: method === 'TELEBIRR' ? total : 0,
            otherDigitalEtb: method !== 'CASH' && method !== 'TELEBIRR' ? total : 0,
          },
          update: {
            orderCount: { increment: 1 },
            grossSalesEtb: { increment: subtotal },
            discountEtb: { increment: discount },
            taxEtb: { increment: tax },
            netSalesEtb: { increment: total },
            cashTotalEtb: { increment: method === 'CASH' ? total : 0 },
            telebirrEtb: { increment: method === 'TELEBIRR' ? total : 0 },
            otherDigitalEtb: { increment: method !== 'CASH' && method !== 'TELEBIRR' ? total : 0 },
          },
        });
      } else if (event.eventType === 'sales.return.completed' && event.branchId) {
        const refund = Number(event.payload.refundTotalEtb ?? 0);
        await tx.dailySalesSummary.upsert({
          where: {
            tenantId_branchId_summaryDate: {
              tenantId: event.tenantId,
              branchId: event.branchId,
              summaryDate,
            },
          },
          create: {
            tenantId: event.tenantId,
            branchId: event.branchId,
            summaryDate,
            refundTotalEtb: refund,
          },
          update: {
            refundTotalEtb: { increment: refund },
          },
        });
      }

      await tx.auditTrailEntry.create({
        data: {
          eventId: event.eventId,
          tenantId: event.tenantId,
          branchId: event.branchId ?? null,
          eventType: event.eventType,
          correlationId: event.correlationId,
          summary: `${event.eventType} (${JSON.stringify(event.payload).slice(0, 140)})`,
          payload: event.payload as object,
          occurredAt: new Date(event.occurredAt),
        },
      });

      await tx.processedEvent.create({
        data: { eventId: event.eventId, eventType: event.eventType },
      });
    });
  }
}
