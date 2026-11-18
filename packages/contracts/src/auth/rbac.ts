export const SYSTEM_ROLES = [
  'ORG_OWNER',
  'BRANCH_MANAGER',
  'PHARMACIST',
  'PHARMACY_TECHNICIAN',
  'CASHIER',
  'ACCOUNTANT',
] as const;
export type SystemRole = (typeof SYSTEM_ROLES)[number];

export const PERMISSIONS = {
  ORG_MANAGE: 'org:manage',
  BRANCH_READ: 'branch:read',
  BRANCH_MANAGE: 'branch:manage',
  USER_READ: 'user:read',
  USER_INVITE: 'user:invite',
  USER_MANAGE: 'user:manage',
  CATALOG_READ: 'catalog:read',
  CATALOG_WRITE: 'catalog:write',
  INVENTORY_READ: 'inventory:read',
  INVENTORY_ADJUST: 'inventory:adjust',
  INVENTORY_RECALL: 'inventory:recall',
  PROCUREMENT_READ: 'procurement:read',
  PROCUREMENT_CREATE_PO: 'procurement:create_po',
  PROCUREMENT_RECEIVE_GRN: 'procurement:receive_grn',
  POS_SELL: 'pos:sell',
  POS_RETURN: 'pos:return',
  POS_DISCOUNT: 'pos:discount',
  REPORT_READ: 'report:read',
  AUDIT_READ: 'audit:read',
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];
