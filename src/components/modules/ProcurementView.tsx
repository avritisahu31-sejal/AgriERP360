import React, { useEffect, useMemo, useState } from 'react';
import { Award, Check, FileCheck2, PackagePlus, Plus, X } from 'lucide-react';
import { canRoleApprove, canRoleWrite } from '../../config/roles';
import { useErp } from '../../context/ErpContext';
import {
  awardQuotationToPo,
  createEntity,
  createPurchaseOrderWithRules,
  PO_APPROVAL_THRESHOLD_INR,
  recordGoodsReceiptWorkflow,
  updateEntity,
} from '../../services/erpService';
import { GoodsReceipt, PurchaseOrder, PurchaseRequisition, Quotation } from '../../types/erp';
import { formatInr, todayIso } from '../../utils/formatters';
import { ColumnDef, DataTable } from '../common/DataTable';
import { Modal } from '../common/Modal';
import { StatusBadge } from '../common/StatusBadge';

export const ProcurementView: React.FC = () => {
  const { data, activeRole, actor, notify, activeModule, navigateTo } = useErp();
  const canWrite = canRoleWrite(activeRole, 'AG04') || canRoleWrite(activeRole, 'AG05');
  const canApprove = canRoleApprove(activeRole, 'AG04') || canRoleApprove(activeRole, 'AG05');

  const [tab, setTab] = useState<'prs' | 'rfqs' | 'pos' | 'grns'>(
    activeModule === 'AG05' ? 'pos' : 'prs'
  );

  useEffect(() => {
    if (activeModule === 'AG05') setTab('pos');
  }, [activeModule]);

  const [prModal, setPrModal] = useState(false);
  const [rfqModal, setRfqModal] = useState(false);
  const [poModal, setPoModal] = useState(false);
  const [grnModal, setGrnModal] = useState<PurchaseOrder | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [prForm, setPrForm] = useState({
    materialId: '',
    quantity: 100,
    department: 'Processing Mill',
    requiredDate: todayIso(),
    priority: 'Standard' as PurchaseRequisition['priority'],
    notes: '',
  });

  const [rfqForm, setRfqForm] = useState({
    prId: '',
    supplierId: '',
    quotedUnitPriceInr: 2300,
    deliveryDays: 5,
    qualityGrade: 'Grade A',
    moisturePercent: 11.5,
  });

  const [poForm, setPoForm] = useState({
    sourceType: 'Supplier' as 'Supplier' | 'Farmer',
    supplierId: '',
    materialId: '',
    warehouseId: '',
    quantity: 150,
    unitPriceInr: 2350,
    qualityGrade: 'Grade A',
    moisturePercent: 11.5,
    gstPercent: 5,
    expectedDeliveryDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
  });

  const [grnForm, setGrnForm] = useState({
    warehouseId: '',
    binId: '',
    receivedQty: 0,
    batchNumber: '',
    expiryDate: new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10),
    moisturePercent: 11.5,
  });

  const openPrModal = () => {
    setPrForm({
      materialId: data.materials[0]?.id || '',
      quantity: 150,
      department: 'Processing Mill',
      requiredDate: new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10),
      priority: 'Standard',
      notes: '',
    });
    setPrModal(true);
  };

  const openRfqModal = (pr?: PurchaseRequisition) => {
    const mat = data.materials.find((m) => m.id === (pr?.materialId || data.materials[0]?.id));
    setRfqForm({
      prId: pr?.id || data.purchaseRequisitions[0]?.id || '',
      supplierId: data.suppliers[0]?.id || '',
      quotedUnitPriceInr: mat?.standardPriceInr || 2400,
      deliveryDays: 5,
      qualityGrade: 'Grade A',
      moisturePercent: 11.5,
    });
    setRfqModal(true);
  };

  const openPoModal = () => {
    const mat = data.materials[0];
    setPoForm({
      sourceType: 'Supplier',
      supplierId: data.suppliers[0]?.id || '',
      materialId: mat?.id || '',
      warehouseId: data.warehouses[0]?.id || '',
      quantity: 150,
      unitPriceInr: mat?.standardPriceInr || 2350,
      qualityGrade: 'Grade A',
      moisturePercent: 11.5,
      gstPercent: mat?.gstPercent ?? 5,
      expectedDeliveryDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
    });
    setPoModal(true);
  };

  const openGrnModal = (po: PurchaseOrder) => {
    const whId = po.warehouseId || data.warehouses[0]?.id || '';
    const firstBin = data.storageBins.find((b) => b.warehouseId === whId);
    setGrnForm({
      warehouseId: whId,
      binId: firstBin?.id || '',
      receivedQty: po.quantity,
      batchNumber: `B26-${po.poNumber.slice(-4)}-${Math.floor(10 + Math.random() * 89)}`,
      expiryDate: new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10),
      moisturePercent: po.moisturePercent || 11.5,
    });
    setGrnModal(po);
  };

  const handleCreatePr = async (e: React.FormEvent) => {
    e.preventDefault();
    const mat = data.materials.find((m) => m.id === prForm.materialId);
    if (!mat) return;
    setSubmitting(true);
    try {
      const prNumber = `PR-2026-${401 + data.purchaseRequisitions.length + Math.floor(Math.random() * 50)}`;
      await createEntity<PurchaseRequisition>(
        'purchase_requisitions',
        {
          id: `PR-${Date.now().toString(36).toUpperCase()}`,
          prNumber,
          requestedBy: actor.displayName,
          department: prForm.department,
          category: mat.category,
          materialId: mat.id,
          materialName: mat.name,
          quantity: Number(prForm.quantity),
          unit: mat.unit,
          estimatedCostInr: Number(prForm.quantity) * mat.standardPriceInr,
          requiredDate: prForm.requiredDate,
          priority: prForm.priority,
          status: 'Pending',
          approvedBy: '',
          notes: prForm.notes || `Requisition for ${mat.name}`,
        },
        actor,
        {
          module: 'Procurement',
          action: 'CREATE_PR',
          entityType: 'PurchaseRequisition',
          summary: `Created ${prNumber} for ${prForm.quantity} ${mat.unit} ${mat.name}`,
        }
      );
      notify('success', `Purchase Requisition ${prNumber} submitted.`);
      setPrModal(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'PR creation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePrDecision = async (pr: PurchaseRequisition, decision: 'Approved' | 'Rejected') => {
    try {
      await updateEntity(
        'purchase_requisitions',
        pr.id,
        { status: decision, approvedBy: actor.displayName },
        actor,
        {
          module: 'Procurement',
          action: `PR_${decision.toUpperCase()}`,
          entityType: 'PurchaseRequisition',
          summary: `${decision} Purchase Requisition ${pr.prNumber}`,
        }
      );
      notify('success', `${pr.prNumber} ${decision.toLowerCase()}.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to update PR.');
    }
  };

  const handleCreateRfq = async (e: React.FormEvent) => {
    e.preventDefault();
    const pr = data.purchaseRequisitions.find((p) => p.id === rfqForm.prId);
    const sup = data.suppliers.find((s) => s.id === rfqForm.supplierId);
    const mat = data.materials.find((m) => m.id === pr?.materialId);
    if (!pr || !sup) return;
    setSubmitting(true);
    try {
      const gst = mat?.gstPercent ?? 5;
      const totalQuoteInr = Number(
        (pr.quantity * Number(rfqForm.quotedUnitPriceInr) * (1 + gst / 100)).toFixed(2)
      );
      const rfqNumber = `RFQ-2026-${701 + data.quotations.length + Math.floor(Math.random() * 50)}`;
      await createEntity<Quotation>(
        'quotations',
        {
          id: `RFQ-${Date.now().toString(36).toUpperCase()}`,
          rfqNumber,
          prId: pr.id,
          prNumber: pr.prNumber,
          materialId: pr.materialId,
          materialName: pr.materialName,
          quantity: pr.quantity,
          unit: pr.unit,
          supplierId: sup.id,
          supplierName: sup.name,
          quotedUnitPriceInr: Number(rfqForm.quotedUnitPriceInr),
          gstPercent: gst,
          deliveryDays: Number(rfqForm.deliveryDays),
          qualityGrade: rfqForm.qualityGrade,
          moisturePercent: Number(rfqForm.moisturePercent),
          totalQuoteInr,
          status: 'Pending',
        },
        actor,
        {
          module: 'Procurement',
          action: 'CREATE_RFQ',
          entityType: 'Quotation',
          summary: `Recorded quote ${rfqNumber} from ${sup.name} at ₹${rfqForm.quotedUnitPriceInr}/${pr.unit}`,
        }
      );
      notify('success', `Quotation ${rfqNumber} recorded for comparison.`);
      setRfqModal(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to record RFQ.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAwardQuote = async (q: Quotation) => {
    const pr = data.purchaseRequisitions.find((p) => p.id === q.prId);
    const invMatch = data.inventory.find((i) => i.materialId === q.materialId);
    const whId = invMatch?.warehouseId || data.warehouses[0]?.id || 'WH-001';
    try {
      await awardQuotationToPo(q, pr, whId, actor);
      notify('success', `Awarded ${q.rfqNumber} to ${q.supplierName} and generated Purchase Order.`);
      setTab('pos');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to award quotation.');
    }
  };

  const handleRfqReject = async (q: Quotation) => {
    try {
      await updateEntity('quotations', q.id, { status: 'Rejected' }, actor, {
        module: 'Procurement',
        action: 'REJECT_RFQ',
        entityType: 'Quotation',
        summary: `Rejected quotation ${q.rfqNumber} from ${q.supplierName}`,
      });
      notify('info', `Rejected quotation ${q.rfqNumber}.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to reject quotation.');
    }
  };

  const handleCreatePo = async (e: React.FormEvent) => {
    e.preventDefault();
    const mat = data.materials.find((m) => m.id === poForm.materialId);
    const partyName =
      poForm.sourceType === 'Supplier'
        ? data.suppliers.find((s) => s.id === poForm.supplierId)?.name || 'Supplier'
        : data.farmers.find((f) => f.id === poForm.supplierId)?.fullName || 'Farmer';
    if (!mat) return;
    setSubmitting(true);
    try {
      const sub = Number(poForm.quantity) * Number(poForm.unitPriceInr);
      const gstAmountInr = Number(((sub * Number(poForm.gstPercent)) / 100).toFixed(2));
      const totalAmountInr = Number((sub + gstAmountInr).toFixed(2));
      const poNumber = `PO-2026-${8001 + data.purchaseOrders.length + Math.floor(Math.random() * 50)}`;

      await createPurchaseOrderWithRules(
        {
          poNumber,
          prNumber: 'DIRECT',
          sourceType: poForm.sourceType,
          supplierId: poForm.supplierId,
          supplierName: partyName,
          materialId: mat.id,
          materialName: mat.name,
          category: mat.category,
          quantity: Number(poForm.quantity),
          unit: mat.unit,
          unitPriceInr: Number(poForm.unitPriceInr),
          qualityGrade: poForm.qualityGrade,
          moisturePercent: Number(poForm.moisturePercent),
          gstPercent: Number(poForm.gstPercent),
          gstAmountInr,
          totalAmountInr,
          orderDate: todayIso(),
          expectedDeliveryDate: poForm.expectedDeliveryDate,
          warehouseId: poForm.warehouseId,
        },
        actor
      );
      notify(
        'success',
        totalAmountInr > PO_APPROVAL_THRESHOLD_INR
          ? `${poNumber} created — Pending Approval (> ₹5,00,000 limit).`
          : `${poNumber} created & auto-approved.`
      );
      setPoModal(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'PO creation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePoDecision = async (po: PurchaseOrder, decision: 'Approved' | 'Rejected' | 'Cancelled') => {
    try {
      await updateEntity(
        'purchase_orders',
        po.id,
        { status: decision, approvedBy: decision === 'Cancelled' ? po.approvedBy : actor.displayName },
        actor,
        {
          module: 'Procurement',
          action: `PO_${decision.toUpperCase()}`,
          entityType: 'PurchaseOrder',
          summary: `${decision} Purchase Order ${po.poNumber} (₹${po.totalAmountInr.toLocaleString('en-IN')})`,
        }
      );
      notify('success', `${po.poNumber} ${decision.toLowerCase()}.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'PO update failed.');
    }
  };

  const handleRecordGrn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grnModal) return;
    const wh = data.warehouses.find((w) => w.id === grnForm.warehouseId);
    const bin = data.storageBins.find((b) => b.id === grnForm.binId);
    if (!wh) return;
    setSubmitting(true);
    try {
      await recordGoodsReceiptWorkflow(
        {
          po: grnModal,
          warehouse: wh,
          bin,
          receivedQty: Number(grnForm.receivedQty),
          batchNumber: grnForm.batchNumber,
          expiryDate: grnForm.expiryDate,
          moisturePercent: Number(grnForm.moisturePercent),
        },
        actor
      );
      notify('success', `Goods Receipt recorded & sent to Quality Inspection (AG09).`);
      setGrnModal(null);
      setTab('grns');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'GRN failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const poSubtotal = Number(poForm.quantity) * Number(poForm.unitPriceInr);
  const poTotalPreview = poSubtotal * (1 + Number(poForm.gstPercent) / 100);

  const prColumns: ColumnDef<PurchaseRequisition>[] = [
    { key: 'num', header: 'PR Number', sortValue: (r) => r.prNumber, render: (r) => <span className="font-mono font-medium text-[#0A6ED1]">{r.prNumber}</span> },
    { key: 'mat', header: 'Material & Dept', render: (r) => <div><p className="font-medium">{r.materialName}</p><p className="text-[11px] text-slate-500">{r.department} · By {r.requestedBy}</p></div> },
    { key: 'qty', header: 'Quantity', align: 'right', render: (r) => <span className="font-mono">{r.quantity} {r.unit}</span> },
    { key: 'est', header: 'Est. Cost', align: 'right', sortValue: (r) => r.estimatedCostInr, render: (r) => <span className="font-mono">{formatInr(r.estimatedCostInr)}</span> },
    { key: 'date', header: 'Required By', render: (r) => <span className="font-mono">{r.requiredDate}</span> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'act',
      header: 'Workflow Actions',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-1.5">
          {canApprove && r.status === 'Pending' && (
            <>
              <button type="button" onClick={() => void handlePrDecision(r, 'Approved')} className="px-2 py-1 text-[11px] bg-emerald-600 text-white rounded hover:bg-emerald-700 inline-flex items-center gap-1">
                <Check className="w-3 h-3" /> Approve
              </button>
              <button type="button" onClick={() => void handlePrDecision(r, 'Rejected')} className="px-2 py-1 text-[11px] bg-red-600 text-white rounded hover:bg-red-700 inline-flex items-center gap-1">
                <X className="w-3 h-3" /> Reject
              </button>
            </>
          )}
          {canWrite && r.status === 'Approved' && (
            <button type="button" onClick={() => openRfqModal(r)} className="px-2.5 py-1 text-[11px] bg-[#0A6ED1] text-white rounded hover:bg-[#085CAF]">
              Create RFQ
            </button>
          )}
        </div>
      ),
    },
  ];

  const rfqColumns: ColumnDef<Quotation>[] = [
    { key: 'rfq', header: 'RFQ / PR', render: (r) => <div><p className="font-mono font-medium text-[#0A6ED1]">{r.rfqNumber}</p><p className="text-[11px] font-mono text-slate-500">Ref: {r.prNumber}</p></div> },
    { key: 'sup', header: 'Vendor & Material', render: (r) => <div><p className="font-medium">{r.supplierName}</p><p className="text-[11px] text-slate-500">{r.materialName} ({r.quantity} {r.unit})</p></div> },
    { key: 'rate', header: 'Quoted Unit Price', align: 'right', sortValue: (r) => r.quotedUnitPriceInr, render: (r) => <span className="font-mono">{formatInr(r.quotedUnitPriceInr)}</span> },
    { key: 'specs', header: 'Lead / Moisture / Grade', render: (r) => <span className="text-[11px] font-mono">{r.deliveryDays}d · {r.moisturePercent}% · {r.qualityGrade}</span> },
    { key: 'tot', header: 'Total Quote (incl. GST)', align: 'right', sortValue: (r) => r.totalQuoteInr, render: (r) => <span className="font-mono font-semibold">{formatInr(r.totalQuoteInr)}</span> },
    { key: 'st', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'act',
      header: 'Comparison Action',
      align: 'right',
      render: (r) =>
        canApprove && r.status === 'Pending' ? (
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleAwardQuote(r)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-[#0A6ED1] text-white rounded hover:bg-[#085CAF]"
            >
              <Award className="w-3 h-3" /> Award &amp; Issue PO
            </button>
            <button
              type="button"
              onClick={() => void handleRfqReject(r)}
              className="px-2 py-1 text-[11px] font-medium bg-red-600 text-white rounded hover:bg-red-700"
            >
              Reject
            </button>
          </div>
        ) : (
          <span className="text-[11px] text-slate-400">Processed</span>
        ),
    },
  ];

  const poColumns: ColumnDef<PurchaseOrder>[] = [
    { key: 'po', header: 'PO Number', sortValue: (r) => r.poNumber, render: (r) => <div><p className="font-mono font-medium text-[#0A6ED1]">{r.poNumber}</p><p className="text-[11px] text-slate-500">{r.sourceType} · {r.orderDate}</p></div> },
    { key: 'sup', header: 'Supplier / Farmer', sortValue: (r) => r.supplierName, render: (r) => <div><p className="font-medium">{r.supplierName}</p><p className="text-[11px] text-slate-500">{r.materialName} ({r.qualityGrade})</p></div> },
    { key: 'qty', header: 'Qty & Rate', align: 'right', render: (r) => <div><p className="font-mono">{r.quantity} {r.unit}</p><p className="text-[11px] font-mono text-slate-500">@ {formatInr(r.unitPriceInr)}</p></div> },
    { key: 'tot', header: 'Total (incl. GST)', align: 'right', sortValue: (r) => r.totalAmountInr, render: (r) => <div><p className="font-mono font-semibold">{formatInr(r.totalAmountInr)}</p><p className="text-[11px] font-mono text-slate-500">GST {r.gstPercent}% ({formatInr(r.gstAmountInr)})</p></div> },
    { key: 'status', header: 'Status', sortValue: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'act',
      header: 'Workflow Actions',
      align: 'right',
      render: (r) => {
        const activeGrnCount = data.goodsReceipts.filter((g) => g.poId === r.id && g.status !== 'Rejected').length;
        return (
          <div className="inline-flex items-center gap-1.5">
            {canApprove && r.status === 'Pending' && (
              <>
                <button type="button" onClick={() => void handlePoDecision(r, 'Approved')} className="px-2 py-1 text-[11px] bg-emerald-600 text-white rounded hover:bg-emerald-700">
                  Approve
                </button>
                <button type="button" onClick={() => void handlePoDecision(r, 'Rejected')} className="px-2 py-1 text-[11px] bg-red-600 text-white rounded hover:bg-red-700">
                  Reject
                </button>
              </>
            )}
            {canWrite && (r.status === 'Approved' || r.status === 'Delayed') && (
              activeGrnCount > 0 ? (
                <button
                  type="button"
                  onClick={() => navigateTo('AG09')}
                  className="px-2 py-1 text-[11px] text-[#0A6ED1] border border-[#D9E0E6] dark:border-[#223244] rounded hover:bg-slate-50 dark:hover:bg-[#1B283A]"
                >
                  GRN in QMS
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => openGrnModal(r)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-[#0A6ED1] text-white rounded hover:bg-[#085CAF]"
                >
                  <PackagePlus className="w-3 h-3" /> Goods Receipt
                </button>
              )
            )}
            {canWrite && (r.status === 'Pending' || r.status === 'Approved') && activeGrnCount === 0 && (
              <button
                type="button"
                onClick={() => void handlePoDecision(r, 'Cancelled')}
                className="px-2 py-1 text-[11px] border border-red-200 dark:border-red-900/60 text-red-600 rounded hover:bg-red-50 dark:hover:bg-red-950/30"
              >
                Cancel
              </button>
            )}
          </div>
        );
      },
    },
  ];

  const grnColumns: ColumnDef<GoodsReceipt>[] = [
    { key: 'grn', header: 'GRN Number', render: (r) => <div><p className="font-mono font-medium text-[#0A6ED1]">{r.grnNumber}</p><p className="text-[11px] font-mono text-slate-500">PO: {r.poNumber}</p></div> },
    { key: 'mat', header: 'Material & Batch', render: (r) => <div><p className="font-medium">{r.materialName}</p><p className="text-[11px] font-mono text-slate-500">Batch: {r.batchNumber}</p></div> },
    { key: 'wh', header: 'Receiving Warehouse', render: (r) => <span>{r.warehouseName}</span> },
    { key: 'qty', header: 'Received Qty', align: 'right', render: (r) => <span className="font-mono font-semibold">{r.receivedQty} {r.unit}</span> },
    { key: 'qms', header: 'QMS Status', render: (r) => <StatusBadge status={r.qualityStatus} /> },
    { key: 'st', header: 'GRN Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'go',
      header: 'QMS Link',
      align: 'right',
      render: (r) =>
        r.qualityStatus === 'Pending' ? (
          <button
            type="button"
            onClick={() => navigateTo('AG09')}
            className="text-xs font-medium text-[#0A6ED1] hover:underline inline-flex items-center gap-1"
          >
            <FileCheck2 className="w-3.5 h-3.5" /> Inspect in AG09
          </button>
        ) : (
          <span className="text-[11px] text-slate-400">Inspected</span>
        ),
    },
  ];

  const totalPoSpend = useMemo(
    () => data.purchaseOrders.filter((p) => p.status !== 'Cancelled' && p.status !== 'Rejected').reduce((s, p) => s + p.totalAmountInr, 0),
    [data.purchaseOrders]
  );

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-3.5 bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md">
          <p className="text-[11px] text-slate-500">Total Procurement Spend</p>
          <p className="text-xl font-semibold font-mono tabular-nums mt-1">{formatInr(totalPoSpend)}</p>
        </div>
        <div className="p-3.5 bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md">
          <p className="text-[11px] text-slate-500">Purchase Requisitions</p>
          <p className="text-xl font-semibold font-mono tabular-nums mt-1">{data.purchaseRequisitions.length}</p>
        </div>
        <div className="p-3.5 bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md">
          <p className="text-[11px] text-slate-500">Pending PO Approvals</p>
          <p className="text-xl font-semibold font-mono tabular-nums mt-1 text-amber-600">
            {data.purchaseOrders.filter((p) => p.status === 'Pending').length}
          </p>
        </div>
        <div className="p-3.5 bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md">
          <p className="text-[11px] text-slate-500">Goods Receipts (GRN)</p>
          <p className="text-xl font-semibold font-mono tabular-nums mt-1">{data.goodsReceipts.length}</p>
        </div>
      </div>

      {/* Pipeline Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md">
          {[
            { id: 'prs', label: `1. Requisitions (${data.purchaseRequisitions.length})` },
            { id: 'rfqs', label: `2. RFQ Comparison (${data.quotations.length})` },
            { id: 'pos', label: `3. Purchase Orders (${data.purchaseOrders.length})` },
            { id: 'grns', label: `4. Goods Receipts (${data.goodsReceipts.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as 'prs' | 'rfqs' | 'pos' | 'grns')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                tab === t.id
                  ? 'bg-[#0A6ED1] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1B283A]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {canWrite && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openPrModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[#D9E0E6] dark:border-[#223244] bg-white dark:bg-[#131D2B] rounded hover:bg-slate-50 dark:hover:bg-[#1B283A]"
            >
              <Plus className="w-3.5 h-3.5" /> New Requisition
            </button>
            <button
              type="button"
              onClick={openPoModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#0A6ED1] hover:bg-[#085CAF] text-white rounded"
            >
              <Plus className="w-3.5 h-3.5" /> Create Purchase Order
            </button>
          </div>
        )}
      </div>

      {tab === 'prs' && (
        <DataTable
          data={data.purchaseRequisitions}
          columns={prColumns}
          searchPlaceholder="Search PR number, material, department..."
          searchKeys={(r) => `${r.prNumber} ${r.materialName} ${r.department} ${r.requestedBy}`}
          statusFilterKey={(r) => r.status}
          statusOptions={['Pending', 'Approved', 'Completed', 'Rejected', 'Cancelled']}
        />
      )}

      {tab === 'rfqs' && (
        <DataTable
          data={data.quotations}
          columns={rfqColumns}
          searchPlaceholder="Search RFQ number, supplier, material..."
          searchKeys={(r) => `${r.rfqNumber} ${r.prNumber} ${r.supplierName} ${r.materialName}`}
          statusFilterKey={(r) => r.status}
          statusOptions={['Pending', 'Approved', 'Rejected']}
          toolbarExtra={
            canWrite ? (
              <button
                type="button"
                onClick={() => openRfqModal()}
                className="px-3 py-1.5 text-xs font-medium bg-[#0A6ED1] text-white rounded hover:bg-[#085CAF]"
              >
                + Log Vendor Quote
              </button>
            ) : undefined
          }
        />
      )}

      {tab === 'pos' && (
        <DataTable
          data={data.purchaseOrders}
          columns={poColumns}
          searchPlaceholder="Search PO number, supplier, farmer, material..."
          searchKeys={(r) => `${r.poNumber} ${r.supplierName} ${r.materialName} ${r.category}`}
          statusFilterKey={(r) => r.status}
          statusOptions={['Pending', 'Approved', 'Completed', 'Delayed', 'Rejected', 'Cancelled']}
        />
      )}

      {tab === 'grns' && (
        <DataTable
          data={data.goodsReceipts}
          columns={grnColumns}
          searchPlaceholder="Search GRN number, PO number, batch, warehouse..."
          searchKeys={(r) => `${r.grnNumber} ${r.poNumber} ${r.materialName} ${r.batchNumber} ${r.warehouseName}`}
          statusFilterKey={(r) => r.qualityStatus}
          statusOptions={['Pending', 'Approved', 'Rejected']}
        />
      )}

      {/* PR Modal */}
      <Modal open={prModal} onClose={() => setPrModal(false)} title="Create Purchase Requisition (PR)">
        <form onSubmit={(e) => void handleCreatePr(e)} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-medium mb-1">Material *</label>
            <select
              required
              value={prForm.materialId}
              onChange={(e) => setPrForm({ ...prForm, materialId: e.target.value })}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            >
              {data.materials.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.materialCode} · {m.name} ({m.unit})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">Quantity *</label>
              <input
                type="number"
                min="1"
                required
                value={prForm.quantity}
                onChange={(e) => setPrForm({ ...prForm, quantity: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Required Date *</label>
              <input
                type="date"
                required
                value={prForm.requiredDate}
                onChange={(e) => setPrForm({ ...prForm, requiredDate: e.target.value })}
                className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">Requesting Department</label>
              <input
                value={prForm.department}
                onChange={(e) => setPrForm({ ...prForm, department: e.target.value })}
                className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Priority</label>
              <select
                value={prForm.priority}
                onChange={(e) => setPrForm({ ...prForm, priority: e.target.value as PurchaseRequisition['priority'] })}
                className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
              >
                <option value="Standard">Standard</option>
                <option value="Urgent">Urgent</option>
                <option value="Critical">Critical</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-medium mb-1">Notes</label>
            <textarea
              rows={2}
              value={prForm.notes}
              onChange={(e) => setPrForm({ ...prForm, notes: e.target.value })}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPrModal(false)} className="px-4 py-2 rounded border border-[#D9E0E6] dark:border-[#223244]">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="px-4 py-2 rounded bg-[#0A6ED1] text-white font-medium hover:bg-[#085CAF]">
              Submit PR
            </button>
          </div>
        </form>
      </Modal>

      {/* RFQ Modal */}
      <Modal open={rfqModal} onClose={() => setRfqModal(false)} title="Record Vendor Quotation (RFQ)">
        <form onSubmit={(e) => void handleCreateRfq(e)} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-medium mb-1">Purchase Requisition *</label>
            <select
              required
              value={rfqForm.prId}
              onChange={(e) => setRfqForm({ ...rfqForm, prId: e.target.value })}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            >
              {data.purchaseRequisitions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.prNumber} · {p.materialName} ({p.quantity} {p.unit})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Supplier *</label>
            <select
              required
              value={rfqForm.supplierId}
              onChange={(e) => setRfqForm({ ...rfqForm, supplierId: e.target.value })}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            >
              {data.suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.supplierCode} · {s.name} (Score {s.overallScore})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block font-medium mb-1">Quoted Unit Price (₹) *</label>
              <input
                type="number"
                min="1"
                required
                value={rfqForm.quotedUnitPriceInr}
                onChange={(e) => setRfqForm({ ...rfqForm, quotedUnitPriceInr: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Delivery (Days)</label>
              <input
                type="number"
                min="1"
                value={rfqForm.deliveryDays}
                onChange={(e) => setRfqForm({ ...rfqForm, deliveryDays: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Moisture (%)</label>
              <input
                type="number"
                step="0.1"
                value={rfqForm.moisturePercent}
                onChange={(e) => setRfqForm({ ...rfqForm, moisturePercent: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setRfqModal(false)} className="px-4 py-2 rounded border border-[#D9E0E6] dark:border-[#223244]">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="px-4 py-2 rounded bg-[#0A6ED1] text-white font-medium">
              Save Quotation
            </button>
          </div>
        </form>
      </Modal>

      {/* Create PO Modal */}
      <Modal
        open={poModal}
        onClose={() => setPoModal(false)}
        title="Create Purchase Order (AG05)"
        subtitle="POs exceeding ₹5,00,000 automatically enter Pending Approval workflow."
      >
        <form onSubmit={(e) => void handleCreatePo(e)} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
          <div>
            <label className="block font-medium mb-1">Procurement Source</label>
            <select
              value={poForm.sourceType}
              onChange={(e) => {
                const src = e.target.value as 'Supplier' | 'Farmer';
                setPoForm({
                  ...poForm,
                  sourceType: src,
                  supplierId: src === 'Supplier' ? data.suppliers[0]?.id || '' : data.farmers[0]?.id || '',
                });
              }}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            >
              <option value="Supplier">Registered Supplier / Vendor</option>
              <option value="Farmer">Direct Farmer Procurement</option>
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">
              {poForm.sourceType === 'Supplier' ? 'Select Supplier *' : 'Select Farmer *'}
            </label>
            <select
              required
              value={poForm.supplierId}
              onChange={(e) => setPoForm({ ...poForm, supplierId: e.target.value })}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            >
              {poForm.sourceType === 'Supplier'
                ? data.suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.supplierCode} · {s.name}
                    </option>
                  ))
                : data.farmers.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.farmerCode} · {f.fullName} ({f.village})
                    </option>
                  ))}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Agricultural Material *</label>
            <select
              required
              value={poForm.materialId}
              onChange={(e) => {
                const mat = data.materials.find((m) => m.id === e.target.value);
                setPoForm({
                  ...poForm,
                  materialId: e.target.value,
                  unitPriceInr: mat?.standardPriceInr || poForm.unitPriceInr,
                  gstPercent: mat?.gstPercent ?? poForm.gstPercent,
                });
              }}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            >
              {data.materials.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.materialCode} · {m.name} ({m.unit})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Receiving Warehouse *</label>
            <select
              required
              value={poForm.warehouseId}
              onChange={(e) => setPoForm({ ...poForm, warehouseId: e.target.value })}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            >
              {data.warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.warehouseCode} · {w.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Quantity *</label>
            <input
              type="number"
              min="1"
              required
              value={poForm.quantity}
              onChange={(e) => setPoForm({ ...poForm, quantity: Number(e.target.value) })}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Negotiated Unit Price (₹) *</label>
            <input
              type="number"
              min="1"
              required
              value={poForm.unitPriceInr}
              onChange={(e) => setPoForm({ ...poForm, unitPriceInr: Number(e.target.value) })}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">GST % &amp; Quality Grade</label>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min="0"
                max="28"
                value={poForm.gstPercent}
                onChange={(e) => setPoForm({ ...poForm, gstPercent: Number(e.target.value) })}
                className="w-full px-2.5 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
              />
              <select
                value={poForm.qualityGrade}
                onChange={(e) => setPoForm({ ...poForm, qualityGrade: e.target.value })}
                className="w-full px-2.5 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
              >
                <option>Grade A</option>
                <option>Grade B</option>
                <option>FAQ Grade</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-medium mb-1">Expected Delivery Date</label>
            <input
              type="date"
              value={poForm.expectedDeliveryDate}
              onChange={(e) => setPoForm({ ...poForm, expectedDeliveryDate: e.target.value })}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>

          <div className="sm:col-span-2 p-3 rounded bg-[#F8FAFC] dark:bg-[#0F1722] border border-[#D9E0E6] dark:border-[#223244] flex items-center justify-between">
            <div>
              <p className="text-[11px] text-slate-500">Total PO Value (incl. GST)</p>
              <p className="text-sm font-mono font-semibold">{formatInr(poTotalPreview)}</p>
            </div>
            <span className={`text-xs font-medium ${poTotalPreview > PO_APPROVAL_THRESHOLD_INR ? 'text-amber-600' : 'text-emerald-600'}`}>
              {poTotalPreview > PO_APPROVAL_THRESHOLD_INR ? 'Requires Manager Approval (> ₹5L)' : 'Auto-Approved (< ₹5L)'}
            </span>
          </div>

          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPoModal(false)} className="px-4 py-2 rounded border border-[#D9E0E6] dark:border-[#223244]">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="px-4 py-2 rounded bg-[#0A6ED1] text-white font-medium hover:bg-[#085CAF]">
              {submitting ? 'Issuing PO...' : 'Issue Purchase Order'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Goods Receipt Modal */}
      <Modal
        open={Boolean(grnModal)}
        onClose={() => setGrnModal(null)}
        title={`Record Goods Receipt · ${grnModal?.poNumber}`}
        subtitle="Creates GRN and routes incoming lot to Quality Management (AG09) prior to stock release."
      >
        <form onSubmit={(e) => void handleRecordGrn(e)} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
          <div>
            <label className="block font-medium mb-1">Receiving Warehouse *</label>
            <select
              required
              value={grnForm.warehouseId}
              onChange={(e) => setGrnForm({ ...grnForm, warehouseId: e.target.value })}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            >
              {data.warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.warehouseCode} · {w.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Storage Bin</label>
            <select
              value={grnForm.binId}
              onChange={(e) => setGrnForm({ ...grnForm, binId: e.target.value })}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            >
              <option value="">Auto-assign bin</option>
              {data.storageBins
                .filter((b) => b.warehouseId === grnForm.warehouseId)
                .map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.binCode} ({b.zone})
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Received Quantity ({grnModal?.unit}) *</label>
            <input
              type="number"
              min="1"
              required
              value={grnForm.receivedQty}
              onChange={(e) => setGrnForm({ ...grnForm, receivedQty: Number(e.target.value) })}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Batch Number *</label>
            <input
              required
              value={grnForm.batchNumber}
              onChange={(e) => setGrnForm({ ...grnForm, batchNumber: e.target.value })}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Expiry Date</label>
            <input
              type="date"
              value={grnForm.expiryDate}
              onChange={(e) => setGrnForm({ ...grnForm, expiryDate: e.target.value })}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Incoming Moisture (%)</label>
            <input
              type="number"
              step="0.1"
              value={grnForm.moisturePercent}
              onChange={(e) => setGrnForm({ ...grnForm, moisturePercent: Number(e.target.value) })}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setGrnModal(null)} className="px-4 py-2 rounded border border-[#D9E0E6] dark:border-[#223244]">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="px-4 py-2 rounded bg-[#0A6ED1] text-white font-medium hover:bg-[#085CAF]">
              {submitting ? 'Recording...' : 'Post GRN & Send to QMS'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
