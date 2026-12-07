# AgriERP 360 — Security Specification & Threat Model (Phase 0 TDD)

## 1. Data Invariants
1. **Tenant Isolation & Identity Integrity**: Every operational record must declare `tenantId == "agrosphere_industries"`, `createdBy == request.auth.uid` on creation, and preserve immutable `createdBy` and `createdAt` across all updates.
2. **Server Timestamp Enforcement**: `createdAt` (on create) and `updatedAt` (on create & update) must strictly equal `request.time`.
3. **RBAC Enforcement & Read-Only Viewer**: `Management Viewer` accounts are strictly blocked from creating, updating, or deleting operational records. Only `System Administrator` (or verified bootstrap admin) can delete records, alter user roles/approval limits, or override terminal states (`Completed`, `Cancelled`, `Rejected`).
4. **PII Isolation**: User contact PII (`email`, `phone`, `address`) is isolated into `/users/{userId}/private/{docId}` readable only by the owner or `System Administrator`.
5. **Immutable Audit Trail**: `/audit_logs/{logId}` is append-only; updates and deletes are unconditionally denied.
6. **Workflow & Terminal State Locking**: Once a Purchase Order, Sales Order, Quality Inspection, Production Order, or Invoice reaches a terminal status (`Completed`, `Cancelled`, `Paid`), non-admin updates are blocked.
7. **Anti-Shadow-Field & Size Bounds**: Every `isValid[Entity]()` helper enforces `keys().hasAll(...)` and `keys().hasOnly(...)` along with explicit `.size()` bounds on all strings and lists.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Write**: Creating a `/farmers/F-999` record without `request.auth`. Expected: `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: Writing `/purchase_orders/PO-999` with `email == admin` but `email_verified == false`. Expected: `PERMISSION_DENIED`.
3. **Shadow Field Injection**: Creating `/suppliers/SUP-999` with an extra undeclared field `isSuperVerified: true`. Expected: `PERMISSION_DENIED`.
4. **ID Poisoning**: Creating `/materials/` with a 500-char ID or invalid characters `../../etc/passwd`. Expected: `PERMISSION_DENIED`.
5. **Identity Spoofing**: Creating `/purchase_orders/PO-888` with `createdBy: "someone-else-uid"`. Expected: `PERMISSION_DENIED`.
6. **Role Self-Escalation**: Non-admin user updating `/users/{ownUid}` to set `role: "System Administrator"` or `approvalLimit: 99999999`. Expected: `PERMISSION_DENIED`.
7. **Read-Only Viewer Write**: User with `role: "Management Viewer"` attempting to create `/sales_orders/SO-777`. Expected: `PERMISSION_DENIED`.
8. **Client Timestamp Forgery**: Creating `/invoices/INV-999` with a backdated `createdAt` instead of `request.time`. Expected: `PERMISSION_DENIED`.
9. **Terminal State Bypass**: Non-admin updating a `Completed` `/production_orders/PROD-001` back to `In Progress`. Expected: `PERMISSION_DENIED`.
10. **Audit Log Tampering**: Updating or deleting `/audit_logs/LOG-001`. Expected: `PERMISSION_DENIED`.
11. **PII Cross-User Read**: User A attempting `get` on `/users/userB/private/contact`. Expected: `PERMISSION_DENIED`.
12. **Blanket List Query Scraping**: Listing `/farmers` without `where("tenantId", "==", "agrosphere_industries")` or listing `/users` for other UIDs. Expected: `PERMISSION_DENIED`.
