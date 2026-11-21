import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ChannelModel, Channel } from 'amqplib';
import { DomainEventEnvelope } from '@medistock/contracts';
import { connectRabbitMq, subscribeDomainEvents } from '@medistock/messaging';
import { createServiceLogger } from '@medistock/observability';
import { PrismaService } from '../prisma/prisma.service';
import { ChannelDispatcherService } from '../dispatch/channel-dispatcher.service';

@Injectable()
export class EventsConsumerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = createServiceLogger('notification-service');
  private rabbit?: { connection: ChannelModel; channel: Channel };

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly dispatcher: ChannelDispatcherService,
  ) {}

  async onModuleInit() {
    const url = this.config.get<string>('RABBITMQ_URL');
    if (!url) return;

    try {
      this.rabbit = await connectRabbitMq(url);
      await subscribeDomainEvents(
        this.rabbit.channel,
        'notification-service.events',
        [
          'inventory.batch.recalled',
          'inventory.batch.received',
          'procurement.grn.posted',
          'sales.order.completed',
          'identity.employee.invited',
        ],
        'notification-service',
        (event) => this.handleEvent(event),
      );
      this.logger.info('Subscribed to RabbitMQ medistock.events');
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

  async handleEvent(event: DomainEventEnvelope) {
    const already = await this.prisma.processedEvent.findUnique({
      where: { eventId: event.eventId },
    });
    if (already) return;

    let category = 'SYSTEM';
    let severity = 'INFO';
    let title = event.eventType;
    let message = 'Event received';

    if (event.eventType === 'inventory.batch.recalled') {
      category = 'RECALL';
      severity = 'CRITICAL';
      title = `URGENT RECALL: Batch ${String(event.payload.batchNumber ?? '')}`;
      message = `Quarantined ${String(event.payload.affectedBatchCount ?? 0)} batch(es) (${String(event.payload.totalQuarantinedQty ?? 0)} units).`;
    } else if (event.eventType === 'sales.order.completed') {
      category = 'SALE';
      severity = 'INFO';
      const receipt = String(event.payload.receiptNumber ?? '');
      const total = String(event.payload.totalEtb ?? 0);
      const method = String(event.payload.paymentMethod ?? '');
      title = `POS Sale ${receipt}`;
      message = `Completed sale for ETB ${total} via ${method}.`;
      if (typeof event.payload.customerPhone === 'string' && event.payload.customerPhone.trim()) {
        await this.dispatcher.sendEthiopianSms({
          tenantId: event.tenantId,
          to: event.payload.customerPhone.trim(),
          message: `MediStock Pharmacy Receipt ${receipt}: Paid ETB ${total} via ${method}. Thank you & get well soon!`,
        });
      }
    } else if (event.eventType === 'procurement.grn.posted') {
      category = 'PROCUREMENT';
      severity = 'INFO';
      title = `Goods Received ${String(event.payload.grnNumber ?? '')}`;
      message = `Posted supplier delivery totaling ETB ${String(event.payload.totalCostEtb ?? 0)}.`;
    } else if (event.eventType === 'identity.employee.invited') {
      category = 'SYSTEM';
      title = `Staff Added: ${String(event.payload.fullName ?? '')}`;
      message = `Assigned role ${String(event.payload.role ?? '')}`;
      if (typeof event.payload.email === 'string') {
        await this.dispatcher.sendEmail({
          tenantId: event.tenantId,
          to: event.payload.email,
          subject: 'Welcome to MediStock Pharmacy',
          text: `Hello ${String(event.payload.fullName ?? '')}, you have been added to MediStock with role ${String(event.payload.role ?? '')}.`,
        });
      }
    }

    await this.prisma.withTenantRls(event.tenantId, async (tx) => {
      await tx.notification.create({
        data: {
          tenantId: event.tenantId,
          branchId: event.branchId ?? null,
          category,
          severity,
          title,
          message,
          metadata: event.payload as object,
        },
      });
      await tx.processedEvent.create({
        data: { eventId: event.eventId, eventType: event.eventType },
      });
    });
  }
}
