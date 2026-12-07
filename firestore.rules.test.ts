/**
 * AgriERP 360 — Firestore Security Rules Adversarial Test Suite (Phase 0 TDD)
 * Designed for verification against @firebase/rules-unit-testing when emulator is active.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collection: string;
  operation: 'create' | 'update' | 'delete' | 'get' | 'list';
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Farmer Create',
    collection: 'farmers',
    operation: 'create',
    payload: { id: 'F-999', fullName: 'Intruder', tenantId: 'agrosphere_industries' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified Email Admin Spoof',
    collection: 'purchase_orders',
    operation: 'create',
    payload: { id: 'PO-999', poNumber: 'PO-999', tenantId: 'agrosphere_industries' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Shadow Field Injection on Supplier',
    collection: 'suppliers',
    operation: 'create',
    payload: {
      id: 'SUP-999',
      supplierCode: 'SUP-999',
      name: 'Shadow Corp',
      isSuperVerified: true,
      tenantId: 'agrosphere_industries',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Path ID Poisoning',
    collection: 'materials',
    operation: 'create',
    payload: { id: 'bad/../../id', name: 'Poison', tenantId: 'agrosphere_industries' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Identity Spoofing on Purchase Order',
    collection: 'purchase_orders',
    operation: 'create',
    payload: { id: 'PO-888', createdBy: 'victim-uid', tenantId: 'agrosphere_industries' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Self-Assigned System Administrator Escalation',
    collection: 'users',
    operation: 'update',
    payload: { role: 'System Administrator', approvalLimit: 99999999 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Management Viewer Write Attempt',
    collection: 'sales_orders',
    operation: 'create',
    payload: { id: 'SO-777', soNumber: 'SO-777', tenantId: 'agrosphere_industries' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Backdated Client Timestamp Forgery',
    collection: 'invoices',
    operation: 'create',
    payload: { id: 'INV-999', createdAt: '2020-01-01T00:00:00Z', tenantId: 'agrosphere_industries' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Terminal State Bypass on Completed Production Order',
    collection: 'production_orders',
    operation: 'update',
    payload: { status: 'In Progress' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Audit Log Modification / Deletion',
    collection: 'audit_logs',
    operation: 'delete',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Cross-User PII Read',
    collection: 'users/other-user-uid/private',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Unscoped Blanket List Query',
    collection: 'farmers',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
  },
];
