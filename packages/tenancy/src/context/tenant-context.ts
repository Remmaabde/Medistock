import { AsyncLocalStorage } from 'node:async_hooks';

export interface TenantContext {
  tenantId: string;
  userId: string;
  activeBranchId?: string | null;
  allowedBranchIds: string[];
  hasAllBranchAccess: boolean;
  role: string;
  permissions: string[];
  correlationId: string;
}

const storage = new AsyncLocalStorage<TenantContext>();

export function runWithTenantContext<T>(ctx: TenantContext, fn: () => T): T {
  return storage.run(ctx, fn);
}

export function getTenantContext(): TenantContext | undefined {
  return storage.getStore();
}

export function requireTenantContext(): TenantContext {
  const ctx = storage.getStore();
  if (!ctx) {
    throw new Error('TenantContext is missing from the current execution scope');
  }
  return ctx;
}
