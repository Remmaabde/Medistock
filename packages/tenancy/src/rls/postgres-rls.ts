const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function assertValidUuid(value: string, label: string): string {
  if (!UUID_REGEX.test(value)) {
    throw new Error(`Invalid UUID provided for ${label}`);
  }
  return value;
}

export interface RlsSessionParams {
  tenantId: string;
  branchId?: string | null;
}

export function normalizeRlsParams(params: RlsSessionParams): {
  tenantId: string;
  branchId: string;
} {
  return {
    tenantId: assertValidUuid(params.tenantId, 'tenantId'),
    branchId: params.branchId ? assertValidUuid(params.branchId, 'branchId') : '',
  };
}
