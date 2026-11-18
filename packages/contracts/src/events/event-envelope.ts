import { z } from 'zod';

export const DomainEventEnvelopeSchema = z.object({
  eventId: z.string().uuid(),
  eventType: z.string().min(1),
  eventVersion: z.string().default('1.0'),
  occurredAt: z.string().datetime(),
  tenantId: z.string().uuid(),
  branchId: z.string().uuid().nullable().optional(),
  correlationId: z.string().min(1),
  actorId: z.string().uuid().nullable().optional(),
  payload: z.record(z.unknown()),
});

export type DomainEventEnvelope<T = Record<string, unknown>> = Omit<
  z.infer<typeof DomainEventEnvelopeSchema>,
  'payload'
> & {
  payload: T;
};

export const MEDISTOCK_EVENTS_EXCHANGE = 'medistock.events';
