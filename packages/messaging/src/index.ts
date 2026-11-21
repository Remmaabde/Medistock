import amqp, { Channel, ChannelModel, ConsumeMessage } from 'amqplib';
import {
  DomainEventEnvelope,
  DomainEventEnvelopeSchema,
  MEDISTOCK_EVENTS_EXCHANGE,
} from '@medistock/contracts';
import { createServiceLogger } from '@medistock/observability';

export const MEDISTOCK_DLX_EXCHANGE = 'medistock.dlx';
export const MEDISTOCK_DLQ_QUEUE = 'medistock.dlq';

export interface RabbitConnection {
  connection: ChannelModel;
  channel: Channel;
}

export async function connectRabbitMq(url: string): Promise<RabbitConnection> {
  const connection = await amqp.connect(url);
  const channel = await connection.createChannel();

  await channel.assertExchange(MEDISTOCK_DLX_EXCHANGE, 'topic', { durable: true });
  await channel.assertQueue(MEDISTOCK_DLQ_QUEUE, { durable: true });
  await channel.bindQueue(MEDISTOCK_DLQ_QUEUE, MEDISTOCK_DLX_EXCHANGE, '#');
  await channel.assertExchange(MEDISTOCK_EVENTS_EXCHANGE, 'topic', { durable: true });

  return { connection, channel };
}

export function publishDomainEvent(channel: Channel, envelope: DomainEventEnvelope): boolean {
  const buffer = Buffer.from(JSON.stringify(envelope), 'utf8');
  return channel.publish(MEDISTOCK_EVENTS_EXCHANGE, envelope.eventType, buffer, {
    persistent: true,
    contentType: 'application/json',
    messageId: envelope.eventId,
    correlationId: envelope.correlationId,
    timestamp: Date.now(),
  });
}

export async function subscribeDomainEvents(
  channel: Channel,
  queueName: string,
  routingKeys: string[],
  serviceName: string,
  handler: (envelope: DomainEventEnvelope) => Promise<void>,
) {
  const logger = createServiceLogger(serviceName);

  await channel.assertQueue(queueName, {
    durable: true,
    arguments: {
      'x-dead-letter-exchange': MEDISTOCK_DLX_EXCHANGE,
    },
  });

  for (const key of routingKeys) {
    await channel.bindQueue(queueName, MEDISTOCK_EVENTS_EXCHANGE, key);
  }

  await channel.prefetch(10);

  await channel.consume(queueName, async (msg: ConsumeMessage | null) => {
    if (!msg) return;
    try {
      const parsed = JSON.parse(msg.content.toString('utf8'));
      const envelope = DomainEventEnvelopeSchema.parse(parsed) as DomainEventEnvelope;
      await handler(envelope);
      channel.ack(msg);
    } catch (err) {
      logger.error('Failed processing event; routing to DLQ', {
        meta: {
          queueName,
          routingKey: msg.fields.routingKey,
          error: err instanceof Error ? err.message : String(err),
        },
      });
      channel.nack(msg, false, false);
    }
  });
}

export interface OutboxRelayOptions {
  serviceName: string;
  rabbitUrl: string;
  intervalMs?: number;
  pollAndPublish: (publishFn: (envelope: DomainEventEnvelope) => boolean) => Promise<number>;
}

export class OutboxRelayHandle {
  private timer?: NodeJS.Timeout;
  private rabbit?: RabbitConnection;
  private running = false;
  private readonly logger;

  constructor(private readonly options: OutboxRelayOptions) {
    this.logger = createServiceLogger(options.serviceName);
  }

  async start() {
    try {
      this.rabbit = await connectRabbitMq(this.options.rabbitUrl);
      this.logger.info('Outbox relay connected to RabbitMQ');
    } catch (err) {
      this.logger.warn(
        `Outbox relay RabbitMQ deferred: ${err instanceof Error ? err.message : String(err)}`,
      );
      return;
    }

    this.timer = setInterval(() => {
      void this.tick();
    }, this.options.intervalMs ?? 2000);
  }

  private async tick() {
    if (this.running || !this.rabbit) return;
    this.running = true;
    try {
      await this.options.pollAndPublish((envelope) =>
        publishDomainEvent(this.rabbit!.channel, envelope),
      );
    } catch (err) {
      this.logger.error('Outbox poll tick failed', {
        meta: { error: err instanceof Error ? err.message : String(err) },
      });
    } finally {
      this.running = false;
    }
  }

  async stop() {
    if (this.timer) clearInterval(this.timer);
    await this.rabbit?.channel.close().catch(() => undefined);
    await this.rabbit?.connection.close().catch(() => undefined);
  }
}
