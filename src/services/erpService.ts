import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Account,
  AppNotification,
  AuditLog,
  BaseEntity,
  BillOfMaterials,
  Customer,
  Delivery,
  Forecast,
  GoodsReceipt,
  InventoryBalance,
  InventoryBatch,
  Invoice,
  Material,
  Payment,
  ProductionOrder,
  PurchaseOrder,
  PurchaseRequisition,
  QualityInspection,
  Quotation,
  SalesOrder,
  StorageBin,
  Warehouse,
} from '../types/erp';
import { generateDocId, nowIso, todayIso } from '../utils/formatters';
import { auth, db, handleFirestoreError, OperationType, TENANT_ID } from './firebase';
import {
  localCreateEntity,
  localDeleteEntity,
  localRunWriteBatch,
  localUpdateEntity,
  subscribeLocalCollection,
} from './localWorkspaceStore';

export interface ActorContext {
  uid: string;
  displayName: string;
  role: string;
}

function getActor(actor?: ActorContext): ActorContext {
  return (
    actor || {
      uid: auth.currentUser?.uid || 'system',
      displayName: auth.currentUser?.displayName || 'System User',
      role: 'System Administrator',
    }
  );
}

export function subscribeTenantCollection<T extends { id: string }>(
  collectionName: string,
  onData: (items: T[]) => void,
  onError?: (err: unknown) => void
): () => void {
  if (!auth.currentUser) {
    return subscribeLocalCollection<T>(collectionName, onData);
  }
  const q = query(collection(db, collectionName), where('tenantId', '==', TENANT_ID));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({ ...(d.data() as T), id: d.id }));
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, collectionName);
    }
  );
}

export async function createEntity<T extends BaseEntity>(
  collectionName: string,
  data: Omit<T, 'tenantId' | 'createdBy' | 'createdAt' | 'updatedAt'> & { id?: string },
  actor?: ActorContext,
  auditSummary?: { module: string; action: string; entityType: string; summary: string }
): Promise<string> {
  const act = getActor(actor);
  const id = data.id || generateDocId(collectionName.slice(0, 3).toUpperCase());
  const isCloud = Boolean(auth.currentUser);
  const payload = {
    ...data,
    id,
    tenantId: TENANT_ID,
    createdBy: auth.currentUser?.uid || act.uid,
    createdAt: isCloud ? serverTimestamp() : nowIso(),
    updatedAt: isCloud ? serverTimestamp() : nowIso(),
  };

  try {
    if (isCloud) {
      await setDoc(doc(db, collectionName, id), payload);
    } else {
      localCreateEntity(collectionName, id, payload as Record<string, unknown>);
    }
    if (auditSummary) {
      await logAuditEvent(
        auditSummary.module,
        auditSummary.action,
        auditSummary.entityType,
        id,
        auditSummary.summary,
        act
      );
    }
    return id;
  } catch (error) {
    if (isCloud) {
      handleFirestoreError(error, OperationType.CREATE, `${collectionName}/${id}`);
    }
    throw error;
  }
}

export async function updateEntity(
  collectionName: string,
  id: string,
  updates: Record<string, unknown>,
  actor?: ActorContext,
  auditSummary?: { module: string; action: string; entityType: string; summary: string }
): Promise<void> {
  const act = getActor(actor);
  const isCloud = Boolean(auth.currentUser);
  const cleanUpdates: Record<string, unknown> = { ...updates };
  delete cleanUpdates.id;
  delete cleanUpdates.tenantId;
  delete cleanUpdates.createdBy;
  delete cleanUpdates.createdAt;
  cleanUpdates.updatedAt = isCloud ? serverTimestamp() : nowIso();

  try {
    if (isCloud) {
      await updateDoc(doc(db, collectionName, id), cleanUpdates);
    } else {
      localUpdateEntity(collectionName, id, cleanUpdates);
    }
    if (auditSummary) {
      await logAuditEvent(
        auditSummary.module,
        auditSummary.action,
        auditSummary.entityType,
        id,
        auditSummary.summary,
        act
      );
    }
  } catch (error) {
    if (isCloud) {
      handleFirestoreError(error, OperationType.UPDATE, `${collectionName}/${id}`);
    }
    throw error;
  }
}

export async function deleteEntity(
  collectionName: string,
  id: string,
  actor?: ActorContext,
  auditSummary?: { module: string; entityType: string; summary: string }
): Promise<void> {
  const act = getActor(actor);
  const isCloud = Boolean(auth.currentUser);
  try {
    if (isCloud) {
      await deleteDoc(doc(db, collectionName, id));
    } else {
      localDeleteEntity(collectionName, id);
    }
    if (auditSummary) {
      await logAuditEvent(
        auditSummary.module,
        'DELETE',
        auditSummary.entityType,
        id,
        auditSummary.summary,
        act
      );
    }
  } catch (error) {
    if (isCloud) {
      handleFirestoreError(error, OperationType.DELETE, `${collectionName}/${id}`);
    }
    throw error;
  }
}

export async function logAuditEvent(
  module: string,
  action: string,
  entityType: string,
  entityId: string,
  summary: string,
  actor?: ActorContext
): Promise<void> {
  const act = getActor(actor);
  const isCloud = Boolean(auth.currentUser);
  const actorUid = auth.currentUser?.uid || act.uid;
  const id = generateDocId('AUD');
  const entry: Omit<AuditLog, 'createdAt' | 'updatedAt'> & { createdAt: unknown; updatedAt: unknown } = {
    id,
    module,
    action,
    entityType,
    entityId,
    summary: summary.slice(0, 300),
    actorUid,
    actorName: act.displayName.slice(0, 120),
    actorRole: act.role.slice(0, 64),
    timestampIso: nowIso(),
    tenantId: TENANT_ID,
    createdBy: actorUid,
    createdAt: isCloud ? serverTimestamp() : nowIso(),
    updatedAt: isCloud ? serverTimestamp() : nowIso(),
  };
  try {
    if (isCloud) {
      await setDoc(doc(db, 'audit_logs', id), entry);
    } else {
      localCreateEntity('audit_logs', id, entry as Record<string, unknown>);
    }
  } catch (error) {
    if (isCloud) {
      handleFirestoreError(error, OperationType.CREATE, `audit_logs/${id}`);
    }
    throw error;
  }
}

export async function createNotification(
  title: string,
  message: string,
  category: string,
  severity: 'Info' | 'Warning' | 'Critical',
  moduleCode: string,
  referenceId: string,
  actor?: ActorContext
): Promise<void> {
  const act = getActor(actor);
  const isCloud = Boolean(auth.currentUser);
  const creatorUid = auth.currentUser?.uid || act.uid;
  const id = generateDocId('NTF');
  const entry: Omit<AppNotification, 'createdAt' | 'updatedAt'> & { createdAt: unknown; updatedAt: unknown } = {
    id,
    title: title.slice(0, 120),
    message: message.slice(0, 300),
    category: category.slice(0, 48),
    severity,
    moduleCode,
    referenceId,
    read: false,
    timestampIso: nowIso(),
    tenantId: TENANT_ID,
    createdBy: creatorUid,
    createdAt: isCloud ? serverTimestamp() : nowIso(),
    updatedAt: isCloud ? serverTimestamp() : nowIso(),
  };
  try {
    if (isCloud) {
      await setDoc(doc(db, 'notifications', id), entry);
    } else {
      localCreateEntity('notifications', id, entry as Record<string, unknown>);
    }
  } catch (error) {
    if (isCloud) {
      handleFirestoreError(error, OperationType.CREATE, `notifications/${id}`);
    }
    throw error;
  }
}

export function calculateAvailableStock(inv: {
  openingStock: number;
  goodsReceived: number;
  transfersIn: number;
  goodsIssued: number;
  transfersOut: number;
  adjustmentQty: number;
}): number {
  return Number(
    (
      inv.openingStock +
      inv.goodsReceived +
      inv.transfersIn -
      inv.goodsIssued -
      inv.transfersOut +
      inv.adjustmentQty
    ).toFixed(2)
  );
}

// =========================================================================
// WORKFLOW 1: Procurement (PR -> RFQ -> PO -> Approval)
// =========================================================================

export const PO_APPROVAL_THRESHOLD_INR = 500000;

export async function createPurchaseOrderWithRules(
  poInput: Omit<
    PurchaseOrder,
    'id' | 'requiresApproval' | 'approvedBy' | 'status' | 'tenantId' | 'createdBy' | 'createdAt' | 'updatedAt'
  >,
  actor: ActorContext
): Promise<string> {
  const requiresApproval = poInput.totalAmountInr > PO_APPROVAL_THRESHOLD_INR;
  const status: PurchaseOrder['status'] = requiresApproval ? 'Pending' : 'Approved';
  const approvedBy = requiresApproval ? '' : actor.displayName;
  const id = generateDocId('PO');

  await createEntity<PurchaseOrder>(
    'purchase_orders',
    {
      ...poInput,
      id,
      requiresApproval,
      approvedBy,
      status,
    },
    actor,
    {
      module: 'Procurement',
      action: 'CREATE_PO',
      entityType: 'PurchaseOrder',
      summary: `Created ${poInput.poNumber} for ${poInput.materialName} (${poInput.quantity} ${poInput.unit}) — ₹${poInput.totalAmountInr.toLocaleString('en-IN')} [${status}]`,
    }
  );

  if (requiresApproval) {
    await createNotification(
      `Approval Required: ${poInput.poNumber}`,
      `Purchase Order for ${poInput.supplierName} worth ₹${poInput.totalAmountInr.toLocaleString('en-IN')} exceeds ₹5,00,000 limit.`,
      'Pending Approval',
      'Warning',
      'AG05',
      id,
      actor
    );
  }

  return id;
}

export async function awardQuotationToPo(
  quotation: Quotation,
  pr: PurchaseRequisition | undefined,
  warehouseId: string,
  actor: ActorContext
): Promise<string> {
  const subtotal = quotation.quantity * quotation.quotedUnitPriceInr;
  const gstAmountInr = Number(((subtotal * quotation.gstPercent) / 100).toFixed(2));
  const totalAmountInr = Number((subtotal + gstAmountInr).toFixed(2));
  const expectedDate = new Date(Date.now() + quotation.deliveryDays * 86400000)
    .toISOString()
    .slice(0, 10);

  await updateEntity(
    'quotations',
    quotation.id,
    { status: 'Approved' },
    actor,
    {
      module: 'Procurement',
      action: 'AWARD_RFQ',
      entityType: 'Quotation',
      summary: `Awarded RFQ ${quotation.rfqNumber} to ${quotation.supplierName}`,
    }
  );

  if (pr) {
    await updateEntity('purchase_requisitions', pr.id, { status: 'Completed' }, actor);
  }

  return createPurchaseOrderWithRules(
    {
      poNumber: `PO-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
      prNumber: quotation.prNumber,
      sourceType: 'Supplier',
      supplierId: quotation.supplierId,
      supplierName: quotation.supplierName,
      materialId: quotation.materialId,
      materialName: quotation.materialName,
      category: pr?.category || 'Agricultural Commodity',
      quantity: quotation.quantity,
      unit: quotation.unit,
      unitPriceInr: quotation.quotedUnitPriceInr,
      qualityGrade: quotation.qualityGrade,
      moisturePercent: quotation.moisturePercent,
      gstPercent: quotation.gstPercent,
      gstAmountInr,
      totalAmountInr,
      orderDate: todayIso(),
      expectedDeliveryDate: expectedDate,
      warehouseId,
    },
    actor
  );
}

// =========================================================================
// WORKFLOW 2: Goods Receipt -> Auto-Create Quality Inspection
// =========================================================================

export async function recordGoodsReceiptWorkflow(
  params: {
    po: PurchaseOrder;
    warehouse: Warehouse;
    bin?: StorageBin;
    receivedQty: number;
    batchNumber: string;
    expiryDate: string;
    moisturePercent: number;
  },
  actor: ActorContext
): Promise<{ grnId: string; qiId: string }> {
  const grnId = generateDocId('GRN');
  const qiId = generateDocId('QI');
  const grnNumber = `GRN-${Math.floor(10000 + Math.random() * 89999)}`;
  const inspectionNo = `QI-${Math.floor(10000 + Math.random() * 89999)}`;

  await createEntity<GoodsReceipt>(
    'goods_receipts',
    {
      id: grnId,
      grnNumber,
      poId: params.po.id,
      poNumber: params.po.poNumber,
      supplierName: params.po.supplierName,
      materialId: params.po.materialId,
      materialName: params.po.materialName,
      warehouseId: params.warehouse.id,
      warehouseName: params.warehouse.name,
      binId: params.bin?.id || '',
      receivedQty: params.receivedQty,
      unit: params.po.unit,
      batchNumber: params.batchNumber,
      expiryDate: params.expiryDate,
      moisturePercent: params.moisturePercent,
      qualityStatus: 'Pending',
      status: 'Pending',
      receivedDate: todayIso(),
    },
    actor,
    {
      module: 'Procurement',
      action: 'GOODS_RECEIPT',
      entityType: 'GoodsReceipt',
      summary: `Recorded ${grnNumber} against ${params.po.poNumber} for ${params.receivedQty} ${params.po.unit} (Batch ${params.batchNumber}). Sent to QMS.`,
    }
  );

  await createEntity<QualityInspection>(
    'quality_inspections',
    {
      id: qiId,
      inspectionNo,
      sourceType: 'Goods Receipt',
      referenceId: grnId,
      referenceNo: grnNumber,
      batchNumber: params.batchNumber,
      materialId: params.po.materialId,
      materialName: params.po.materialName,
      supplierOrFarmerName: params.po.supplierName,
      sampleSizeKg: Number(Math.max(1, params.receivedQty * 0.02).toFixed(2)),
      moisturePercent: params.moisturePercent,
      foreignMatterPercent: 0.5,
      weightVerified: true,
      gradeAssigned: 'Grade A',
      ncrRequired: false,
      capaNotes: 'Awaiting laboratory inspection sign-off.',
      certificateNo: `COA-${inspectionNo}`,
      inspectorName: actor.displayName,
      inspectionDate: todayIso(),
      status: 'Pending',
    },
    actor
  );

  return { grnId, qiId };
}

// =========================================================================
// WORKFLOW 3: Quality Inspection Decision -> Update GRN + Stock + Warehouse + AP Invoice
// =========================================================================

export async function submitQualityDecisionWorkflow(
  params: {
    inspection: QualityInspection;
    decision: 'Approved' | 'Rejected';
    moisturePercent: number;
    foreignMatterPercent: number;
    weightVerified: boolean;
    gradeAssigned: QualityInspection['gradeAssigned'];
    capaNotes: string;
    grn?: GoodsReceipt;
    po?: PurchaseOrder;
    material?: Material;
    warehouse?: Warehouse;
    existingInventory?: InventoryBalance;
    bin?: StorageBin;
  },
  actor: ActorContext
): Promise<void> {
  const { inspection, decision, grn, po, material, warehouse, existingInventory, bin } = params;

  await updateEntity(
    'quality_inspections',
    inspection.id,
    {
      moisturePercent: params.moisturePercent,
      foreignMatterPercent: params.foreignMatterPercent,
      weightVerified: params.weightVerified,
      gradeAssigned: decision === 'Rejected' ? 'Rejected' : params.gradeAssigned,
      ncrRequired: decision === 'Rejected',
      capaNotes: params.capaNotes,
      inspectorName: actor.displayName,
      status: decision,
    },
    actor,
    {
      module: 'Quality Management',
      action: decision === 'Approved' ? 'QI_APPROVE' : 'QI_REJECT',
      entityType: 'QualityInspection',
      summary: `${inspection.inspectionNo} (${inspection.batchNumber}) ${decision}. Moisture: ${params.moisturePercent}%, FM: ${params.foreignMatterPercent}%`,
    }
  );

  if (grn && grn.status !== 'Rejected') {
    await updateEntity(
      'goods_receipts',
      grn.id,
      {
        qualityStatus: decision,
        status: decision === 'Approved' ? 'Completed' : 'Rejected',
      },
      actor
    );
  }

  if (decision === 'Rejected') {
    await createNotification(
      `Quality Rejection: ${inspection.materialName}`,
      `Batch ${inspection.batchNumber} (${inspection.inspectionNo}) rejected in lab QMS. Quarantined from available stock.`,
      'Quality Rejection',
      'Critical',
      'AG09',
      inspection.id,
      actor
    );
    return;
  }

  // Approved: Move stock into available Inventory, Batch, Warehouse, and AP Invoice
  if (grn && warehouse) {
    const qty = grn.receivedQty;
    const unitCost = po?.unitPriceInr || material?.standardPriceInr || 2200;

    if (existingInventory) {
      const newReceived = existingInventory.goodsReceived + qty;
      const newAvail = calculateAvailableStock({
        ...existingInventory,
        goodsReceived: newReceived,
      });
      await updateEntity(
        'inventory',
        existingInventory.id,
        {
          goodsReceived: newReceived,
          availableStock: newAvail,
          valuationInr: Number((newAvail * existingInventory.unitCostInr).toFixed(2)),
          lastMovementDate: todayIso(),
        },
        actor
      );
    } else {
      const invId = generateDocId('INV');
      await createEntity<InventoryBalance>(
        'inventory',
        {
          id: invId,
          materialId: grn.materialId,
          materialCode: material?.materialCode || `MAT-${grn.materialId.slice(0, 5)}`,
          materialName: grn.materialName,
          category: material?.category || 'Agricultural Commodity',
          warehouseId: warehouse.id,
          warehouseName: warehouse.name,
          unit: grn.unit,
          openingStock: 0,
          goodsReceived: qty,
          transfersIn: 0,
          goodsIssued: 0,
          transfersOut: 0,
          adjustmentQty: 0,
          availableStock: qty,
          unitCostInr: unitCost,
          valuationInr: Number((qty * unitCost).toFixed(2)),
          reorderLevel: material?.reorderLevel || 50,
          safetyStock: material?.safetyStock || 20,
          abcClass: material?.abcClass || 'B',
          fsnClass: material?.fsnClass || 'F',
          turnoverRatio: 4.2,
          lastMovementDate: todayIso(),
        },
        actor
      );
    }

    // Create Inventory Batch
    const batchId = generateDocId('BAT');
    await createEntity<InventoryBatch>(
      'inventory_batches',
      {
        id: batchId,
        batchNumber: grn.batchNumber,
        lotNumber: `LOT-${grn.grnNumber}`,
        materialId: grn.materialId,
        materialName: grn.materialName,
        warehouseId: warehouse.id,
        warehouseName: warehouse.name,
        binCode: bin?.binCode || 'BIN-GEN-01',
        quantity: qty,
        unit: grn.unit,
        receivedDate: grn.receivedDate,
        expiryDate: grn.expiryDate,
        temperatureC: warehouse.temperatureC,
        moisturePercent: params.moisturePercent,
        qualityGrade: params.gradeAssigned,
        qualityStatus: 'Approved',
        status: 'Active',
      },
      actor
    );

    // Update Warehouse capacity (convert QTL/KG rough MT estimate)
    const mtAdded = grn.unit === 'MT' ? qty : grn.unit === 'QTL' ? qty / 10 : grn.unit === 'KG' ? qty / 1000 : qty * 0.05;
    const newOccupied = Number((warehouse.occupiedCapacityMt + mtAdded).toFixed(2));
    const whOverloaded = newOccupied > warehouse.totalCapacityMt;
    await updateEntity(
      'warehouses',
      warehouse.id,
      {
        occupiedCapacityMt: newOccupied,
        status: whOverloaded ? 'Overloaded' : warehouse.status,
      },
      actor
    );

    if (whOverloaded) {
      await createNotification(
        `Warehouse Overload: ${warehouse.name}`,
        `Occupied capacity (${newOccupied} MT) exceeds rated capacity (${warehouse.totalCapacityMt} MT).`,
        'Warehouse Overload',
        'Critical',
        'AG08',
        warehouse.id,
        actor
      );
    }

    if (bin) {
      const binOcc = Number((bin.occupiedMt + mtAdded).toFixed(2));
      await updateEntity(
        'storage_bins',
        bin.id,
        {
          occupiedMt: binOcc,
          materialName: grn.materialName,
          batchNumber: grn.batchNumber,
          status: binOcc >= bin.capacityMt ? 'Full' : 'Occupied',
        },
        actor
      );
    }

    // Complete PO (if not already Completed/Cancelled) & auto-generate Purchase Invoice in AP
    if (po) {
      if (po.status !== 'Completed' && po.status !== 'Cancelled') {
        await updateEntity('purchase_orders', po.id, { status: 'Completed' }, actor);
      }
      const invId = generateDocId('PINV');
      const subtotal = Number((qty * po.unitPriceInr).toFixed(2));
      const gst = Number(((subtotal * po.gstPercent) / 100).toFixed(2));
      const total = Number((subtotal + gst).toFixed(2));
      await createEntity<Invoice>(
        'invoices',
        {
          id: invId,
          invoiceNo: `PINV-${Math.floor(10000 + Math.random() * 89999)}`,
          invoiceType: 'Purchase Invoice',
          referenceId: po.id,
          referenceNo: po.poNumber,
          partyId: po.supplierId,
          partyName: po.supplierName,
          subtotalInr: subtotal,
          gstAmountInr: gst,
          totalAmountInr: total,
          paidAmountInr: 0,
          dueDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
          invoiceDate: todayIso(),
          status: 'Pending',
        },
        actor
      );
    }
  }
}

// =========================================================================
// WORKFLOW 4: Inventory Movements (Issue, Transfer, Adjustment) + Low Stock Alert
// =========================================================================

export async function inventoryMovementWorkflow(
  params: {
    type: 'issue' | 'transfer' | 'adjustment';
    sourceInv: InventoryBalance;
    targetInv?: InventoryBalance;
    quantity: number;
    allowNegativeOverride?: boolean;
    reason?: string;
    targetWarehouse?: Warehouse;
  },
  actor: ActorContext
): Promise<void> {
  const { type, sourceInv, targetInv, quantity, allowNegativeOverride, targetWarehouse } = params;

  if (type === 'adjustment' && quantity === 0) {
    throw new Error('Adjustment quantity cannot be zero.');
  }
  if (quantity <= 0 && type !== 'adjustment') {
    throw new Error('Quantity must be greater than zero.');
  }

  let nextIssued = sourceInv.goodsIssued;
  let nextTransfersOut = sourceInv.transfersOut;
  let nextAdjustment = sourceInv.adjustmentQty;

  if (type === 'issue') {
    nextIssued += quantity;
  } else if (type === 'transfer') {
    nextTransfersOut += quantity;
  } else if (type === 'adjustment') {
    nextAdjustment += quantity; // positive or negative delta
  }

  const nextAvailable = calculateAvailableStock({
    openingStock: sourceInv.openingStock,
    goodsReceived: sourceInv.goodsReceived,
    transfersIn: sourceInv.transfersIn,
    goodsIssued: nextIssued,
    transfersOut: nextTransfersOut,
    adjustmentQty: nextAdjustment,
  });

  if (nextAvailable < 0 && !allowNegativeOverride) {
    throw new Error(
      `Negative stock blocked: Available stock (${sourceInv.availableStock} ${sourceInv.unit}) is insufficient for requested quantity.`
    );
  }

  await updateEntity(
    'inventory',
    sourceInv.id,
    {
      goodsIssued: nextIssued,
      transfersOut: nextTransfersOut,
      adjustmentQty: nextAdjustment,
      availableStock: nextAvailable,
      valuationInr: Number((nextAvailable * sourceInv.unitCostInr).toFixed(2)),
      lastMovementDate: todayIso(),
    },
    actor,
    {
      module: 'Inventory Management',
      action: `STOCK_${type.toUpperCase()}`,
      entityType: 'InventoryBalance',
      summary: `${type.toUpperCase()} ${quantity} ${sourceInv.unit} of ${sourceInv.materialName} at ${sourceInv.warehouseName}. New stock: ${nextAvailable} ${sourceInv.unit}.`,
    }
  );

  if (nextAvailable <= sourceInv.reorderLevel) {
    await createNotification(
      `Low Stock Alert: ${sourceInv.materialName}`,
      `Available stock (${nextAvailable} ${sourceInv.unit}) at ${sourceInv.warehouseName} fell below reorder level (${sourceInv.reorderLevel} ${sourceInv.unit}).`,
      'Low Inventory',
      nextAvailable <= sourceInv.safetyStock ? 'Critical' : 'Warning',
      'AG07',
      sourceInv.id,
      actor
    );
  }

  if (type === 'transfer' && targetWarehouse) {
    if (targetInv) {
      const nextIn = targetInv.transfersIn + quantity;
      const targetAvail = calculateAvailableStock({
        ...targetInv,
        transfersIn: nextIn,
      });
      await updateEntity(
        'inventory',
        targetInv.id,
        {
          transfersIn: nextIn,
          availableStock: targetAvail,
          valuationInr: Number((targetAvail * targetInv.unitCostInr).toFixed(2)),
          lastMovementDate: todayIso(),
        },
        actor
      );
    } else {
      await createEntity<InventoryBalance>(
        'inventory',
        {
          id: generateDocId('INV'),
          materialId: sourceInv.materialId,
          materialCode: sourceInv.materialCode,
          materialName: sourceInv.materialName,
          category: sourceInv.category,
          warehouseId: targetWarehouse.id,
          warehouseName: targetWarehouse.name,
          unit: sourceInv.unit,
          openingStock: 0,
          goodsReceived: 0,
          transfersIn: quantity,
          goodsIssued: 0,
          transfersOut: 0,
          adjustmentQty: 0,
          availableStock: quantity,
          unitCostInr: sourceInv.unitCostInr,
          valuationInr: Number((quantity * sourceInv.unitCostInr).toFixed(2)),
          reorderLevel: sourceInv.reorderLevel,
          safetyStock: sourceInv.safetyStock,
          abcClass: sourceInv.abcClass,
          fsnClass: sourceInv.fsnClass,
          turnoverRatio: sourceInv.turnoverRatio,
          lastMovementDate: todayIso(),
        },
        actor
      );
    }
  }
}

// =========================================================================
// WORKFLOW 5: Food Processing & Manufacturing (Issue Raw -> Complete Output)
// =========================================================================

export async function issueMaterialsToProductionWorkflow(
  order: ProductionOrder,
  rawInventory: InventoryBalance | undefined,
  actor: ActorContext
): Promise<void> {
  if (!rawInventory) {
    throw new Error(`No inventory record found for raw material ${order.rawMaterialName} in selected warehouse.`);
  }
  if (rawInventory.availableStock < order.rawMaterialRequiredQty) {
    throw new Error(
      `Insufficient raw material stock: Need ${order.rawMaterialRequiredQty}, available ${rawInventory.availableStock} ${rawInventory.unit}.`
    );
  }

  await inventoryMovementWorkflow(
    {
      type: 'issue',
      sourceInv: rawInventory,
      quantity: order.rawMaterialRequiredQty,
    },
    actor
  );

  await updateEntity(
    'production_orders',
    order.id,
    {
      rawMaterialConsumedQty: order.rawMaterialRequiredQty,
      materialsIssued: true,
      currentStage: 'Cleaning & Processing',
      status: 'In Progress',
    },
    actor,
    {
      module: 'Production Management',
      action: 'ISSUE_PRODUCTION_MAT',
      entityType: 'ProductionOrder',
      summary: `Issued ${order.rawMaterialRequiredQty} units of ${order.rawMaterialName} for ${order.orderNumber}`,
    }
  );
}

export async function completeProductionOrderWorkflow(
  params: {
    order: ProductionOrder;
    bom?: BillOfMaterials;
    actualOutputQty: number;
    wastageQty: number;
    finishedInventory?: InventoryBalance;
    finishedMaterial?: Material;
    warehouse?: Warehouse;
  },
  actor: ActorContext
): Promise<void> {
  const { order, bom, actualOutputQty, wastageQty, finishedInventory, finishedMaterial, warehouse } = params;
  const efficiencyPercent = Number(((actualOutputQty / Math.max(1, order.plannedQty)) * 100).toFixed(2));
  const totalProcessed = actualOutputQty + wastageQty;
  const wastagePercent = totalProcessed > 0 ? Number(((wastageQty / totalProcessed) * 100).toFixed(2)) : 0;
  const byProductQty = Number((actualOutputQty * (bom?.byProductRatio || 0.15)).toFixed(2));

  await updateEntity(
    'production_orders',
    order.id,
    {
      actualOutputQty,
      byProductQty,
      wastageQty,
      wastagePercent,
      efficiencyPercent,
      currentStage: 'Packaging & Finished Goods Putaway',
      status: 'Completed',
    },
    actor,
    {
      module: 'Production Management',
      action: 'COMPLETE_PRODUCTION',
      entityType: 'ProductionOrder',
      summary: `Completed ${order.orderNumber}: Output ${actualOutputQty}, Efficiency ${efficiencyPercent}%, Wastage ${wastagePercent}%`,
    }
  );

  if (finishedInventory) {
    const nextReceived = finishedInventory.goodsReceived + actualOutputQty;
    const nextAvail = calculateAvailableStock({
      ...finishedInventory,
      goodsReceived: nextReceived,
    });
    await updateEntity(
      'inventory',
      finishedInventory.id,
      {
        goodsReceived: nextReceived,
        availableStock: nextAvail,
        valuationInr: Number((nextAvail * finishedInventory.unitCostInr).toFixed(2)),
        lastMovementDate: todayIso(),
      },
      actor
    );
  } else if (warehouse && finishedMaterial) {
    await createEntity<InventoryBalance>(
      'inventory',
      {
        id: generateDocId('INV'),
        materialId: finishedMaterial.id,
        materialCode: finishedMaterial.materialCode,
        materialName: finishedMaterial.name,
        category: finishedMaterial.category,
        warehouseId: warehouse.id,
        warehouseName: warehouse.name,
        unit: finishedMaterial.unit,
        openingStock: 0,
        goodsReceived: actualOutputQty,
        transfersIn: 0,
        goodsIssued: 0,
        transfersOut: 0,
        adjustmentQty: 0,
        availableStock: actualOutputQty,
        unitCostInr: finishedMaterial.standardPriceInr,
        valuationInr: Number((actualOutputQty * finishedMaterial.standardPriceInr).toFixed(2)),
        reorderLevel: finishedMaterial.reorderLevel,
        safetyStock: finishedMaterial.safetyStock,
        abcClass: finishedMaterial.abcClass,
        fsnClass: finishedMaterial.fsnClass,
        turnoverRatio: 6.0,
        lastMovementDate: todayIso(),
      },
      actor
    );
  }

  // Create finished goods batch
  if (warehouse) {
    await createEntity<InventoryBatch>(
      'inventory_batches',
      {
        id: generateDocId('BAT'),
        batchNumber: `FG-${order.orderNumber}`,
        lotNumber: `LOT-${order.orderNumber}`,
        materialId: order.finishedMaterialId,
        materialName: order.productName,
        warehouseId: warehouse.id,
        warehouseName: warehouse.name,
        binCode: 'FG-ZONE-A1',
        quantity: actualOutputQty,
        unit: bom?.outputUnit || 'QTL',
        receivedDate: todayIso(),
        expiryDate: new Date(Date.now() + 270 * 86400000).toISOString().slice(0, 10),
        temperatureC: warehouse.temperatureC,
        moisturePercent: 11.5,
        qualityGrade: 'Grade A',
        qualityStatus: 'Approved',
        status: 'Active',
      },
      actor
    );
  }
}

// =========================================================================
// WORKFLOW 6: Sales & Distribution (Dispatch -> Reduce Stock -> Invoice -> Customer AR)
// =========================================================================

export async function dispatchSalesOrderWorkflow(
  params: {
    salesOrder: SalesOrder;
    customer?: Customer;
    inventoryBalance?: InventoryBalance;
    batches: InventoryBatch[];
    revenueAccount?: Account;
  },
  actor: ActorContext
): Promise<void> {
  const { salesOrder, customer, inventoryBalance, batches, revenueAccount } = params;

  if (!inventoryBalance || inventoryBalance.availableStock < salesOrder.quantity) {
    throw new Error(
      `Insufficient inventory to dispatch ${salesOrder.soNumber}. Available: ${inventoryBalance?.availableStock ?? 0} ${salesOrder.unit}, Required: ${salesOrder.quantity} ${salesOrder.unit}.`
    );
  }

  if (customer && customer.outstandingBalanceInr + salesOrder.totalAmountInr > customer.creditLimitInr) {
    throw new Error(
      `Credit limit exceeded for ${customer.name}. Outstanding + Order exceeds limit of ₹${customer.creditLimitInr.toLocaleString('en-IN')}.`
    );
  }

  // Deduct stock via inventory workflow
  await inventoryMovementWorkflow(
    {
      type: 'issue',
      sourceInv: inventoryBalance,
      quantity: salesOrder.quantity,
    },
    actor
  );

  // Pick FEFO batches sequentially, excluding Quarantined/Exhausted/Rejected stock
  const candidateBatches = batches
    .filter(
      (b) =>
        b.materialId === salesOrder.materialId &&
        b.warehouseId === salesOrder.warehouseId &&
        b.quantity > 0 &&
        b.status !== 'Quarantined' &&
        b.status !== 'Exhausted' &&
        b.qualityStatus !== 'Rejected'
    )
    .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));

  let remainingToPick = salesOrder.quantity;
  const allocatedBatchNos: string[] = [];

  for (const batch of candidateBatches) {
    if (remainingToPick <= 0) break;
    const deduct = Math.min(batch.quantity, remainingToPick);
    const remaining = Math.max(0, Number((batch.quantity - deduct).toFixed(2)));
    remainingToPick = Number((remainingToPick - deduct).toFixed(2));
    allocatedBatchNos.push(batch.batchNumber);
    await updateEntity(
      'inventory_batches',
      batch.id,
      {
        quantity: remaining,
        status: remaining === 0 ? 'Exhausted' : batch.status,
      },
      actor
    );
  }

  const deliveryId = generateDocId('DEL');
  await createEntity<Delivery>(
    'deliveries',
    {
      id: deliveryId,
      deliveryNo: `DEL-${Math.floor(10000 + Math.random() * 89999)}`,
      soId: salesOrder.id,
      soNumber: salesOrder.soNumber,
      customerId: salesOrder.customerId,
      customerName: salesOrder.customerName,
      materialId: salesOrder.materialId,
      materialName: salesOrder.materialName,
      warehouseId: salesOrder.warehouseId,
      dispatchedQty: salesOrder.quantity,
      unit: salesOrder.unit,
      dispatchDate: todayIso(),
      batchNumber: (allocatedBatchNos.join(', ') || 'FIFO-POOL').slice(0, 48),
      status: 'Completed',
    },
    actor
  );

  const subtotal = Number((salesOrder.totalAmountInr - salesOrder.gstAmountInr).toFixed(2));
  const invId = generateDocId('SINV');
  await createEntity<Invoice>(
    'invoices',
    {
      id: invId,
      invoiceNo: `SINV-${Math.floor(10000 + Math.random() * 89999)}`,
      invoiceType: 'Sales Invoice',
      referenceId: salesOrder.id,
      referenceNo: salesOrder.soNumber,
      partyId: salesOrder.customerId,
      partyName: salesOrder.customerName,
      subtotalInr: subtotal,
      gstAmountInr: salesOrder.gstAmountInr,
      totalAmountInr: salesOrder.totalAmountInr,
      paidAmountInr: 0,
      dueDate: new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10),
      invoiceDate: todayIso(),
      status: 'Pending',
    },
    actor
  );

  if (customer) {
    await updateEntity(
      'customers',
      customer.id,
      {
        outstandingBalanceInr: Number((customer.outstandingBalanceInr + salesOrder.totalAmountInr).toFixed(2)),
      },
      actor
    );
  }

  if (revenueAccount) {
    await updateEntity(
      'accounts',
      revenueAccount.id,
      {
        creditInr: Number((revenueAccount.creditInr + subtotal).toFixed(2)),
        closingBalanceInr: Number((revenueAccount.closingBalanceInr + subtotal).toFixed(2)),
      },
      actor
    );
  }

  await updateEntity(
    'sales_orders',
    salesOrder.id,
    {
      stockDispatched: true,
      creditCheckPassed: true,
      status: 'Completed',
    },
    actor,
    {
      module: 'Sales & Distribution',
      action: 'DISPATCH_SO',
      entityType: 'SalesOrder',
      summary: `Dispatched ${salesOrder.soNumber} (${salesOrder.quantity} ${salesOrder.unit} ${salesOrder.materialName}) to ${salesOrder.customerName} and generated Sales Invoice.`,
    }
  );
}

// =========================================================================
// WORKFLOW 7: Finance Payments & Receipts
// =========================================================================

export async function recordPaymentWorkflow(
  params: {
    invoice: Invoice;
    amountInr: number;
    paymentMethod: Payment['paymentMethod'];
    referenceUtr: string;
    customer?: Customer;
    cashAccount?: Account;
  },
  actor: ActorContext
): Promise<void> {
  const { invoice, amountInr, paymentMethod, referenceUtr, customer, cashAccount } = params;
  if (amountInr <= 0) throw new Error('Payment amount must be greater than zero.');
  const remainingBalance = Number(Math.max(0, invoice.totalAmountInr - invoice.paidAmountInr).toFixed(2));
  if (amountInr > remainingBalance + 0.01) {
    throw new Error(`Payment exceeds remaining invoice balance of ₹${remainingBalance.toLocaleString('en-IN')}.`);
  }

  const nextPaid = Math.min(invoice.totalAmountInr, Number((invoice.paidAmountInr + amountInr).toFixed(2)));
  const newStatus: Invoice['status'] = nextPaid >= invoice.totalAmountInr - 0.01 ? 'Completed' : 'Approved';
  const paymentType: Payment['paymentType'] =
    invoice.invoiceType === 'Sales Invoice' ? 'Customer Receipt' : 'Supplier Payment';

  await createEntity<Payment>(
    'payments',
    {
      id: generateDocId('PAY'),
      paymentNo: `PAY-${Math.floor(10000 + Math.random() * 89999)}`,
      paymentType,
      invoiceId: invoice.id,
      invoiceNo: invoice.invoiceNo,
      partyId: invoice.partyId,
      partyName: invoice.partyName,
      amountInr,
      paymentMethod,
      referenceUtr,
      paymentDate: todayIso(),
      status: 'Completed',
    },
    actor,
    {
      module: 'Finance & Accounting',
      action: paymentType === 'Customer Receipt' ? 'CUSTOMER_RECEIPT' : 'SUPPLIER_PAYMENT',
      entityType: 'Payment',
      summary: `Recorded ${paymentType} of ₹${amountInr.toLocaleString('en-IN')} against ${invoice.invoiceNo} (${invoice.partyName})`,
    }
  );

  await updateEntity(
    'invoices',
    invoice.id,
    {
      paidAmountInr: nextPaid,
      status: newStatus,
    },
    actor
  );

  if (invoice.invoiceType === 'Sales Invoice' && customer) {
    await updateEntity(
      'customers',
      customer.id,
      {
        outstandingBalanceInr: Math.max(0, Number((customer.outstandingBalanceInr - amountInr).toFixed(2))),
      },
      actor
    );
  }

  if (cashAccount) {
    const isInflow = invoice.invoiceType === 'Sales Invoice';
    await updateEntity(
      'accounts',
      cashAccount.id,
      {
        debitInr: isInflow ? Number((cashAccount.debitInr + amountInr).toFixed(2)) : cashAccount.debitInr,
        creditInr: !isInflow ? Number((cashAccount.creditInr + amountInr).toFixed(2)) : cashAccount.creditInr,
        closingBalanceInr: Number(
          (isInflow ? cashAccount.closingBalanceInr + amountInr : cashAccount.closingBalanceInr - amountInr).toFixed(2)
        ),
      },
      actor
    );
  }
}

// =========================================================================
// WORKFLOW 8: Demand Forecasting Algorithms
// =========================================================================

export function calculateForecastMetrics(params: {
  historicalSeries: number[];
  method: Forecast['method'];
  horizonMonths: number;
  alpha: number;
  orderingCostInr: number;
  holdingCostPerUnitInr: number;
  leadTimeDays: number;
}) {
  const { historicalSeries, method, alpha, orderingCostInr, holdingCostPerUnitInr, leadTimeDays } = params;
  const horizonMonths = Math.max(1, Math.min(36, Math.round(params.horizonMonths || 6)));
  const n = historicalSeries.length;
  const avgMonthlyDemand = n > 0 ? historicalSeries.reduce((a, b) => a + b, 0) / n : 100;
  const annualDemand = avgMonthlyDemand * 12;

  // Compute fitted series & forecast
  const forecastSeries: number[] = [];
  let lastVal = avgMonthlyDemand;

  if (method === 'Moving Average') {
    const window = Math.min(3, n);
    const slice = historicalSeries.slice(-window);
    lastVal = slice.reduce((a, b) => a + b, 0) / Math.max(1, slice.length);
    for (let i = 0; i < horizonMonths; i++) {
      forecastSeries.push(Number(lastVal.toFixed(1)));
    }
  } else if (method === 'Weighted Moving Average') {
    const weights = [0.2, 0.3, 0.5];
    const slice = historicalSeries.slice(-3);
    let weighted = 0;
    let wSum = 0;
    slice.forEach((v, idx) => {
      const w = weights[idx + (3 - slice.length)] || 0.33;
      weighted += v * w;
      wSum += w;
    });
    lastVal = weighted / Math.max(0.01, wSum);
    for (let i = 0; i < horizonMonths; i++) {
      forecastSeries.push(Number((lastVal * (1 + i * 0.012)).toFixed(1)));
    }
  } else if (method === 'Exponential Smoothing') {
    let smoothed = historicalSeries[0] || avgMonthlyDemand;
    for (let i = 1; i < n; i++) {
      smoothed = alpha * historicalSeries[i] + (1 - alpha) * smoothed;
    }
    for (let i = 0; i < horizonMonths; i++) {
      forecastSeries.push(Number(smoothed.toFixed(1)));
    }
  } else {
    // Seasonal Index
    const seasonalFactors = [0.92, 0.96, 1.05, 1.12, 1.08, 0.95, 0.88, 0.91, 1.04, 1.15, 1.12, 0.98];
    for (let i = 0; i < horizonMonths; i++) {
      const factor = seasonalFactors[(n + i) % 12];
      forecastSeries.push(Number((avgMonthlyDemand * factor).toFixed(1)));
    }
  }

  // MAPE estimate on last 3 historical periods vs naive MA
  let absPctErr = 0;
  let countErr = 0;
  for (let i = Math.max(1, n - 3); i < n; i++) {
    const pred = historicalSeries[i - 1];
    if (historicalSeries[i] > 0) {
      absPctErr += Math.abs(historicalSeries[i] - pred) / historicalSeries[i];
      countErr++;
    }
  }
  const mapePercent = countErr > 0 ? Number(((absPctErr / countErr) * 100).toFixed(2)) : 6.5;

  // EOQ = sqrt(2 * D * S / H)
  const eoq = Math.round(Math.sqrt((2 * annualDemand * orderingCostInr) / Math.max(1, holdingCostPerUnitInr)));
  const dailyDemand = avgMonthlyDemand / 30;
  const stdDev = Math.sqrt(
    historicalSeries.reduce((acc, v) => acc + Math.pow(v - avgMonthlyDemand, 2), 0) / Math.max(1, n)
  );
  const safetyStock = Math.round(1.65 * (stdDev / Math.sqrt(30)) * Math.sqrt(leadTimeDays));
  const reorderPoint = Math.round(dailyDemand * leadTimeDays + safetyStock);

  return {
    forecastSeries,
    eoq,
    reorderPoint,
    safetyStock,
    mapePercent,
  };
}

export async function runWriteBatchOperations(
  operations: Array<{ collection: string; id: string; data: Record<string, unknown> }>
): Promise<void> {
  if (!auth.currentUser) {
    localRunWriteBatch(operations);
    return;
  }
  const chunkSize = 400;
  for (let i = 0; i < operations.length; i += chunkSize) {
    const chunk = operations.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const op of chunk) {
      batch.set(doc(db, op.collection, op.id), {
        ...op.data,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'batch_seed');
    }
  }
}
