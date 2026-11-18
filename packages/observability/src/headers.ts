import { randomUUID } from 'node:crypto';

export const CORRELATION_ID_HEADER = 'x-correlation-id';
export const IDEMPOTENCY_KEY_HEADER = 'idempotency-key';

export function resolveCorrelationId(incoming?: string | string[]): string {
  if (typeof incoming === 'string' && incoming.trim().length > 0) {
    return incoming.trim();
  }
  if (Array.isArray(incoming) && incoming[0] && incoming[0].trim().length > 0) {
    return incoming[0].trim();
  }
  return randomUUID();
}
