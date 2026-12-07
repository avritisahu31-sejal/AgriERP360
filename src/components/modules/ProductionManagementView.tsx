import React, { useMemo, useState } from 'react';
import { CheckCircle2, Factory, Layers, Play, Plus, XCircle } from 'lucide-react';
import { canRoleWrite } from '../../config/roles';
import { useErp } from '../../context/ErpContext';
import {
  completeProductionOrderWorkflow,
  createEntity,
  issueMaterialsToProductionWorkflow,
  updateEntity,
} from '../../services/erpService';
import { BillOfMaterials, ProductionOrder } from '../../types/erp';
import { formatInr, formatNumber, generateDocId, todayIso } from '../../utils/formatters';
import { ColumnDef, DataTable } from '../common/DataTable';
import { Modal } from '../common/Modal';
import { StatusBadge } from '../common/StatusBadge';

const MILLING_STAGES = [
  'Scheduled',
  'Cleaning & Pre-Sorting',
  'Dehusking / Conditioning',
  'Milling & Extraction',
  'Polishing & Grading',
  'Packaging & Finished Goods Putaway',
];

export const ProductionManagementView: React.FC = () => {
  const { data, activeRole, actor, notify } = useErp();
  const canWrite = canRoleWrite(activeRole, 'AG10');

  const [tab, setTab] = useState<'orders' | 'boms'>('orders');
  const [orderModal, setOrderModal] = useState(false);
  const [bomModal, setBomModal] = useState(false);
  const [completeModal, setCompleteModal] = useState<ProductionOrder | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [orderForm, setOrderForm] = useState({
    bomId: '',
    warehouseId: '',
    plannedQty: 100,
    dueDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
  });

  const [bomForm, setBomForm] = useState({
    productName: '',
    finishedMaterialId: '',
    rawMaterialId: '',
    rawQtyPerUnit: 1.45,
    outputUnit: 'QTL',
    byProductName: 'Rice Bran / Husk',
    byProductRatio: 0.18,
    processSteps: 'Cleaning -> Dehusking -> Milling -> Polishing -> Grading -> Packaging',
    standardCostPerUnit: 3400,
  });

  const [completeForm, setCompleteForm] = useState({
    actualOutputQty: 100,
    wastageQty: 4,
  });

  const stats = useMemo(() => {
    const activeCount = data.productionOrders.filter(
      (o) => o.status === 'In Progress' || o.status === 'Pending'
    ).length;
    const totalOutput = data.productionOrders.reduce((s, o) => s + o.actualOutputQty, 0);
    const completed = data.productionOrders.filter((o) => o.status === 'Completed');
    const avgEff =
      completed.length > 0
        ? completed.reduce((s, o) => s + o.efficiencyPercent, 0) / completed.length
        : 0;
    const avgWastage =
      completed.length > 0
        ? completed.reduce((s, o) => s + o.wastagePercent, 0) / completed.length
        : 0;
    return { activeCount, totalOutput, avgEff, avgWastage };
  }, [data.productionOrders]);

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    const bom = data.boms.find((b) => b.id === orderForm.bomId);
    const wh = data.warehouses.find((w) => w.id === orderForm.warehouseId) || data.warehouses[0];
    if (!bom || !wh) return;
    setSubmitting(true);
    try {
      const plannedQty = Number(orderForm.plannedQty);
      const rawReq = Number((plannedQty * bom.rawQtyPerUnit).toFixed(2));
      const orderNumber = `PROD-2026-${301 + data.productionOrders.length + Math.floor(Math.random() * 50)}`;
      await createEntity<ProductionOrder>(
        'production_orders',
        {
          id: generateDocId('PRD'),
          orderNumber,
          bomId: bom.id,
          bomCode: bom.bomCode,
          productName: bom.productName,
          finishedMaterialId: bom.finishedMaterialId,
          rawMaterialId: bom.rawMaterialId,
          rawMaterialName: bom.rawMaterialName,
          warehouseId: wh.id,
          plannedQty,
          rawMaterialRequiredQty: rawReq,
          rawMaterialConsumedQty: 0,
          actualOutputQty: 0,
          byProductQty: 0,
          wastageQty: 0,
          wastagePercent: 0,
          efficiencyPercent: 0,
          productionCostInr: Number((plannedQty * bom.standardCostPerUnit).toFixed(2)),
          currentStage: 'Scheduled',
          startDate: todayIso(),
          dueDate: orderForm.dueDate,
          materialsIssued: false,
          status: 'Pending',
        },
        actor,
        {
          module: 'Production Management',
          action: 'CREATE_PROD_ORDER',
          entityType: 'ProductionOrder',
          summary: `Created ${orderNumber} for ${plannedQty} ${bom.outputUnit} ${bom.productName}`,
        }
      );
      notify('success', `Production Order ${orderNumber} scheduled.`);
      setOrderModal(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to create production order.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateBom = async (e: React.FormEvent) => {
    e.preventDefault();
    const fin = data.materials.find((m) => m.id === bomForm.finishedMaterialId);
    const raw = data.materials.find((m) => m.id === bomForm.rawMaterialId);
    if (!fin || !raw) return;
    setSubmitting(true);
    try {
      const bomCode = `BOM-${Math.floor(100 + Math.random() * 899)}`;
      await createEntity<BillOfMaterials>(
        'bills_of_materials',
        {
          id: generateDocId('BOM'),
          bomCode,
          productName: bomForm.productName.trim() || fin.name,
          finishedMaterialId: fin.id,
          rawMaterialId: raw.id,
          rawMaterialName: raw.name,
          rawQtyPerUnit: Number(bomForm.rawQtyPerUnit),
          outputUnit: bomForm.outputUnit,
          byProductName: bomForm.byProductName.trim(),
          byProductRatio: Number(bomForm.byProductRatio),
          processSteps: bomForm.processSteps.trim(),
          standardCostPerUnit: Number(bomForm.standardCostPerUnit),
          status: 'Active',
        },
        actor,
        {
          module: 'Production Management',
          action: 'CREATE_BOM',
          entityType: 'BillOfMaterials',
          summary: `Created ${bomCode} (${fin.name} from ${raw.name})`,
        }
      );
      notify('success', `Bill of Materials ${bomCode} created.`);
      setBomModal(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to create BOM.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleIssueMaterials = async (order: ProductionOrder) => {
    try {
      const rawInv =
        data.inventory.find(
          (i) => i.materialId === order.rawMaterialId && i.warehouseId === order.warehouseId
        ) || data.inventory.find((i) => i.materialId === order.rawMaterialId);
      await issueMaterialsToProductionWorkflow(order, rawInv, actor);
      notify('success', `Raw materials issued for ${order.orderNumber}.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Material issue failed.');
    }
  };

  const handleAdvanceStage = async (order: ProductionOrder, stage: string) => {
    try {
      await updateEntity(
        'production_orders',
        order.id,
        { currentStage: stage },
        actor,
        {
          module: 'Production Management',
          action: 'UPDATE_MILLING_STAGE',
          entityType: 'ProductionOrder',
          summary: `${order.orderNumber} moved to stage: ${stage}`,
        }
      );
      notify('info', `${order.orderNumber} stage updated to ${stage}.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Stage update failed.');
    }
  };

  const handleCancelOrder = async (order: ProductionOrder) => {
    try {
      await updateEntity(
        'production_orders',
        order.id,
        { status: 'Cancelled' },
        actor,
        {
          module: 'Production Management',
          action: 'CANCEL_PROD_ORDER',
          entityType: 'ProductionOrder',
          summary: `Cancelled production order ${order.orderNumber} (${order.productName})`,
        }
      );
      notify('info', `Production order ${order.orderNumber} cancelled.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Cancellation failed.');
    }
  };

  const handleCompleteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completeModal) return;
    setSubmitting(true);
    try {
      const bom = data.boms.find((b) => b.id === completeModal.bomId);
      const finishedMaterial = data.materials.find(
        (m) => m.id === completeModal.finishedMaterialId
      );
      const warehouse =
        data.warehouses.find((w) => w.id === completeModal.warehouseId) || data.warehouses[0];
      const finishedInventory = warehouse
        ? data.inventory.find(
            (i) =>
              i.materialId === completeModal.finishedMaterialId &&
              i.warehouseId === warehouse.id
          )
        : undefined;

      await completeProductionOrderWorkflow(
        {
          order: completeModal,
          bom,
          actualOutputQty: Number(completeForm.actualOutputQty),
          wastageQty: Number(completeForm.wastageQty),
          finishedInventory,
          finishedMaterial,
          warehouse,
        },
        actor
      );
      notify(
        'success',
        `Production ${completeModal.orderNumber} completed. Finished goods added to inventory.`
      );
      setCompleteModal(null);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Completion failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const orderColumns: ColumnDef<ProductionOrder>[] = [
    {
      key: 'order',
      header: 'Order / BOM',
      sortValue: (o) => o.orderNumber,
      render: (o) => (
        <div>
          <p className="font-mono font-semibold text-[#0A6ED1] dark:text-[#4DB1FF]">
            {o.orderNumber}
          </p>
          <p className="text-[11px] text-slate-500">
            {o.bomCode} · Due {o.dueDate}
          </p>
        </div>
      ),
    },
    {
      key: 'product',
      header: 'Finished Product & Raw Input',
      sortValue: (o) => o.productName,
      render: (o) => (
        <div>
          <p className="font-medium">{o.productName}</p>
          <p className="text-[11px] text-slate-500">
            Input: {formatNumber(o.rawMaterialRequiredQty)} {o.rawMaterialName}
          </p>
        </div>
      ),
    },
    {
      key: 'stage',
      header: 'Processing Stage',
      render: (o) =>
        canWrite && o.status === 'In Progress' ? (
          <select
            value={o.currentStage}
            onChange={(e) => handleAdvanceStage(o, e.target.value)}
            className="px-2 py-1 text-xs border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
          >
            {MILLING_STAGES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        ) : (
          <span className="text-xs text-slate-600 dark:text-slate-300">{o.currentStage}</span>
        ),
    },
    {
      key: 'qty',
      header: 'Planned / Actual Output',
      align: 'right',
      sortValue: (o) => o.plannedQty,
      render: (o) => (
        <div className="text-right font-mono">
          <p className="font-semibold">
            {formatNumber(o.actualOutputQty)} / {formatNumber(o.plannedQty)}
          </p>
          {o.byProductQty > 0 && (
            <p className="text-[10px] text-slate-500">By-prod: {formatNumber(o.byProductQty)}</p>
          )}
        </div>
      ),
    },
    {
      key: 'eff',
      header: 'Eff / Wastage',
      align: 'right',
      render: (o) => (
        <span className="font-mono text-xs">
          {o.efficiencyPercent > 0 ? `${o.efficiencyPercent}% / ${o.wastagePercent}%` : '-'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (o) => o.status,
      render: (o) => <StatusBadge status={o.status} />,
    },
    {
      key: 'actions',
      header: 'Workflow',
      align: 'right',
      render: (o) =>
        canWrite && o.status !== 'Completed' && o.status !== 'Cancelled' ? (
          <div className="inline-flex items-center gap-1.5">
            {!o.materialsIssued && (
              <button
                type="button"
                onClick={() => handleIssueMaterials(o)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-amber-600 hover:bg-amber-700 text-white rounded"
              >
                <Play className="w-3 h-3" /> Issue Raw
              </button>
            )}
            {o.materialsIssued && (
              <button
                type="button"
                onClick={() => {
                  setCompleteForm({
                    actualOutputQty: o.plannedQty,
                    wastageQty: Number((o.plannedQty * 0.03).toFixed(1)),
                  });
                  setCompleteModal(o);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-emerald-600 hover:bg-emerald-700 text-white rounded"
              >
                <CheckCircle2 className="w-3 h-3" /> Complete
              </button>
            )}
            <button
              type="button"
              onClick={() => handleCancelOrder(o)}
              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium border border-red-300 text-red-600 hover:bg-red-50 dark:border-red-900 dark:hover:bg-red-950/40 rounded"
            >
              <XCircle className="w-3 h-3" /> Cancel
            </button>
          </div>
        ) : (
          <span className="text-[11px] text-slate-400">Closed</span>
        ),
    },
  ];

  const bomColumns: ColumnDef<BillOfMaterials>[] = [
    {
      key: 'code',
      header: 'BOM Code',
      sortValue: (b) => b.bomCode,
      render: (b) => <span className="font-mono font-semibold text-[#0A6ED1]">{b.bomCode}</span>,
    },
    {
      key: 'prod',
      header: 'Finished Product',
      sortValue: (b) => b.productName,
      render: (b) => (
        <div>
          <p className="font-medium">{b.productName}</p>
          <p className="text-[11px] text-slate-500">{b.processSteps}</p>
        </div>
      ),
    },
    {
      key: 'raw',
      header: 'Raw Material Input Ratio',
      render: (b) => (
        <span className="font-mono text-xs">
          {b.rawQtyPerUnit} × {b.rawMaterialName} / {b.outputUnit}
        </span>
      ),
    },
    {
      key: 'byprod',
      header: 'By-Product Yield',
      render: (b) => (
        <span className="text-xs">
          {b.byProductName} ({(b.byProductRatio * 100).toFixed(0)}%)
        </span>
      ),
    },
    {
      key: 'cost',
      header: 'Std Cost / Unit',
      align: 'right',
      render: (b) => <span className="font-mono">{formatInr(b.standardCostPerUnit)}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (b) => <StatusBadge status={b.status} />,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-[#1D2D3E] dark:text-white">
            Food Processing & Milling Production (AG10)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Bill of Materials (BOM), milling batch execution, raw material inventory issue, by-product recovery & efficiency.
          </p>
        </div>
        {canWrite && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setBomForm((f) => ({
                  ...f,
                  finishedMaterialId: data.materials[0]?.id || '',
                  rawMaterialId: data.materials[1]?.id || data.materials[0]?.id || '',
                }));
                setBomModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded border border-[#D9E0E6] dark:border-[#223244] bg-white dark:bg-[#131D2B] hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Layers className="w-3.5 h-3.5" /> New BOM
            </button>
            <button
              type="button"
              onClick={() => {
                setOrderForm((f) => ({
                  ...f,
                  bomId: data.boms[0]?.id || '',
                  warehouseId: data.warehouses[0]?.id || '',
                }));
                setOrderModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#0A6ED1] hover:bg-[#085CAF] text-white rounded"
            >
              <Plus className="w-3.5 h-3.5" /> Create Production Order
            </button>
          </div>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Active / Scheduled Runs</p>
          <p className="text-xl font-bold font-mono tabular-nums text-[#0A6ED1] dark:text-[#4DB1FF] mt-1">
            {stats.activeCount}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">{data.boms.length} active BOM recipes</p>
        </div>
        <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Processed Finished Output</p>
          <p className="text-xl font-bold font-mono tabular-nums mt-1">
            {formatNumber(stats.totalOutput)} QTL
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Posted to finished stock</p>
        </div>
        <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Avg Mill Yield Efficiency</p>
          <p className="text-xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
            {stats.avgEff.toFixed(1)}%
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Actual vs Planned output</p>
        </div>
        <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Avg Process Wastage</p>
          <p className="text-xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-1">
            {stats.avgWastage.toFixed(2)}%
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Moisture & husk loss</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-[#D9E0E6] dark:border-[#223244]">
        <button
          type="button"
          onClick={() => setTab('orders')}
          className={`px-4 py-2 text-xs font-medium border-b-2 ${
            tab === 'orders'
              ? 'border-[#0A6ED1] text-[#0A6ED1] dark:text-[#4DB1FF]'
              : 'border-transparent text-slate-500'
          }`}
        >
          Production Orders ({data.productionOrders.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('boms')}
          className={`px-4 py-2 text-xs font-medium border-b-2 ${
            tab === 'boms'
              ? 'border-[#0A6ED1] text-[#0A6ED1] dark:text-[#4DB1FF]'
              : 'border-transparent text-slate-500'
          }`}
        >
          Bills of Materials ({data.boms.length})
        </button>
      </div>

      {tab === 'orders' && (
        <DataTable
          data={data.productionOrders}
          columns={orderColumns}
          searchPlaceholder="Search order no, product, raw material..."
          searchKeys={(o) => `${o.orderNumber} ${o.productName} ${o.rawMaterialName} ${o.bomCode}`}
          statusFilterKey={(o) => o.status}
          statusOptions={['Pending', 'In Progress', 'Completed', 'Delayed', 'Cancelled']}
        />
      )}

      {tab === 'boms' && (
        <DataTable
          data={data.boms}
          columns={bomColumns}
          searchPlaceholder="Search BOM code, product, raw material..."
          searchKeys={(b) => `${b.bomCode} ${b.productName} ${b.rawMaterialName}`}
        />
      )}

      {/* Create Production Order Modal */}
      <Modal
        open={orderModal}
        onClose={() => setOrderModal(false)}
        title="Schedule Food Processing / Milling Run"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateOrder} className="space-y-3 text-xs">
          <div>
            <label className="block font-medium mb-1">Bill of Materials (Recipe) *</label>
            <select
              required
              value={orderForm.bomId}
              onChange={(e) => setOrderForm((f) => ({ ...f, bomId: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            >
              {data.boms.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.bomCode} — {b.productName} (Input: {b.rawQtyPerUnit}× {b.rawMaterialName})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Processing / Putaway Warehouse *</label>
            <select
              required
              value={orderForm.warehouseId}
              onChange={(e) => setOrderForm((f) => ({ ...f, warehouseId: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            >
              {data.warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.city})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">Planned Output Qty</label>
              <input
                type="number"
                min="1"
                required
                value={orderForm.plannedQty}
                onChange={(e) =>
                  setOrderForm((f) => ({ ...f, plannedQty: Number(e.target.value) }))
                }
                className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Target Due Date</label>
              <input
                type="date"
                required
                value={orderForm.dueDate}
                onChange={(e) => setOrderForm((f) => ({ ...f, dueDate: e.target.value }))}
                className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setOrderModal(false)}
              className="px-4 py-2 rounded border border-[#D9E0E6] dark:border-[#223244]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#0A6ED1] hover:bg-[#085CAF] text-white font-medium disabled:opacity-50"
            >
              <Factory className="w-3.5 h-3.5" />
              {submitting ? 'Scheduling...' : 'Create Order'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Complete Production Order Modal */}
      <Modal
        open={Boolean(completeModal)}
        onClose={() => setCompleteModal(null)}
        title={`Complete Production Run — ${completeModal?.orderNumber || ''}`}
        subtitle={
          completeModal
            ? `${completeModal.productName} · Planned: ${completeModal.plannedQty}`
            : undefined
        }
        maxWidth="max-w-md"
      >
        {completeModal && (
          <form onSubmit={handleCompleteSubmit} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium mb-1">Actual Finished Output *</label>
                <input
                  type="number"
                  min="1"
                  step="0.1"
                  required
                  value={completeForm.actualOutputQty}
                  onChange={(e) =>
                    setCompleteForm((f) => ({ ...f, actualOutputQty: Number(e.target.value) }))
                  }
                  className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Process Wastage Qty</label>
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  required
                  value={completeForm.wastageQty}
                  onChange={(e) =>
                    setCompleteForm((f) => ({ ...f, wastageQty: Number(e.target.value) }))
                  }
                  className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
                />
              </div>
            </div>
            <div className="p-3 rounded bg-[#F5F6F7] dark:bg-[#0F1722] border border-[#D9E0E6] dark:border-[#223244] space-y-1">
              <p>
                Projected Efficiency:{' '}
                <strong className="font-mono">
                  {((completeForm.actualOutputQty / Math.max(1, completeModal.plannedQty)) * 100).toFixed(1)}%
                </strong>
              </p>
              <p className="text-slate-500">
                Completing automatically posts finished goods into Inventory & generates a fresh FEFO Batch.
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCompleteModal(null)}
                className="px-4 py-2 rounded border border-[#D9E0E6] dark:border-[#223244]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-medium disabled:opacity-50"
              >
                {submitting ? 'Completing...' : 'Post Finished Goods'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* New BOM Modal */}
      <Modal
        open={bomModal}
        onClose={() => setBomModal(false)}
        title="Define New Bill of Materials (BOM)"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleCreateBom} className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="md:col-span-2">
            <label className="block font-medium mb-1">Finished Product Title *</label>
            <input
              type="text"
              required
              placeholder="e.g., Cold-Pressed Mustard Oil"
              value={bomForm.productName}
              onChange={(e) => setBomForm((f) => ({ ...f, productName: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Finished Material SKU *</label>
            <select
              required
              value={bomForm.finishedMaterialId}
              onChange={(e) => setBomForm((f) => ({ ...f, finishedMaterialId: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            >
              {data.materials.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Primary Raw Material *</label>
            <select
              required
              value={bomForm.rawMaterialId}
              onChange={(e) => setBomForm((f) => ({ ...f, rawMaterialId: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            >
              {data.materials.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Raw Qty per Output Unit</label>
            <input
              type="number"
              step="0.01"
              min="0.1"
              value={bomForm.rawQtyPerUnit}
              onChange={(e) => setBomForm((f) => ({ ...f, rawQtyPerUnit: Number(e.target.value) }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">By-Product Name</label>
            <input
              type="text"
              value={bomForm.byProductName}
              onChange={(e) => setBomForm((f) => ({ ...f, byProductName: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">By-Product Yield Ratio</label>
            <input
              type="number"
              step="0.01"
              min="0"
              max="0.9"
              value={bomForm.byProductRatio}
              onChange={(e) => setBomForm((f) => ({ ...f, byProductRatio: Number(e.target.value) }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Standard Cost / Unit (INR)</label>
            <input
              type="number"
              min="1"
              value={bomForm.standardCostPerUnit}
              onChange={(e) =>
                setBomForm((f) => ({ ...f, standardCostPerUnit: Number(e.target.value) }))
              }
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Output Unit</label>
            <select
              value={bomForm.outputUnit}
              onChange={(e) => setBomForm((f) => ({ ...f, outputUnit: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            >
              <option value="QTL">QTL (Quintal)</option>
              <option value="MT">MT (Metric Tonne)</option>
              <option value="KG">KG (Kilogram)</option>
              <option value="L">L (Litre)</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block font-medium mb-1">Process Routing Steps</label>
            <input
              type="text"
              value={bomForm.processSteps}
              onChange={(e) => setBomForm((f) => ({ ...f, processSteps: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div className="md:col-span-2 flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setBomModal(false)}
              className="px-4 py-2 rounded border border-[#D9E0E6] dark:border-[#223244]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded bg-[#0A6ED1] hover:bg-[#085CAF] text-white font-medium disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Save BOM'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
