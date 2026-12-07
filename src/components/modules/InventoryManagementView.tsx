import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Boxes,
  Edit3,
  Layers,
  PackageMinus,
  Plus,
  SlidersHorizontal,
} from 'lucide-react';
import { canRoleWrite } from '../../config/roles';
import { useErp } from '../../context/ErpContext';
import {
  calculateAvailableStock,
  createEntity,
  inventoryMovementWorkflow,
  updateEntity,
} from '../../services/erpService';
import { InventoryBalance, InventoryBatch, Material, UnitOfMeasure } from '../../types/erp';
import {
  daysUntil,
  formatInr,
  formatInrCompact,
  formatNumber,
  generateDocId,
  todayIso,
} from '../../utils/formatters';
import { ColumnDef, DataTable } from '../common/DataTable';
import { Modal } from '../common/Modal';
import { StatusBadge } from '../common/StatusBadge';

export const InventoryManagementView: React.FC = () => {
  const { data, activeRole, actor, notify } = useErp();
  const canWrite = canRoleWrite(activeRole, 'AG07');
  const canOverrideNegative =
    activeRole === 'System Administrator' || activeRole === 'Inventory Manager';

  const [tab, setTab] = useState<'balances' | 'batches' | 'materials' | 'abcfsn'>('balances');
  const [movementModal, setMovementModal] = useState<{
    type: 'issue' | 'transfer' | 'adjustment';
    inv: InventoryBalance;
  } | null>(null);
  const [materialModal, setMaterialModal] = useState(false);
  const [editingMaterial, setEditingMaterial] = useState<Material | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [moveForm, setMoveForm] = useState({
    quantity: 10,
    targetWarehouseId: '',
    reason: '',
    allowNegativeOverride: false,
  });

  const [matForm, setMatForm] = useState({
    name: '',
    category: 'Grains & Cereals',
    unit: 'QTL' as UnitOfMeasure,
    standardPriceInr: 2500,
    gstPercent: 5,
    safetyStock: 30,
    reorderLevel: 80,
    minStock: 25,
    maxStock: 2000,
    perishable: false,
    tempSensitive: false,
    abcClass: 'B' as Material['abcClass'],
    fsnClass: 'F' as Material['fsnClass'],
    status: 'Active' as Material['status'],
    initialWarehouseId: '',
    initialOpeningStock: 100,
  });

  const stats = useMemo(() => {
    const totalValuation = data.inventory.reduce((s, i) => s + i.valuationInr, 0);
    const lowStockCount = data.inventory.filter((i) => i.availableStock <= i.reorderLevel).length;
    const nearExpiryCount = data.inventoryBatches.filter(
      (b) => b.quantity > 0 && daysUntil(b.expiryDate) <= 14
    ).length;
    const avgTurnover =
      data.inventory.length > 0
        ? data.inventory.reduce((s, i) => s + i.turnoverRatio, 0) / data.inventory.length
        : 0;
    return { totalValuation, lowStockCount, nearExpiryCount, avgTurnover };
  }, [data.inventory, data.inventoryBatches]);

  const sortedBatchesFefo = useMemo(
    () =>
      [...data.inventoryBatches].sort((a, b) => a.expiryDate.localeCompare(b.expiryDate)),
    [data.inventoryBatches]
  );

  const openMovement = (
    type: 'issue' | 'transfer' | 'adjustment',
    inv: InventoryBalance
  ) => {
    const otherWh = data.warehouses.find((w) => w.id !== inv.warehouseId);
    setMoveForm({
      quantity:
        type === 'adjustment'
          ? 5
          : inv.availableStock > 0
          ? Math.min(25, inv.availableStock)
          : 1,
      targetWarehouseId: otherWh?.id || '',
      reason:
        type === 'issue'
          ? 'Operational material consumption'
          : type === 'transfer'
          ? 'Inter-depot stock rebalancing'
          : 'Physical cycle count reconciliation',
      allowNegativeOverride: false,
    });
    setMovementModal({ type, inv });
  };

  const handleMovementSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!movementModal) return;
    setSubmitting(true);
    try {
      const { type, inv } = movementModal;
      const targetWh =
        type === 'transfer'
          ? data.warehouses.find((w) => w.id === moveForm.targetWarehouseId)
          : undefined;
      const targetInv =
        type === 'transfer' && targetWh
          ? data.inventory.find(
              (i) => i.materialId === inv.materialId && i.warehouseId === targetWh.id
            )
          : undefined;

      if (type === 'transfer' && !targetWh) {
        throw new Error('Select a destination warehouse for stock transfer.');
      }

      await inventoryMovementWorkflow(
        {
          type,
          sourceInv: inv,
          targetInv,
          targetWarehouse: targetWh,
          quantity: Number(moveForm.quantity),
          allowNegativeOverride: canOverrideNegative && moveForm.allowNegativeOverride,
          reason: moveForm.reason,
        },
        actor
      );
      notify(
        'success',
        `Inventory ${type} completed for ${inv.materialName} (${inv.warehouseName}).`
      );
      setMovementModal(null);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Stock movement failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const openNewMaterial = () => {
    setEditingMaterial(null);
    setMatForm({
      name: '',
      category: 'Grains & Cereals',
      unit: 'QTL',
      standardPriceInr: 2500,
      gstPercent: 5,
      safetyStock: 30,
      reorderLevel: 80,
      minStock: 25,
      maxStock: 2000,
      perishable: false,
      tempSensitive: false,
      abcClass: 'B',
      fsnClass: 'F',
      status: 'Active',
      initialWarehouseId: data.warehouses[0]?.id || '',
      initialOpeningStock: 100,
    });
    setMaterialModal(true);
  };

  const openEditMaterial = (mat: Material) => {
    setEditingMaterial(mat);
    setMatForm({
      name: mat.name,
      category: mat.category,
      unit: mat.unit,
      standardPriceInr: mat.standardPriceInr,
      gstPercent: mat.gstPercent,
      safetyStock: mat.safetyStock,
      reorderLevel: mat.reorderLevel,
      minStock: mat.minStock,
      maxStock: mat.maxStock,
      perishable: mat.perishable,
      tempSensitive: mat.tempSensitive,
      abcClass: mat.abcClass,
      fsnClass: mat.fsnClass,
      status: mat.status,
      initialWarehouseId: data.warehouses[0]?.id || '',
      initialOpeningStock: 0,
    });
    setMaterialModal(true);
  };

  const handleSaveMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matForm.name.trim()) return;
    setSubmitting(true);
    try {
      if (editingMaterial) {
        const isSysAdmin = activeRole === 'System Administrator';
        const patch: Partial<Material> = {
          name: matForm.name.trim(),
          standardPriceInr: Number(matForm.standardPriceInr),
          gstPercent: Number(matForm.gstPercent),
          safetyStock: Number(matForm.safetyStock),
          reorderLevel: Number(matForm.reorderLevel),
          minStock: Number(matForm.minStock),
          maxStock: Number(matForm.maxStock),
          abcClass: matForm.abcClass,
          fsnClass: matForm.fsnClass,
          status: matForm.status,
        };
        if (isSysAdmin) {
          patch.category = matForm.category;
          patch.unit = matForm.unit;
          patch.perishable = matForm.perishable;
          patch.tempSensitive = matForm.tempSensitive;
        }
        await updateEntity('materials', editingMaterial.id, patch, actor, {
          module: 'Inventory Management',
          action: 'UPDATE_MATERIAL',
          entityType: 'Material',
          summary: `Updated Material ${editingMaterial.materialCode} — ${matForm.name.trim()}`,
        });
        notify('success', `Material ${editingMaterial.materialCode} updated.`);
      } else {
        const matId = generateDocId('MAT');
        const materialCode = `MAT-${Math.floor(1000 + Math.random() * 8999)}`;
        await createEntity<Material>(
          'materials',
          {
            id: matId,
            materialCode,
            name: matForm.name.trim(),
            category: matForm.category,
            unit: matForm.unit,
            standardPriceInr: Number(matForm.standardPriceInr),
            gstPercent: Number(matForm.gstPercent),
            safetyStock: Number(matForm.safetyStock),
            reorderLevel: Number(matForm.reorderLevel),
            minStock: Number(matForm.minStock),
            maxStock: Number(matForm.maxStock),
            perishable: matForm.perishable,
            tempSensitive: matForm.tempSensitive,
            abcClass: matForm.abcClass,
            fsnClass: matForm.fsnClass,
            status: 'Active',
          },
          actor,
          {
            module: 'Inventory Management',
            action: 'CREATE_MATERIAL',
            entityType: 'Material',
            summary: `Created Material ${materialCode} — ${matForm.name.trim()}`,
          }
        );

        const wh = data.warehouses.find((w) => w.id === matForm.initialWarehouseId) || data.warehouses[0];
        if (wh && Number(matForm.initialOpeningStock) > 0) {
          const openQty = Number(matForm.initialOpeningStock);
          await createEntity<InventoryBalance>(
            'inventory',
            {
              id: generateDocId('INV'),
              materialId: matId,
              materialCode,
              materialName: matForm.name.trim(),
              category: matForm.category,
              warehouseId: wh.id,
              warehouseName: wh.name,
              unit: matForm.unit,
              openingStock: openQty,
              goodsReceived: 0,
              transfersIn: 0,
              goodsIssued: 0,
              transfersOut: 0,
              adjustmentQty: 0,
              availableStock: openQty,
              unitCostInr: Number(matForm.standardPriceInr),
              valuationInr: Number((openQty * Number(matForm.standardPriceInr)).toFixed(2)),
              reorderLevel: Number(matForm.reorderLevel),
              safetyStock: Number(matForm.safetyStock),
              abcClass: matForm.abcClass,
              fsnClass: matForm.fsnClass,
              turnoverRatio: 3.5,
              lastMovementDate: todayIso(),
            },
            actor
          );

          await createEntity<InventoryBatch>(
            'inventory_batches',
            {
              id: generateDocId('BCH'),
              batchNumber: `BCH-${Math.floor(10000 + Math.random() * 89999)}`,
              lotNumber: `LOT-OPEN-${Math.floor(100 + Math.random() * 899)}`,
              materialId: matId,
              materialName: matForm.name.trim(),
              warehouseId: wh.id,
              warehouseName: wh.name,
              binCode: 'RECV-01',
              quantity: openQty,
              unit: matForm.unit,
              receivedDate: todayIso(),
              expiryDate: new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10),
              temperatureC: wh.temperatureC,
              moisturePercent: 11.5,
              qualityGrade: 'Grade A',
              qualityStatus: 'Approved',
              status: 'Active',
            },
            actor
          );
        }

        notify('success', `Material ${materialCode} registered in Material Master.`);
      }
      setMaterialModal(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Material save failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const invColumns: ColumnDef<InventoryBalance>[] = [
    {
      key: 'material',
      header: 'Material',
      sortValue: (r) => r.materialName,
      render: (r) => (
        <div>
          <p className="font-semibold text-[#1D2D3E] dark:text-slate-100">{r.materialName}</p>
          <p className="text-[11px] font-mono text-slate-500">
            {r.materialCode} · {r.category}
          </p>
        </div>
      ),
    },
    {
      key: 'warehouse',
      header: 'Warehouse',
      sortValue: (r) => r.warehouseName,
      render: (r) => <span className="text-xs">{r.warehouseName}</span>,
    },
    {
      key: 'ledger',
      header: 'Open / Rec / Iss / Adj',
      align: 'right',
      render: (r) => (
        <span className="text-[11px] font-mono text-slate-500">
          {formatNumber(r.openingStock)} / +{formatNumber(r.goodsReceived + r.transfersIn)} / -
          {formatNumber(r.goodsIssued + r.transfersOut)} / {r.adjustmentQty >= 0 ? '+' : ''}
          {formatNumber(r.adjustmentQty)}
        </span>
      ),
    },
    {
      key: 'available',
      header: 'Available Stock',
      align: 'right',
      sortValue: (r) => r.availableStock,
      render: (r) => {
        const computed = calculateAvailableStock(r);
        const low = computed <= r.reorderLevel;
        return (
          <div className="text-right">
            <span
              className={`font-mono font-semibold ${
                low ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {formatNumber(computed)} {r.unit}
            </span>
            {low && (
              <p className="text-[10px] text-amber-600 dark:text-amber-400">
                Below Reorder ({formatNumber(r.reorderLevel)})
              </p>
            )}
          </div>
        );
      },
    },
    {
      key: 'valuation',
      header: 'Valuation (INR)',
      align: 'right',
      sortValue: (r) => r.valuationInr,
      render: (r) => <span className="font-mono font-medium">{formatInr(r.valuationInr)}</span>,
    },
    {
      key: 'class',
      header: 'ABC / FSN',
      render: (r) => (
        <span className="font-mono text-xs font-medium text-slate-700 dark:text-slate-300">
          {r.abcClass} · {r.fsnClass}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Movements',
      align: 'right',
      render: (r) =>
        canWrite ? (
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => openMovement('issue', r)}
              title="Issue Stock"
              className="px-2 py-1 text-[11px] font-medium rounded border border-[#D9E0E6] dark:border-[#223244] hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1"
            >
              <PackageMinus className="w-3 h-3 text-amber-600" /> Issue
            </button>
            <button
              type="button"
              onClick={() => openMovement('transfer', r)}
              title="Transfer Between Warehouses"
              className="px-2 py-1 text-[11px] font-medium rounded border border-[#D9E0E6] dark:border-[#223244] hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1"
            >
              <ArrowLeftRight className="w-3 h-3 text-[#0A6ED1]" /> Transfer
            </button>
            <button
              type="button"
              onClick={() => openMovement('adjustment', r)}
              title="Cycle Count Adjustment"
              className="px-2 py-1 text-[11px] font-medium rounded border border-[#D9E0E6] dark:border-[#223244] hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1"
            >
              <SlidersHorizontal className="w-3 h-3 text-slate-500" /> Adj
            </button>
          </div>
        ) : (
          <span className="text-[11px] text-slate-400">Read Only</span>
        ),
    },
  ];

  const batchColumns: ColumnDef<InventoryBatch>[] = [
    {
      key: 'batch',
      header: 'Batch / Lot (FEFO)',
      sortValue: (b) => b.batchNumber,
      render: (b) => (
        <div>
          <p className="font-mono font-semibold text-[#0A6ED1] dark:text-[#4DB1FF]">
            {b.batchNumber}
          </p>
          <p className="text-[11px] text-slate-500">
            {b.lotNumber} · Bin {b.binCode}
          </p>
        </div>
      ),
    },
    {
      key: 'material',
      header: 'Material & Depot',
      sortValue: (b) => b.materialName,
      render: (b) => (
        <div>
          <p className="font-medium">{b.materialName}</p>
          <p className="text-[11px] text-slate-500">{b.warehouseName}</p>
        </div>
      ),
    },
    {
      key: 'qty',
      header: 'Qty',
      align: 'right',
      sortValue: (b) => b.quantity,
      render: (b) => (
        <span className="font-mono font-semibold">
          {formatNumber(b.quantity)} {b.unit}
        </span>
      ),
    },
    {
      key: 'expiry',
      header: 'Expiry Date',
      sortValue: (b) => b.expiryDate,
      render: (b) => {
        const d = daysUntil(b.expiryDate);
        return (
          <div>
            <p className={`font-mono text-xs ${d <= 14 ? 'text-red-600 font-semibold' : ''}`}>
              {b.expiryDate}
            </p>
            <p className="text-[10px] text-slate-500">
              {d <= 0 ? 'Expired' : `${d} days left`}
            </p>
          </div>
        );
      },
    },
    {
      key: 'cond',
      header: 'Temp / Moisture',
      render: (b) => (
        <span className="font-mono text-xs">
          {b.temperatureC}°C · {b.moisturePercent}%
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (b) => b.status,
      render: (b) => <StatusBadge status={b.status} />,
    },
  ];

  const materialColumns: ColumnDef<Material>[] = [
    {
      key: 'code',
      header: 'Code',
      sortValue: (m) => m.materialCode,
      render: (m) => <span className="font-mono font-semibold">{m.materialCode}</span>,
    },
    {
      key: 'name',
      header: 'Material Description',
      sortValue: (m) => m.name,
      render: (m) => (
        <div>
          <p className="font-medium">{m.name}</p>
          <p className="text-[11px] text-slate-500">
            {m.category} {m.perishable ? '· Perishable' : ''} {m.tempSensitive ? '· Cold Chain' : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'price',
      header: 'Std Cost / Unit',
      align: 'right',
      sortValue: (m) => m.standardPriceInr,
      render: (m) => (
        <span className="font-mono">
          {formatInr(m.standardPriceInr)} / {m.unit}
        </span>
      ),
    },
    {
      key: 'thresholds',
      header: 'Safety / Reorder / Max',
      align: 'right',
      render: (m) => (
        <span className="font-mono text-xs text-slate-600 dark:text-slate-300">
          {formatNumber(m.safetyStock)} / {formatNumber(m.reorderLevel)} / {formatNumber(m.maxStock)}
        </span>
      ),
    },
    {
      key: 'gst',
      header: 'GST %',
      align: 'right',
      render: (m) => <span className="font-mono">{m.gstPercent}%</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (m) => <StatusBadge status={m.status} />,
    },
    ...(canWrite
      ? [
          {
            key: 'actions',
            header: 'Edit',
            align: 'right' as const,
            render: (m: Material) => (
              <button
                type="button"
                onClick={() => openEditMaterial(m)}
                className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded border border-[#D9E0E6] dark:border-[#223244] hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Edit3 className="w-3 h-3" /> Edit
              </button>
            ),
          },
        ]
      : []),
  ];

  const abcFsnSummary = useMemo(() => {
    const classes: Array<'A' | 'B' | 'C'> = ['A', 'B', 'C'];
    return classes.map((cls) => {
      const items = data.inventory.filter((i) => i.abcClass === cls);
      const val = items.reduce((s, i) => s + i.valuationInr, 0);
      const fast = items.filter((i) => i.fsnClass === 'F').length;
      const slow = items.filter((i) => i.fsnClass === 'S').length;
      const nonMoving = items.filter((i) => i.fsnClass === 'N').length;
      return { cls, count: items.length, val, fast, slow, nonMoving };
    });
  }, [data.inventory]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-[#1D2D3E] dark:text-white">
            Inventory Control & Batch Traceability (AG07)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Stock balance formula (Opening + Received + Transfers In - Issued - Transfers Out + Adj), FEFO batch tracking, and negative stock guard.
          </p>
        </div>
        {canWrite && (
          <button
            type="button"
            onClick={openNewMaterial}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#0A6ED1] hover:bg-[#085CAF] text-white rounded"
          >
            <Plus className="w-3.5 h-3.5" /> New Material Master
          </button>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Total Inventory Valuation</p>
          <p className="text-xl font-bold font-mono tabular-nums text-[#1D2D3E] dark:text-white mt-1">
            {formatInrCompact(stats.totalValuation)}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">{data.inventory.length} stock records</p>
        </div>
        <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Low Stock Alerts</p>
          <p className="text-xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-1">
            {stats.lowStockCount}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Below reorder threshold</p>
        </div>
        <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Near-Expiry Batches (&le;14d)</p>
          <p className="text-xl font-bold font-mono tabular-nums text-red-600 dark:text-red-400 mt-1">
            {stats.nearExpiryCount}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Prioritize FEFO dispatch</p>
        </div>
        <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Avg Inventory Turnover</p>
          <p className="text-xl font-bold font-mono tabular-nums text-[#0A6ED1] dark:text-[#4DB1FF] mt-1">
            {stats.avgTurnover.toFixed(2)}x
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Annualized velocity</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-[#D9E0E6] dark:border-[#223244] overflow-x-auto">
        {[
          { id: 'balances' as const, label: `Stock Overview (${data.inventory.length})` },
          { id: 'batches' as const, label: `FIFO / FEFO Batches (${data.inventoryBatches.length})` },
          { id: 'materials' as const, label: `Material Master (${data.materials.length})` },
          { id: 'abcfsn' as const, label: 'ABC & FSN Classification' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 text-xs font-medium border-b-2 whitespace-nowrap transition-colors ${
              tab === t.id
                ? 'border-[#0A6ED1] text-[#0A6ED1] dark:text-[#4DB1FF]'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'balances' && (
        <DataTable
          data={data.inventory}
          columns={invColumns}
          searchPlaceholder="Search material code, name, warehouse..."
          searchKeys={(r) => `${r.materialCode} ${r.materialName} ${r.warehouseName} ${r.category}`}
        />
      )}

      {tab === 'batches' && (
        <DataTable
          data={sortedBatchesFefo}
          columns={batchColumns}
          searchPlaceholder="Search batch number, lot, material, bin..."
          searchKeys={(b) => `${b.batchNumber} ${b.lotNumber} ${b.materialName} ${b.warehouseName} ${b.binCode}`}
          statusFilterKey={(b) => b.status}
          statusOptions={['Active', 'Near Expiry', 'Exhausted', 'Quarantined']}
        />
      )}

      {tab === 'materials' && (
        <DataTable
          data={data.materials}
          columns={materialColumns}
          searchPlaceholder="Search material code, name, category..."
          searchKeys={(m) => `${m.materialCode} ${m.name} ${m.category}`}
          statusFilterKey={(m) => m.status}
          statusOptions={['Active', 'Inactive']}
        />
      )}

      {tab === 'abcfsn' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {abcFsnSummary.map((item) => (
            <div
              key={item.cls}
              className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-4"
            >
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#0A6ED1]" />
                  <h3 className="text-sm font-bold text-[#1D2D3E] dark:text-white">
                    Class {item.cls} Inventory
                  </h3>
                </div>
                <span className="text-xs font-mono font-semibold text-[#0A6ED1]">
                  {item.count} SKUs
                </span>
              </div>
              <p className="text-xl font-bold font-mono tabular-nums text-[#1D2D3E] dark:text-white mb-3">
                {formatInr(item.val)}
              </p>
              <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[#EAEEF2] dark:border-[#1E2B3B] text-xs">
                <div>
                  <p className="text-slate-500">Fast (F)</p>
                  <p className="font-mono font-semibold">{item.fast}</p>
                </div>
                <div>
                  <p className="text-slate-500">Slow (S)</p>
                  <p className="font-mono font-semibold">{item.slow}</p>
                </div>
                <div>
                  <p className="text-slate-500">Non-Moving (N)</p>
                  <p className="font-mono font-semibold">{item.nonMoving}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Stock Movement Modal */}
      <Modal
        open={Boolean(movementModal)}
        onClose={() => setMovementModal(null)}
        title={
          movementModal?.type === 'issue'
            ? 'Goods Issue from Inventory'
            : movementModal?.type === 'transfer'
            ? 'Inter-Warehouse Stock Transfer'
            : 'Inventory Cycle Count Adjustment'
        }
        subtitle={
          movementModal
            ? `${movementModal.inv.materialName} · Current Available: ${formatNumber(
                movementModal.inv.availableStock
              )} ${movementModal.inv.unit}`
            : undefined
        }
        maxWidth="max-w-lg"
      >
        {movementModal && (
          <form onSubmit={handleMovementSubmit} className="space-y-3 text-xs">
            <div className="p-3 rounded bg-[#F5F6F7] dark:bg-[#0F1722] border border-[#D9E0E6] dark:border-[#223244] flex items-center justify-between">
              <div>
                <p className="font-semibold">{movementModal.inv.warehouseName}</p>
                <p className="text-slate-500">Source Depot</p>
              </div>
              <div className="text-right">
                <p className="font-mono font-bold text-[#0A6ED1]">
                  {formatNumber(movementModal.inv.availableStock)} {movementModal.inv.unit}
                </p>
                <p className="text-slate-500">Available Balance</p>
              </div>
            </div>

            {movementModal.type === 'transfer' && (
              <div>
                <label className="block font-medium mb-1">Destination Warehouse *</label>
                <select
                  required
                  value={moveForm.targetWarehouseId}
                  onChange={(e) =>
                    setMoveForm((f) => ({ ...f, targetWarehouseId: e.target.value }))
                  }
                  className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
                >
                  <option value="">Select warehouse...</option>
                  {data.warehouses
                    .filter((w) => w.id !== movementModal.inv.warehouseId)
                    .map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({w.city})
                      </option>
                    ))}
                </select>
              </div>
            )}

            <div>
              <label className="block font-medium mb-1">
                {movementModal.type === 'adjustment'
                  ? `Adjustment Delta (${movementModal.inv.unit}, +/-)`
                  : `Quantity (${movementModal.inv.unit}) *`}
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={moveForm.quantity}
                onChange={(e) =>
                  setMoveForm((f) => ({ ...f, quantity: Number(e.target.value) }))
                }
                className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
              />
            </div>

            <div>
              <label className="block font-medium mb-1">Movement Justification</label>
              <input
                type="text"
                required
                value={moveForm.reason}
                onChange={(e) => setMoveForm((f) => ({ ...f, reason: e.target.value }))}
                className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
              />
            </div>

            {canOverrideNegative && (
              <label className="flex items-center gap-2 p-2.5 rounded border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 cursor-pointer">
                <input
                  type="checkbox"
                  checked={moveForm.allowNegativeOverride}
                  onChange={(e) =>
                    setMoveForm((f) => ({ ...f, allowNegativeOverride: e.target.checked }))
                  }
                />
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span className="text-[11px] text-amber-900 dark:text-amber-200">
                  Authorized Negative Stock Override ({activeRole})
                </span>
              </label>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setMovementModal(null)}
                className="px-4 py-2 rounded border border-[#D9E0E6] dark:border-[#223244]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded bg-[#0A6ED1] hover:bg-[#085CAF] text-white font-medium disabled:opacity-50"
              >
                {submitting ? 'Posting...' : 'Post Stock Movement'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Material Master Modal */}
      <Modal
        open={materialModal}
        onClose={() => setMaterialModal(false)}
        title={editingMaterial ? `Edit Material — ${editingMaterial.materialCode}` : 'Register Material in Material Master'}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSaveMaterial} className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="md:col-span-2">
            <label className="block font-medium mb-1">Material Name *</label>
            <input
              type="text"
              required
              placeholder="e.g., Organic Kabuli Chana Grade-A"
              value={matForm.name}
              onChange={(e) => setMatForm((f) => ({ ...f, name: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Category</label>
            <select
              disabled={Boolean(editingMaterial) && activeRole !== 'System Administrator'}
              value={matForm.category}
              onChange={(e) => setMatForm((f) => ({ ...f, category: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] disabled:opacity-60"
            >
              <option>Grains & Cereals</option>
              <option>Pulses & Oilseeds</option>
              <option>Processed Food</option>
              <option>Seeds</option>
              <option>Fertilisers</option>
              <option>Pesticides</option>
              <option>Fruits & Vegetables</option>
              <option>Packaging Materials</option>
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Base Unit of Measure</label>
            <select
              disabled={Boolean(editingMaterial) && activeRole !== 'System Administrator'}
              value={matForm.unit}
              onChange={(e) => setMatForm((f) => ({ ...f, unit: e.target.value as UnitOfMeasure }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] disabled:opacity-60"
            >
              <option value="QTL">QTL (Quintal)</option>
              <option value="MT">MT (Metric Tonne)</option>
              <option value="KG">KG (Kilogram)</option>
              <option value="L">L (Litre)</option>
              <option value="PCS">PCS (Units)</option>
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Standard Cost (INR)</label>
            <input
              type="number"
              min="1"
              step="0.01"
              value={matForm.standardPriceInr}
              onChange={(e) =>
                setMatForm((f) => ({ ...f, standardPriceInr: Number(e.target.value) }))
              }
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">GST %</label>
            <input
              type="number"
              min="0"
              max="28"
              value={matForm.gstPercent}
              onChange={(e) => setMatForm((f) => ({ ...f, gstPercent: Number(e.target.value) }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Reorder Level</label>
            <input
              type="number"
              min="0"
              value={matForm.reorderLevel}
              onChange={(e) => setMatForm((f) => ({ ...f, reorderLevel: Number(e.target.value) }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Safety Stock</label>
            <input
              type="number"
              min="0"
              value={matForm.safetyStock}
              onChange={(e) => setMatForm((f) => ({ ...f, safetyStock: Number(e.target.value) }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Min / Max Stock</label>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min="0"
                title="Minimum Stock"
                value={matForm.minStock}
                onChange={(e) => setMatForm((f) => ({ ...f, minStock: Number(e.target.value) }))}
                className="w-full px-2.5 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
              />
              <input
                type="number"
                min="1"
                title="Maximum Stock"
                value={matForm.maxStock}
                onChange={(e) => setMatForm((f) => ({ ...f, maxStock: Number(e.target.value) }))}
                className="w-full px-2.5 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-medium mb-1">ABC Class</label>
              <select
                value={matForm.abcClass}
                onChange={(e) =>
                  setMatForm((f) => ({ ...f, abcClass: e.target.value as Material['abcClass'] }))
                }
                className="w-full px-2.5 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
              >
                <option value="A">A (High Value)</option>
                <option value="B">B (Medium Value)</option>
                <option value="C">C (Low Value)</option>
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">FSN Class</label>
              <select
                value={matForm.fsnClass}
                onChange={(e) =>
                  setMatForm((f) => ({ ...f, fsnClass: e.target.value as Material['fsnClass'] }))
                }
                className="w-full px-2.5 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
              >
                <option value="F">F (Fast)</option>
                <option value="S">S (Slow)</option>
                <option value="N">N (Non-Moving)</option>
              </select>
            </div>
          </div>
          {editingMaterial ? (
            <div className="md:col-span-2">
              <label className="block font-medium mb-1">Material Status</label>
              <select
                value={matForm.status}
                onChange={(e) =>
                  setMatForm((f) => ({ ...f, status: e.target.value as Material['status'] }))
                }
                className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          ) : (
            <>
              <div>
                <label className="block font-medium mb-1">Initial Warehouse</label>
                <select
                  value={matForm.initialWarehouseId}
                  onChange={(e) =>
                    setMatForm((f) => ({ ...f, initialWarehouseId: e.target.value }))
                  }
                  className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
                >
                  {data.warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Opening Stock</label>
                <input
                  type="number"
                  min="0"
                  value={matForm.initialOpeningStock}
                  onChange={(e) =>
                    setMatForm((f) => ({ ...f, initialOpeningStock: Number(e.target.value) }))
                  }
                  className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
                />
              </div>
            </>
          )}
          <div className="md:col-span-2 flex items-center gap-6 pt-1">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                disabled={Boolean(editingMaterial) && activeRole !== 'System Administrator'}
                checked={matForm.perishable}
                onChange={(e) => setMatForm((f) => ({ ...f, perishable: e.target.checked }))}
              />
              <span>Perishable Commodity</span>
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                disabled={Boolean(editingMaterial) && activeRole !== 'System Administrator'}
                checked={matForm.tempSensitive}
                onChange={(e) => setMatForm((f) => ({ ...f, tempSensitive: e.target.checked }))}
              />
              <span>Cold-Chain Required</span>
            </label>
          </div>
          <div className="md:col-span-2 flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setMaterialModal(false)}
              className="px-4 py-2 rounded border border-[#D9E0E6] dark:border-[#223244]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#0A6ED1] hover:bg-[#085CAF] text-white font-medium disabled:opacity-50"
            >
              <Boxes className="w-3.5 h-3.5" />
              {submitting ? 'Saving...' : editingMaterial ? 'Update Material' : 'Create Material'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
