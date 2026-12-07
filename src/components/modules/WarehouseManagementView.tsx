import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Droplets,
  Plus,
  Thermometer,
  Warehouse as WarehouseIcon,
} from 'lucide-react';
import { canRoleWrite } from '../../config/roles';
import { useErp } from '../../context/ErpContext';
import { createEntity, createNotification, updateEntity } from '../../services/erpService';
import { StorageBin, Warehouse } from '../../types/erp';
import { formatNumber, generateDocId, todayIso } from '../../utils/formatters';
import { ColumnDef, DataTable } from '../common/DataTable';
import { Modal } from '../common/Modal';
import { StatusBadge } from '../common/StatusBadge';

export const WarehouseManagementView: React.FC = () => {
  const { data, activeRole, actor, notify } = useErp();
  const canWrite = canRoleWrite(activeRole, 'AG08');

  const [tab, setTab] = useState<'warehouses' | 'bins'>('warehouses');
  const [whModal, setWhModal] = useState(false);
  const [binModal, setBinModal] = useState(false);
  const [telemetryModal, setTelemetryModal] = useState<Warehouse | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [whForm, setWhForm] = useState({
    name: '',
    storageType: 'Grain Silos' as Warehouse['storageType'],
    location: '',
    city: 'Raipur',
    state: 'Chhattisgarh',
    totalCapacityMt: 2500,
    temperatureC: 24,
    humidityPercent: 52,
  });

  const [binForm, setBinForm] = useState({
    warehouseId: '',
    binCode: '',
    zone: 'Zone A',
    capacityMt: 250,
  });

  const [telemetryForm, setTelemetryForm] = useState({
    temperatureC: 4,
    humidityPercent: 60,
    damageWastageDeltaMt: 0,
    status: 'Active' as Warehouse['status'],
  });

  const summary = useMemo(() => {
    const totalCap = data.warehouses.reduce((s, w) => s + w.totalCapacityMt, 0);
    const totalOcc = data.warehouses.reduce((s, w) => s + w.occupiedCapacityMt, 0);
    const totalWastage = data.warehouses.reduce((s, w) => s + w.damageWastageMt, 0);
    const utilPct = totalCap > 0 ? (totalOcc / totalCap) * 100 : 0;
    return { totalCap, totalOcc, totalWastage, utilPct };
  }, [data.warehouses]);

  const openTelemetry = (w: Warehouse) => {
    setTelemetryForm({
      temperatureC: w.temperatureC,
      humidityPercent: w.humidityPercent,
      damageWastageDeltaMt: 0,
      status: w.status,
    });
    setTelemetryModal(w);
  };

  const handleCreateWarehouse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!whForm.name.trim()) return;
    setSubmitting(true);
    try {
      const code = `WH-${Math.floor(100 + Math.random() * 899)}`;
      await createEntity<Warehouse>(
        'warehouses',
        {
          id: generateDocId('WH'),
          warehouseCode: code,
          name: whForm.name.trim(),
          storageType: whForm.storageType,
          location: whForm.location.trim() || `${whForm.city} Agro Logistics Park`,
          city: whForm.city.trim(),
          state: whForm.state.trim(),
          totalCapacityMt: Number(whForm.totalCapacityMt),
          occupiedCapacityMt: 0,
          temperatureC: Number(whForm.temperatureC),
          humidityPercent: Number(whForm.humidityPercent),
          lastInspectionDate: todayIso(),
          damageWastageMt: 0,
          status: 'Active',
        },
        actor,
        {
          module: 'Warehouse Management',
          action: 'CREATE_WAREHOUSE',
          entityType: 'Warehouse',
          summary: `Registered ${code} (${whForm.name.trim()} - ${whForm.storageType})`,
        }
      );
      notify('success', `Warehouse ${code} created.`);
      setWhModal(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Warehouse creation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateBin = async (e: React.FormEvent) => {
    e.preventDefault();
    const wh = data.warehouses.find((w) => w.id === binForm.warehouseId);
    if (!wh || !binForm.binCode.trim()) return;
    setSubmitting(true);
    try {
      await createEntity<StorageBin>(
        'storage_bins',
        {
          id: generateDocId('BIN'),
          binCode: binForm.binCode.trim().toUpperCase(),
          warehouseId: wh.id,
          warehouseName: wh.name,
          zone: binForm.zone.trim(),
          capacityMt: Number(binForm.capacityMt),
          occupiedMt: 0,
          materialName: 'Unassigned',
          batchNumber: '-',
          status: 'Available',
        },
        actor,
        {
          module: 'Warehouse Management',
          action: 'CREATE_BIN',
          entityType: 'StorageBin',
          summary: `Added bin ${binForm.binCode.trim().toUpperCase()} to ${wh.name}`,
        }
      );
      notify('success', `Storage bin ${binForm.binCode.trim().toUpperCase()} created.`);
      setBinModal(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to create storage bin.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateTelemetry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!telemetryModal) return;
    setSubmitting(true);
    try {
      const delta = Math.max(0, Number(telemetryForm.damageWastageDeltaMt));
      const newWastage = Number((telemetryModal.damageWastageMt + delta).toFixed(2));
      const newOccupied = Math.max(
        0,
        Number((telemetryModal.occupiedCapacityMt - delta).toFixed(2))
      );

      await updateEntity(
        'warehouses',
        telemetryModal.id,
        {
          temperatureC: Number(telemetryForm.temperatureC),
          humidityPercent: Number(telemetryForm.humidityPercent),
          damageWastageMt: newWastage,
          occupiedCapacityMt: newOccupied,
          lastInspectionDate: todayIso(),
          status: telemetryForm.status,
        },
        actor,
        {
          module: 'Warehouse Management',
          action: 'WAREHOUSE_INSPECTION',
          entityType: 'Warehouse',
          summary: `Logged climate & damage check for ${telemetryModal.name} (${telemetryForm.temperatureC}°C, ${telemetryForm.humidityPercent}% RH, +${delta} MT wastage)`,
        }
      );

      if (
        telemetryModal.storageType === 'Cold Storage' &&
        Number(telemetryForm.temperatureC) > 8
      ) {
        await createNotification(
          `Cold Storage Excursion: ${telemetryModal.name}`,
          `Temperature logged at ${telemetryForm.temperatureC}°C (above 8°C threshold).`,
          'Cold Chain Alert',
          'Critical',
          'AG08',
          telemetryModal.id,
          actor
        );
      }

      notify('success', `Inspection & telemetry saved for ${telemetryModal.name}.`);
      setTelemetryModal(null);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to update warehouse.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleBinStatus = async (bin: StorageBin) => {
    const nextStatus: StorageBin['status'] =
      bin.status === 'Quarantine' ? (bin.occupiedMt > 0 ? 'Occupied' : 'Available') : 'Quarantine';
    try {
      await updateEntity(
        'storage_bins',
        bin.id,
        { status: nextStatus },
        actor,
        {
          module: 'Warehouse Management',
          action: 'UPDATE_BIN_STATUS',
          entityType: 'StorageBin',
          summary: `Bin ${bin.binCode} (${bin.warehouseName}) moved to ${nextStatus}`,
        }
      );
      notify('success', `Bin ${bin.binCode} marked as ${nextStatus}.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to update bin status.');
    }
  };

  const binColumns: ColumnDef<StorageBin>[] = [
    {
      key: 'binCode',
      header: 'Bin Code',
      sortValue: (b) => b.binCode,
      render: (b) => <span className="font-mono font-semibold text-[#0A6ED1]">{b.binCode}</span>,
    },
    {
      key: 'wh',
      header: 'Warehouse & Zone',
      sortValue: (b) => b.warehouseName,
      render: (b) => (
        <div>
          <p className="font-medium">{b.warehouseName}</p>
          <p className="text-[11px] text-slate-500">{b.zone}</p>
        </div>
      ),
    },
    {
      key: 'material',
      header: 'Stored Material / Batch',
      render: (b) => (
        <div>
          <p className="font-medium">{b.materialName || 'Unassigned'}</p>
          <p className="text-[11px] font-mono text-slate-500">{b.batchNumber}</p>
        </div>
      ),
    },
    {
      key: 'util',
      header: 'Occupied / Capacity',
      align: 'right',
      sortValue: (b) => b.occupiedMt,
      render: (b) => {
        const pct = b.capacityMt > 0 ? Math.min(100, (b.occupiedMt / b.capacityMt) * 100) : 0;
        return (
          <div className="text-right">
            <span className="font-mono">
              {formatNumber(b.occupiedMt)} / {formatNumber(b.capacityMt)} MT
            </span>
            <p className="text-[10px] text-slate-500">{pct.toFixed(0)}% used</p>
          </div>
        );
      },
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (b) => b.status,
      render: (b) => <StatusBadge status={b.status} />,
    },
    ...(canWrite
      ? [
          {
            key: 'actions',
            header: 'Action',
            align: 'right' as const,
            render: (b: StorageBin) =>
              b.status !== 'Full' ? (
                <button
                  type="button"
                  onClick={() => handleToggleBinStatus(b)}
                  className="px-2 py-1 text-xs font-medium rounded border border-[#D9E0E6] dark:border-[#223244] hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {b.status === 'Quarantine' ? 'Release' : 'Quarantine'}
                </button>
              ) : (
                <span className="text-[11px] text-slate-400">Full</span>
              ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-[#1D2D3E] dark:text-white">
            Warehouse, Silo & Cold-Chain Management (AG08)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Real-time storage capacity utilisation, cold-storage telemetry, storage bin tracking, and wastage logs.
          </p>
        </div>
        {canWrite && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setBinForm((f) => ({ ...f, warehouseId: data.warehouses[0]?.id || '' }));
                setBinModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded border border-[#D9E0E6] dark:border-[#223244] bg-white dark:bg-[#131D2B] hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Plus className="w-3.5 h-3.5" /> Add Storage Bin
            </button>
            <button
              type="button"
              onClick={() => setWhModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#0A6ED1] hover:bg-[#085CAF] text-white rounded"
            >
              <Plus className="w-3.5 h-3.5" /> New Warehouse
            </button>
          </div>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Active Facilities</p>
          <p className="text-xl font-bold font-mono tabular-nums mt-1">{data.warehouses.length}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">{data.storageBins.length} configured bins</p>
        </div>
        <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Occupied / Total Capacity</p>
          <p className="text-xl font-bold font-mono tabular-nums mt-1">
            {formatNumber(summary.totalOcc)} / {formatNumber(summary.totalCap)} MT
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Across silos & cold rooms</p>
        </div>
        <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Network Utilisation</p>
          <p className="text-xl font-bold font-mono tabular-nums text-[#0A6ED1] dark:text-[#4DB1FF] mt-1">
            {summary.utilPct.toFixed(1)}%
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Occupied / Total * 100</p>
        </div>
        <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Recorded Damage / Wastage</p>
          <p className="text-xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-1">
            {formatNumber(summary.totalWastage)} MT
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Cumulative shrinkage</p>
        </div>
      </div>

      <div className="flex items-center gap-1 border-b border-[#D9E0E6] dark:border-[#223244]">
        <button
          type="button"
          onClick={() => setTab('warehouses')}
          className={`px-4 py-2 text-xs font-medium border-b-2 ${
            tab === 'warehouses'
              ? 'border-[#0A6ED1] text-[#0A6ED1] dark:text-[#4DB1FF]'
              : 'border-transparent text-slate-500'
          }`}
        >
          Storage Facilities ({data.warehouses.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('bins')}
          className={`px-4 py-2 text-xs font-medium border-b-2 ${
            tab === 'bins'
              ? 'border-[#0A6ED1] text-[#0A6ED1] dark:text-[#4DB1FF]'
              : 'border-transparent text-slate-500'
          }`}
        >
          Bin Allocation Ledger ({data.storageBins.length})
        </button>
      </div>

      {tab === 'warehouses' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {data.warehouses.map((w) => {
            const util =
              w.totalCapacityMt > 0
                ? Number(((w.occupiedCapacityMt / w.totalCapacityMt) * 100).toFixed(1))
                : 0;
            const overloaded = util > 100 || w.status === 'Overloaded';
            return (
              <div
                key={w.id}
                className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="p-2 rounded bg-[#EBF5FF] dark:bg-[#10263D] text-[#0A6ED1] dark:text-[#4DB1FF]">
                        <WarehouseIcon className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="text-xs font-mono text-slate-500">{w.warehouseCode}</p>
                        <h3 className="text-sm font-bold text-[#1D2D3E] dark:text-white">
                          {w.name}
                        </h3>
                      </div>
                    </div>
                    <StatusBadge status={w.status} />
                  </div>

                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
                    {w.storageType} · {w.city}, {w.state}
                  </p>

                  {/* Capacity Bar */}
                  <div className="mt-3">
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-slate-500">Capacity Utilisation</span>
                      <span
                        className={`font-mono font-semibold ${
                          overloaded ? 'text-red-600' : 'text-[#1D2D3E] dark:text-slate-100'
                        }`}
                      >
                        {formatNumber(w.occupiedCapacityMt)} / {formatNumber(w.totalCapacityMt)} MT (
                        {util}%)
                      </span>
                    </div>
                    <div className="h-2 rounded bg-slate-100 dark:bg-[#1E2B3B] overflow-hidden">
                      <div
                        className={`h-full transition-all ${
                          overloaded
                            ? 'bg-red-600'
                            : util > 85
                            ? 'bg-amber-500'
                            : 'bg-[#0A6ED1]'
                        }`}
                        style={{ width: `${Math.min(100, util)}%` }}
                      />
                    </div>
                  </div>

                  {/* Telemetry Row */}
                  <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-[#EAEEF2] dark:border-[#1E2B3B] text-xs">
                    <div className="flex items-center gap-1.5">
                      <Thermometer className="w-3.5 h-3.5 text-[#0A6ED1]" />
                      <div>
                        <p className="text-[10px] text-slate-500">Temp</p>
                        <p className="font-mono font-semibold">{w.temperatureC}°C</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Droplets className="w-3.5 h-3.5 text-sky-500" />
                      <div>
                        <p className="text-[10px] text-slate-500">Humidity</p>
                        <p className="font-mono font-semibold">{w.humidityPercent}%</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                      <div>
                        <p className="text-[10px] text-slate-500">Wastage</p>
                        <p className="font-mono font-semibold">{w.damageWastageMt} MT</p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[#EAEEF2] dark:border-[#1E2B3B] text-[11px] text-slate-500">
                  <span>Last Check: {w.lastInspectionDate}</span>
                  {canWrite && (
                    <button
                      type="button"
                      onClick={() => openTelemetry(w)}
                      className="px-2.5 py-1 text-xs font-medium text-[#0A6ED1] hover:bg-[#EBF5FF] dark:hover:bg-[#10263D] rounded"
                    >
                      Log Telemetry / Damage
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'bins' && (
        <DataTable
          data={data.storageBins}
          columns={binColumns}
          searchPlaceholder="Search bin code, warehouse, material, batch..."
          searchKeys={(b) => `${b.binCode} ${b.warehouseName} ${b.materialName} ${b.batchNumber}`}
          statusFilterKey={(b) => b.status}
          statusOptions={['Available', 'Occupied', 'Full', 'Quarantine']}
        />
      )}

      {/* New Warehouse Modal */}
      <Modal
        open={whModal}
        onClose={() => setWhModal(false)}
        title="Commission New Warehouse / Silo"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleCreateWarehouse} className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="md:col-span-2">
            <label className="block font-medium mb-1">Facility Name *</label>
            <input
              type="text"
              required
              placeholder="e.g., Indore Cold-Chain Packhouse"
              value={whForm.name}
              onChange={(e) => setWhForm((f) => ({ ...f, name: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Storage Type</label>
            <select
              value={whForm.storageType}
              onChange={(e) =>
                setWhForm((f) => ({
                  ...f,
                  storageType: e.target.value as Warehouse['storageType'],
                }))
              }
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            >
              <option>Grain Silos</option>
              <option>Cold Storage</option>
              <option>General Warehouse</option>
              <option>Fertiliser Warehouse</option>
              <option>Seed Warehouse</option>
              <option>Agrochemical Warehouse</option>
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Rated Capacity (MT)</label>
            <input
              type="number"
              min="10"
              required
              value={whForm.totalCapacityMt}
              onChange={(e) =>
                setWhForm((f) => ({ ...f, totalCapacityMt: Number(e.target.value) }))
              }
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block font-medium mb-1">Industrial Park / Location Address</label>
            <input
              type="text"
              placeholder="e.g., Phase II Agro Logistics Park, Bypass Road"
              value={whForm.location}
              onChange={(e) => setWhForm((f) => ({ ...f, location: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">City *</label>
            <input
              type="text"
              required
              value={whForm.city}
              onChange={(e) => setWhForm((f) => ({ ...f, city: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">State *</label>
            <input
              type="text"
              required
              value={whForm.state}
              onChange={(e) => setWhForm((f) => ({ ...f, state: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Target Temp (°C)</label>
            <input
              type="number"
              step="0.5"
              value={whForm.temperatureC}
              onChange={(e) => setWhForm((f) => ({ ...f, temperatureC: Number(e.target.value) }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Humidity (%)</label>
            <input
              type="number"
              min="0"
              max="100"
              value={whForm.humidityPercent}
              onChange={(e) =>
                setWhForm((f) => ({ ...f, humidityPercent: Number(e.target.value) }))
              }
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
            />
          </div>
          <div className="md:col-span-2 flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setWhModal(false)}
              className="px-4 py-2 rounded border border-[#D9E0E6] dark:border-[#223244]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded bg-[#0A6ED1] hover:bg-[#085CAF] text-white font-medium disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Create Facility'}
            </button>
          </div>
        </form>
      </Modal>

      {/* New Bin Modal */}
      <Modal
        open={binModal}
        onClose={() => setBinModal(false)}
        title="Add Storage Bin / Rack"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateBin} className="space-y-3 text-xs">
          <div>
            <label className="block font-medium mb-1">Warehouse *</label>
            <select
              required
              value={binForm.warehouseId}
              onChange={(e) => setBinForm((f) => ({ ...f, warehouseId: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            >
              {data.warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.warehouseCode})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Bin Code *</label>
            <input
              type="text"
              required
              placeholder="e.g., SILO-A04"
              value={binForm.binCode}
              onChange={(e) => setBinForm((f) => ({ ...f, binCode: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">Zone</label>
              <input
                type="text"
                value={binForm.zone}
                onChange={(e) => setBinForm((f) => ({ ...f, zone: e.target.value }))}
                className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Capacity (MT)</label>
              <input
                type="number"
                min="1"
                required
                value={binForm.capacityMt}
                onChange={(e) => setBinForm((f) => ({ ...f, capacityMt: Number(e.target.value) }))}
                className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setBinModal(false)}
              className="px-4 py-2 rounded border border-[#D9E0E6] dark:border-[#223244]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded bg-[#0A6ED1] hover:bg-[#085CAF] text-white font-medium disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Create Bin'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Telemetry & Damage Modal */}
      <Modal
        open={Boolean(telemetryModal)}
        onClose={() => setTelemetryModal(null)}
        title={`Facility Telemetry & Damage Log — ${telemetryModal?.name || ''}`}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleUpdateTelemetry} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">Temperature (°C)</label>
              <input
                type="number"
                step="0.5"
                value={telemetryForm.temperatureC}
                onChange={(e) =>
                  setTelemetryForm((f) => ({ ...f, temperatureC: Number(e.target.value) }))
                }
                className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Relative Humidity (%)</label>
              <input
                type="number"
                min="0"
                max="100"
                value={telemetryForm.humidityPercent}
                onChange={(e) =>
                  setTelemetryForm((f) => ({ ...f, humidityPercent: Number(e.target.value) }))
                }
                className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
              />
            </div>
          </div>
          <div>
            <label className="block font-medium mb-1">Report Additional Spoilage / Damage (MT)</label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={telemetryForm.damageWastageDeltaMt}
              onChange={(e) =>
                setTelemetryForm((f) => ({ ...f, damageWastageDeltaMt: Number(e.target.value) }))
              }
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Facility Operational Status</label>
            <select
              value={telemetryForm.status}
              onChange={(e) =>
                setTelemetryForm((f) => ({ ...f, status: e.target.value as Warehouse['status'] }))
              }
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            >
              <option value="Active">Active</option>
              <option value="Overloaded">Overloaded</option>
              <option value="Maintenance">Maintenance</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setTelemetryModal(null)}
              className="px-4 py-2 rounded border border-[#D9E0E6] dark:border-[#223244]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded bg-[#0A6ED1] hover:bg-[#085CAF] text-white font-medium disabled:opacity-50"
            >
              {submitting ? 'Updating...' : 'Save Inspection'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
