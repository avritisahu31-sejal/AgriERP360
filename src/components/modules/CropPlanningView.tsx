import React, { useMemo, useState } from 'react';
import { CalendarDays, CheckCircle2, Edit3, Plus, Sprout, XCircle } from 'lucide-react';
import { canRoleWrite } from '../../config/roles';
import { useErp } from '../../context/ErpContext';
import { createEntity, updateEntity } from '../../services/erpService';
import { Crop, CropCycle } from '../../types/erp';
import { formatInr, formatNumber, todayIso } from '../../utils/formatters';
import { ColumnDef, DataTable } from '../common/DataTable';
import { Modal } from '../common/Modal';
import { StatusBadge } from '../common/StatusBadge';

export const CropPlanningView: React.FC = () => {
  const { data, activeRole, actor, notify } = useErp();
  const canWrite = canRoleWrite(activeRole, 'AG03');
  const [tab, setTab] = useState<'cycles' | 'varieties' | 'calendar'>('cycles');
  const [seasonFilter, setSeasonFilter] = useState<'All' | 'Kharif' | 'Rabi' | 'Zaid'>('All');

  const [cycleModal, setCycleModal] = useState(false);
  const [cropModal, setCropModal] = useState(false);
  const [editingCrop, setEditingCrop] = useState<Crop | null>(null);
  const [harvestModal, setHarvestModal] = useState<CropCycle | null>(null);
  const [harvestQty, setHarvestQty] = useState(0);
  const [harvestCost, setHarvestCost] = useState(0);
  const [harvestRev, setHarvestRev] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const [cropForm, setCropForm] = useState({
    cropName: '',
    variety: '',
    season: 'Kharif' as Crop['season'],
    durationDays: 120,
    seedRateKgPerHa: 45,
    fertiliserKgPerHa: 160,
    pesticideLPerHa: 2.5,
    standardYieldQtlPerHa: 48,
    mspPerQtl: 2320,
  });

  const [cycleForm, setCycleForm] = useState({
    farmId: '',
    cropId: '',
    sowingDate: todayIso(),
    cultivatedAreaHa: 3.0,
    productionCostInr: 95000,
  });

  const selectedCrop = useMemo(
    () => data.crops.find((c) => c.id === cycleForm.cropId) || data.crops[0],
    [data.crops, cycleForm.cropId]
  );

  const calculatedInputs = useMemo(() => {
    const ha = Number(cycleForm.cultivatedAreaHa) || 0;
    if (!selectedCrop) return { seed: 0, fert: 0, pest: 0, planned: 0, harvestDate: todayIso() };
    const sowingMs = new Date(cycleForm.sowingDate).getTime();
    const validBaseMs = Number.isNaN(sowingMs) ? Date.now() : sowingMs;
    const harvestDate = new Date(validBaseMs + selectedCrop.durationDays * 86400000)
      .toISOString()
      .slice(0, 10);
    return {
      seed: Number((ha * selectedCrop.seedRateKgPerHa).toFixed(1)),
      fert: Number((ha * selectedCrop.fertiliserKgPerHa).toFixed(1)),
      pest: Number((ha * selectedCrop.pesticideLPerHa).toFixed(1)),
      planned: Number((ha * selectedCrop.standardYieldQtlPerHa).toFixed(1)),
      harvestDate,
    };
  }, [cycleForm.cultivatedAreaHa, cycleForm.sowingDate, selectedCrop]);

  const filteredCycles = useMemo(() => {
    if (seasonFilter === 'All') return data.cropCycles;
    return data.cropCycles.filter((c) => c.season === seasonFilter);
  }, [data.cropCycles, seasonFilter]);

  const openNewCycle = () => {
    setCycleForm({
      farmId: data.farms[0]?.id || '',
      cropId: data.crops[0]?.id || '',
      sowingDate: todayIso(),
      cultivatedAreaHa: 3.0,
      productionCostInr: 95000,
    });
    setCycleModal(true);
  };

  const handleCreateCycle = async (e: React.FormEvent) => {
    e.preventDefault();
    const farm = data.farms.find((f) => f.id === cycleForm.farmId);
    const crop = selectedCrop;
    if (!farm || !crop) return;
    setSubmitting(true);
    try {
      const cycleCode = `CC-2026-${101 + data.cropCycles.length + Math.floor(Math.random() * 50)}`;
      await createEntity<CropCycle>(
        'crop_cycles',
        {
          id: `CYC-${Date.now().toString(36).toUpperCase()}`,
          cycleCode,
          farmId: farm.id,
          farmName: farm.location,
          farmerId: farm.farmerId,
          cropId: crop.id,
          cropName: crop.cropName,
          variety: crop.variety,
          season: crop.season,
          sowingDate: cycleForm.sowingDate,
          expectedHarvestDate: calculatedInputs.harvestDate,
          cultivatedAreaHa: Number(cycleForm.cultivatedAreaHa),
          seedReqKg: calculatedInputs.seed,
          fertiliserReqKg: calculatedInputs.fert,
          pesticideReqL: calculatedInputs.pest,
          plannedProductionQtl: calculatedInputs.planned,
          actualProductionQtl: 0,
          productionCostInr: Number(cycleForm.productionCostInr),
          revenueInr: 0,
          status: 'In Progress',
        },
        actor,
        {
          module: 'Crop Planning',
          action: 'CREATE_CROP_CYCLE',
          entityType: 'CropCycle',
          summary: `Planned ${cycleCode} (${crop.cropName} · ${crop.season}) on ${farm.location}`,
        }
      );
      notify('success', `Crop cycle ${cycleCode} created.`);
      setCycleModal(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to create crop cycle.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecordHarvest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!harvestModal) return;
    setSubmitting(true);
    try {
      await updateEntity(
        'crop_cycles',
        harvestModal.id,
        {
          actualProductionQtl: Number(harvestQty),
          productionCostInr: Number(harvestCost),
          revenueInr: Number(harvestRev),
          status: 'Completed',
        },
        actor,
        {
          module: 'Crop Planning',
          action: 'RECORD_HARVEST',
          entityType: 'CropCycle',
          summary: `Recorded harvest for ${harvestModal.cycleCode}: ${harvestQty} QTL actual vs ${harvestModal.plannedProductionQtl} QTL planned`,
        }
      );
      notify('success', `Recorded actual yield for ${harvestModal.cycleCode}.`);
      setHarvestModal(null);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to record harvest.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelCycle = async (c: CropCycle) => {
    try {
      await updateEntity(
        'crop_cycles',
        c.id,
        { status: 'Cancelled' },
        actor,
        {
          module: 'Crop Planning',
          action: 'CANCEL_CROP_CYCLE',
          entityType: 'CropCycle',
          summary: `Cancelled crop cycle ${c.cycleCode} (${c.cropName})`,
        }
      );
      notify('info', `Crop cycle ${c.cycleCode} cancelled.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to cancel cycle.');
    }
  };

  const openNewCrop = () => {
    setEditingCrop(null);
    setCropForm({
      cropName: '',
      variety: '',
      season: 'Kharif',
      durationDays: 120,
      seedRateKgPerHa: 45,
      fertiliserKgPerHa: 160,
      pesticideLPerHa: 2.5,
      standardYieldQtlPerHa: 48,
      mspPerQtl: 2320,
    });
    setCropModal(true);
  };

  const openEditCrop = (c: Crop) => {
    setEditingCrop(c);
    setCropForm({
      cropName: c.cropName,
      variety: c.variety,
      season: c.season,
      durationDays: c.durationDays,
      seedRateKgPerHa: c.seedRateKgPerHa,
      fertiliserKgPerHa: c.fertiliserKgPerHa,
      pesticideLPerHa: c.pesticideLPerHa,
      standardYieldQtlPerHa: c.standardYieldQtlPerHa,
      mspPerQtl: c.mspPerQtl,
    });
    setCropModal(true);
  };

  const handleSaveCrop = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        cropName: cropForm.cropName,
        variety: cropForm.variety,
        season: cropForm.season,
        durationDays: Number(cropForm.durationDays),
        seedRateKgPerHa: Number(cropForm.seedRateKgPerHa),
        fertiliserKgPerHa: Number(cropForm.fertiliserKgPerHa),
        pesticideLPerHa: Number(cropForm.pesticideLPerHa),
        standardYieldQtlPerHa: Number(cropForm.standardYieldQtlPerHa),
        mspPerQtl: Number(cropForm.mspPerQtl),
        status: 'Active' as const,
      };
      if (editingCrop) {
        await updateEntity('crops', editingCrop.id, payload, actor, {
          module: 'Crop Planning',
          action: 'UPDATE_CROP_VARIETY',
          entityType: 'Crop',
          summary: `Updated crop variety ${editingCrop.cropCode} (${cropForm.cropName} - ${cropForm.variety})`,
        });
        notify('success', `Updated crop variety ${cropForm.cropName}.`);
      } else {
        const cropCode = `CRP-${101 + data.crops.length + Math.floor(Math.random() * 50)}`;
        await createEntity<Crop>(
          'crops',
          {
            id: `CRP-${Date.now().toString(36).toUpperCase()}`,
            cropCode,
            ...payload,
          },
          actor,
          {
            module: 'Crop Planning',
            action: 'CREATE_CROP_VARIETY',
            entityType: 'Crop',
            summary: `Added crop variety ${cropCode} (${cropForm.cropName} - ${cropForm.variety})`,
          }
        );
        notify('success', `Added crop variety ${cropCode}.`);
      }
      setCropModal(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save crop variety.');
    } finally {
      setSubmitting(false);
    }
  };

  const cycleColumns: ColumnDef<CropCycle>[] = [
    {
      key: 'code',
      header: 'Cycle Code',
      sortValue: (r) => r.cycleCode,
      render: (r) => <span className="font-mono font-medium text-[#0A6ED1] dark:text-[#4DB1FF]">{r.cycleCode}</span>,
    },
    {
      key: 'crop',
      header: 'Crop & Season',
      sortValue: (r) => r.cropName,
      render: (r) => (
        <div>
          <p className="font-medium text-slate-800 dark:text-slate-100">{r.cropName} ({r.variety})</p>
          <p className="text-[11px] text-slate-500">{r.season} · {r.farmName}</p>
        </div>
      ),
    },
    {
      key: 'inputs',
      header: 'Calculated Inputs',
      render: (r) => (
        <div className="text-[11px] font-mono">
          <span>Seed: {r.seedReqKg} kg</span> · <span>Fert: {r.fertiliserReqKg} kg</span> ·{' '}
          <span>Pest: {r.pesticideReqL} L</span>
        </div>
      ),
    },
    {
      key: 'yield',
      header: 'Planned vs Actual (QTL)',
      align: 'right',
      sortValue: (r) => r.plannedProductionQtl,
      render: (r) => {
        const variance = r.actualProductionQtl > 0 ? r.actualProductionQtl - r.plannedProductionQtl : null;
        const yieldPerHa = r.cultivatedAreaHa > 0 && r.actualProductionQtl > 0
          ? (r.actualProductionQtl / r.cultivatedAreaHa).toFixed(1)
          : (r.plannedProductionQtl / Math.max(0.1, r.cultivatedAreaHa)).toFixed(1);
        return (
          <div>
            <p className="font-mono font-semibold">
              {r.actualProductionQtl > 0 ? `${r.actualProductionQtl} / ` : '— / '}
              {r.plannedProductionQtl} QTL
            </p>
            <p className="text-[11px] font-mono text-slate-500">
              {yieldPerHa} QTL/Ha
              {variance !== null && (
                <span className={variance >= 0 ? ' text-emerald-600' : ' text-red-600'}>
                  {' '}({variance >= 0 ? `+${variance.toFixed(1)}` : variance.toFixed(1)})
                </span>
              )}
            </p>
          </div>
        );
      },
    },
    {
      key: 'profit',
      header: 'Cost / Profitability',
      align: 'right',
      sortValue: (r) => r.revenueInr - r.productionCostInr,
      render: (r) => {
        const profit = r.revenueInr > 0 ? r.revenueInr - r.productionCostInr : null;
        return (
          <div>
            <p className="font-mono">{formatInr(r.productionCostInr)}</p>
            {profit !== null && (
              <p className={`text-[11px] font-mono ${profit >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                Net: {formatInr(profit)}
              </p>
            )}
          </div>
        );
      },
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      key: 'actions',
      header: 'Action',
      align: 'right',
      render: (r) =>
        canWrite && r.status !== 'Completed' && r.status !== 'Cancelled' ? (
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                const refCrop = data.crops.find((c) => c.id === r.cropId);
                setHarvestModal(r);
                setHarvestQty(r.plannedProductionQtl);
                setHarvestCost(r.productionCostInr);
                setHarvestRev(Math.round(r.plannedProductionQtl * (refCrop?.mspPerQtl || 2650)));
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-[#0A6ED1] text-white rounded hover:bg-[#085CAF]"
            >
              <CheckCircle2 className="w-3 h-3" /> Record Harvest
            </button>
            <button
              type="button"
              onClick={() => void handleCancelCycle(r)}
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium border border-red-200 dark:border-red-900/60 text-red-600 rounded hover:bg-red-50 dark:hover:bg-red-950/30"
              title="Cancel Cycle"
            >
              <XCircle className="w-3 h-3" />
            </button>
          </div>
        ) : (
          <span className="text-[11px] text-slate-400">Closed</span>
        ),
    },
  ];

  const cropColumns: ColumnDef<Crop>[] = [
    { key: 'code', header: 'Code', render: (c) => <span className="font-mono text-[#0A6ED1]">{c.cropCode}</span> },
    { key: 'name', header: 'Crop & Variety', render: (c) => <span className="font-medium">{c.cropName} — {c.variety}</span> },
    { key: 'season', header: 'Season', render: (c) => <span>{c.season} ({c.durationDays}d)</span> },
    { key: 'seed', header: 'Seed (kg/Ha)', align: 'right', render: (c) => <span className="font-mono">{c.seedRateKgPerHa}</span> },
    { key: 'fert', header: 'Fertiliser (kg/Ha)', align: 'right', render: (c) => <span className="font-mono">{c.fertiliserKgPerHa}</span> },
    { key: 'pest', header: 'Pesticide (L/Ha)', align: 'right', render: (c) => <span className="font-mono">{c.pesticideLPerHa}</span> },
    { key: 'yield', header: 'Std Yield (QTL/Ha)', align: 'right', render: (c) => <span className="font-mono">{c.standardYieldQtlPerHa}</span> },
    { key: 'msp', header: 'MSP Ref (₹/QTL)', align: 'right', render: (c) => <span className="font-mono">{formatInr(c.mspPerQtl)}</span> },
    {
      key: 'act',
      header: 'Action',
      align: 'right',
      render: (c) =>
        canWrite ? (
          <button
            type="button"
            onClick={() => openEditCrop(c)}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] border border-[#D9E0E6] dark:border-[#223244] rounded hover:bg-slate-100 dark:hover:bg-[#1B283A]"
          >
            <Edit3 className="w-3 h-3" /> Edit
          </button>
        ) : null,
    },
  ];

  const totalAreaHa = filteredCycles.reduce((s, c) => s + c.cultivatedAreaHa, 0);
  const totalActual = filteredCycles.reduce((s, c) => s + c.actualProductionQtl, 0);
  const totalPlanned = filteredCycles.reduce((s, c) => s + c.plannedProductionQtl, 0);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-3.5 bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md">
          <p className="text-[11px] text-slate-500">Cultivated Area</p>
          <p className="text-xl font-semibold font-mono tabular-nums mt-1">{formatNumber(totalAreaHa)} Ha</p>
        </div>
        <div className="p-3.5 bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md">
          <p className="text-[11px] text-slate-500">Planned Output</p>
          <p className="text-xl font-semibold font-mono tabular-nums mt-1">{formatNumber(totalPlanned)} QTL</p>
        </div>
        <div className="p-3.5 bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md">
          <p className="text-[11px] text-slate-500">Actual Recorded Output</p>
          <p className="text-xl font-semibold font-mono tabular-nums mt-1">{formatNumber(totalActual)} QTL</p>
        </div>
        <div className="p-3.5 bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md">
          <p className="text-[11px] text-slate-500">Avg Yield / Hectare</p>
          <p className="text-xl font-semibold font-mono tabular-nums mt-1">
            {totalAreaHa > 0 ? (totalPlanned / totalAreaHa).toFixed(1) : '0'} QTL/Ha
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md">
            {[
              { id: 'cycles', label: 'Seasonal Crop Cycles' },
              { id: 'varieties', label: 'Crop Variety Standards' },
              { id: 'calendar', label: 'Harvest Calendar' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as 'cycles' | 'varieties' | 'calendar')}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
                  tab === t.id
                    ? 'bg-[#0A6ED1] text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1B283A]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-1 bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md">
            {(['All', 'Kharif', 'Rabi', 'Zaid'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSeasonFilter(s)}
                className={`px-2.5 py-1 text-xs rounded ${
                  seasonFilter === s ? 'bg-slate-800 text-white dark:bg-[#0A6ED1]' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        {canWrite && (
          <div className="flex items-center gap-2">
            {tab === 'varieties' && (
              <button
                type="button"
                onClick={openNewCrop}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[#D9E0E6] dark:border-[#223244] bg-white dark:bg-[#131D2B] rounded hover:bg-slate-50 dark:hover:bg-[#1B283A]"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Crop Variety</span>
              </button>
            )}
            <button
              type="button"
              onClick={openNewCycle}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#0A6ED1] hover:bg-[#085CAF] text-white rounded"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Plan Crop Cycle</span>
            </button>
          </div>
        )}
      </div>

      {tab === 'cycles' && (
        <DataTable
          data={filteredCycles}
          columns={cycleColumns}
          searchPlaceholder="Search cycle code, crop, variety, farm..."
          searchKeys={(c) => `${c.cycleCode} ${c.cropName} ${c.variety} ${c.farmName} ${c.season}`}
          statusFilterKey={(c) => c.status}
          statusOptions={['In Progress', 'Completed', 'Delayed', 'Pending', 'Cancelled']}
        />
      )}

      {tab === 'varieties' && (
        <DataTable
          data={seasonFilter === 'All' ? data.crops : data.crops.filter((c) => c.season === seasonFilter)}
          columns={cropColumns}
          searchPlaceholder="Search crop code, name, variety..."
          searchKeys={(c) => `${c.cropCode} ${c.cropName} ${c.variety} ${c.season}`}
        />
      )}

      {tab === 'calendar' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredCycles
            .slice()
            .sort((a, b) => a.expectedHarvestDate.localeCompare(b.expectedHarvestDate))
            .map((c) => (
              <div
                key={c.id}
                className="p-4 bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="font-mono text-xs font-semibold text-[#0A6ED1] dark:text-[#4DB1FF]">
                    {c.cycleCode}
                  </span>
                  <StatusBadge status={c.status} />
                </div>
                <p className="text-sm font-semibold flex items-center gap-1.5">
                  <Sprout className="w-4 h-4 text-emerald-600" />
                  <span>{c.cropName} ({c.variety})</span>
                </p>
                <p className="text-xs text-slate-500 mt-1">{c.farmName} · {c.season} Season</p>
                <div className="mt-3 pt-2.5 border-t border-[#EAEEF2] dark:border-[#1E2B3B] flex items-center justify-between text-xs font-mono">
                  <span className="flex items-center gap-1 text-slate-500">
                    <CalendarDays className="w-3.5 h-3.5" /> Sow: {c.sowingDate}
                  </span>
                  <span className="font-semibold">Harvest: {c.expectedHarvestDate}</span>
                </div>
              </div>
            ))}
        </div>
      )}

      {/* Plan Crop Cycle Modal */}
      <Modal
        open={cycleModal}
        onClose={() => setCycleModal(false)}
        title="Plan Seasonal Crop Cycle"
        subtitle="Seed, fertiliser, pesticide, and expected yield auto-calculate from agronomy standards."
      >
        <form onSubmit={(e) => void handleCreateCycle(e)} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block font-medium mb-1">Farm Plot *</label>
              <select
                required
                value={cycleForm.farmId}
                onChange={(e) => setCycleForm({ ...cycleForm, farmId: e.target.value })}
                className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
              >
                {data.farms.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.farmCode} · {f.location} ({f.areaHectares} Ha)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Crop &amp; Variety *</label>
              <select
                required
                value={cycleForm.cropId}
                onChange={(e) => setCycleForm({ ...cycleForm, cropId: e.target.value })}
                className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
              >
                {data.crops.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.cropName} ({c.variety}) · {c.season}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Sowing Date *</label>
              <input
                type="date"
                required
                value={cycleForm.sowingDate}
                onChange={(e) => setCycleForm({ ...cycleForm, sowingDate: e.target.value })}
                className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Cultivated Area (Hectares) *</label>
              <input
                type="number"
                step="0.1"
                min="0.2"
                required
                value={cycleForm.cultivatedAreaHa}
                onChange={(e) => setCycleForm({ ...cycleForm, cultivatedAreaHa: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium mb-1">Estimated Production Cost (INR ₹)</label>
              <input
                type="number"
                min="0"
                value={cycleForm.productionCostInr}
                onChange={(e) => setCycleForm({ ...cycleForm, productionCostInr: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
              />
            </div>
          </div>

          <div className="p-3.5 bg-[#F8FAFC] dark:bg-[#0F1722] border border-[#D9E0E6] dark:border-[#223244] rounded grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div>
              <p className="text-[11px] text-slate-500">Seed Required</p>
              <p className="font-mono font-semibold">{calculatedInputs.seed} kg</p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500">Fertiliser Req.</p>
              <p className="font-mono font-semibold">{calculatedInputs.fert} kg</p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500">Pesticide Req.</p>
              <p className="font-mono font-semibold">{calculatedInputs.pest} L</p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500">Expected Yield</p>
              <p className="font-mono font-semibold text-[#0A6ED1]">{calculatedInputs.planned} QTL</p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500">Harvest Date</p>
              <p className="font-mono font-semibold">{calculatedInputs.harvestDate}</p>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCycleModal(false)}
              className="px-4 py-2 rounded border border-[#D9E0E6] dark:border-[#223244]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded bg-[#0A6ED1] text-white font-medium hover:bg-[#085CAF] disabled:opacity-50"
            >
              {submitting ? 'Creating...' : 'Create Crop Plan'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Record Actual Harvest Modal */}
      <Modal
        open={Boolean(harvestModal)}
        onClose={() => setHarvestModal(null)}
        title={`Record Harvest Output · ${harvestModal?.cycleCode}`}
        subtitle={`Planned Output: ${harvestModal?.plannedProductionQtl} QTL · Cultivated: ${harvestModal?.cultivatedAreaHa} Ha`}
        maxWidth="max-w-md"
      >
        <form onSubmit={(e) => void handleRecordHarvest(e)} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-medium mb-1">Actual Harvested Output (QTL) *</label>
            <input
              type="number"
              step="0.1"
              min="0"
              required
              value={harvestQty}
              onChange={(e) => setHarvestQty(Number(e.target.value))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
            {harvestModal && (
              <p className="text-[11px] font-mono text-slate-500 mt-1">
                Variance: {(harvestQty - harvestModal.plannedProductionQtl).toFixed(1)} QTL · Yield/Ha:{' '}
                {(harvestQty / Math.max(0.1, harvestModal.cultivatedAreaHa)).toFixed(1)} QTL/Ha
              </p>
            )}
          </div>
          <div>
            <label className="block font-medium mb-1">Final Production Cost (INR ₹)</label>
            <input
              type="number"
              min="0"
              required
              value={harvestCost}
              onChange={(e) => setHarvestCost(Number(e.target.value))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Realized Crop Revenue (INR ₹)</label>
            <input
              type="number"
              min="0"
              required
              value={harvestRev}
              onChange={(e) => setHarvestRev(Number(e.target.value))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setHarvestModal(null)}
              className="px-4 py-2 rounded border border-[#D9E0E6] dark:border-[#223244]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded bg-[#0A6ED1] text-white font-medium hover:bg-[#085CAF]"
            >
              {submitting ? 'Saving...' : 'Complete Harvest'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Crop Variety Modal */}
      <Modal
        open={cropModal}
        onClose={() => setCropModal(false)}
        title={editingCrop ? `Edit Crop Variety · ${editingCrop.cropCode}` : 'Add Crop Variety Standard'}
        subtitle="Defines agronomy seed/fertiliser/pesticide benchmarks and MSP reference."
      >
        <form onSubmit={(e) => void handleSaveCrop(e)} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
          <div>
            <label className="block font-medium mb-1">Crop Name *</label>
            <input required value={cropForm.cropName} onChange={(e) => setCropForm({ ...cropForm, cropName: e.target.value })} placeholder="e.g. Paddy" className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]" />
          </div>
          <div>
            <label className="block font-medium mb-1">Variety *</label>
            <input required value={cropForm.variety} onChange={(e) => setCropForm({ ...cropForm, variety: e.target.value })} placeholder="e.g. MTU-1010" className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]" />
          </div>
          <div>
            <label className="block font-medium mb-1">Season</label>
            <select value={cropForm.season} onChange={(e) => setCropForm({ ...cropForm, season: e.target.value as Crop['season'] })} className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]">
              <option value="Kharif">Kharif</option>
              <option value="Rabi">Rabi</option>
              <option value="Zaid">Zaid</option>
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Crop Duration (Days)</label>
            <input type="number" min="30" required value={cropForm.durationDays} onChange={(e) => setCropForm({ ...cropForm, durationDays: Number(e.target.value) })} className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]" />
          </div>
          <div>
            <label className="block font-medium mb-1">Seed Rate (kg/Ha)</label>
            <input type="number" step="0.5" min="0" required value={cropForm.seedRateKgPerHa} onChange={(e) => setCropForm({ ...cropForm, seedRateKgPerHa: Number(e.target.value) })} className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]" />
          </div>
          <div>
            <label className="block font-medium mb-1">Fertiliser Rate (kg/Ha)</label>
            <input type="number" step="1" min="0" required value={cropForm.fertiliserKgPerHa} onChange={(e) => setCropForm({ ...cropForm, fertiliserKgPerHa: Number(e.target.value) })} className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]" />
          </div>
          <div>
            <label className="block font-medium mb-1">Pesticide Rate (L/Ha)</label>
            <input type="number" step="0.1" min="0" required value={cropForm.pesticideLPerHa} onChange={(e) => setCropForm({ ...cropForm, pesticideLPerHa: Number(e.target.value) })} className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]" />
          </div>
          <div>
            <label className="block font-medium mb-1">Standard Yield (QTL/Ha)</label>
            <input type="number" step="0.5" min="1" required value={cropForm.standardYieldQtlPerHa} onChange={(e) => setCropForm({ ...cropForm, standardYieldQtlPerHa: Number(e.target.value) })} className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]" />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">MSP Reference (₹/QTL)</label>
            <input type="number" min="1" required value={cropForm.mspPerQtl} onChange={(e) => setCropForm({ ...cropForm, mspPerQtl: Number(e.target.value) })} className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]" />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCropModal(false)} className="px-4 py-2 rounded border border-[#D9E0E6] dark:border-[#223244]">Cancel</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 rounded bg-[#0A6ED1] text-white font-medium hover:bg-[#085CAF]">
              {submitting ? 'Saving...' : editingCrop ? 'Update Variety' : 'Add Variety'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
