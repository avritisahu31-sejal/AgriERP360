import React, { useMemo, useState } from 'react';
import { CheckCircle2, FileCheck, Plus, Snowflake, Truck } from 'lucide-react';
import { canRoleWrite } from '../../config/roles';
import { useErp } from '../../context/ErpContext';
import { createEntity, updateEntity } from '../../services/erpService';
import { Shipment, Vehicle } from '../../types/erp';
import { formatInr, formatInrCompact, formatNumber, generateDocId, todayIso } from '../../utils/formatters';
import { ColumnDef, DataTable } from '../common/DataTable';
import { Modal } from '../common/Modal';
import { StatusBadge } from '../common/StatusBadge';

export const LogisticsManagementView: React.FC = () => {
  const { data, activeRole, actor, notify } = useErp();
  const canWrite = canRoleWrite(activeRole, 'AG12');

  const [tab, setTab] = useState<'shipments' | 'fleet'>('shipments');
  const [shipModal, setShipModal] = useState(false);
  const [vehModal, setVehModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [shipForm, setShipForm] = useState({
    movementType: 'Commodity Bulk' as Shipment['movementType'],
    referenceNo: '',
    vehicleId: '',
    origin: 'Raipur Silo Complex',
    destination: 'Nagpur Regional Hub',
    cargoMaterial: 'Sona Masoori Paddy',
    weightMt: 18,
    distanceKm: 285,
    freightCostInr: 28500,
    expectedArrival: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
  });

  const [vehForm, setVehForm] = useState({
    vehicleNo: '',
    transporterName: '',
    vehicleType: 'Bulk Grain Truck' as Vehicle['vehicleType'],
    capacityMt: 20,
    driverName: '',
    driverPhone: '+91 98260 00000',
    coldChainEquipped: false,
  });

  const stats = useMemo(() => {
    const inTransit = data.shipments.filter((s) => s.status === 'In Transit').length;
    const totalFreight = data.shipments.reduce((s, sh) => s + sh.freightCostInr, 0);
    const podPending = data.shipments.filter(
      (s) => !s.podUploaded && s.status !== 'Cancelled'
    ).length;
    const coldFleet = data.vehicles.filter((v) => v.coldChainEquipped).length;
    return { inTransit, totalFreight, podPending, coldFleet };
  }, [data.shipments, data.vehicles]);

  const handleCreateShipment = async (e: React.FormEvent) => {
    e.preventDefault();
    const veh = data.vehicles.find((v) => v.id === shipForm.vehicleId) || data.vehicles[0];
    if (!veh) return;
    setSubmitting(true);
    try {
      const shipmentNo = `SHP-2026-${501 + data.shipments.length + Math.floor(Math.random() * 50)}`;
      const challanNo = `DC-${Math.floor(10000 + Math.random() * 89999)}`;
      const ewayBillNo = `EWB-${Math.floor(10000000 + Math.random() * 89999999)}`;
      await createEntity<Shipment>(
        'shipments',
        {
          id: generateDocId('SHP'),
          shipmentNo,
          movementType: shipForm.movementType,
          referenceNo: shipForm.referenceNo.trim() || challanNo,
          vehicleId: veh.id,
          vehicleNo: veh.vehicleNo,
          transporterName: veh.transporterName,
          driverName: veh.driverName,
          origin: shipForm.origin.trim(),
          destination: shipForm.destination.trim(),
          cargoMaterial: shipForm.cargoMaterial.trim(),
          weightMt: Number(shipForm.weightMt),
          distanceKm: Number(shipForm.distanceKm),
          freightCostInr: Number(shipForm.freightCostInr),
          challanNo,
          ewayBillNo,
          podUploaded: false,
          dispatchDate: todayIso(),
          expectedArrival: shipForm.expectedArrival,
          freightPaid: false,
          status: 'In Transit',
        },
        actor,
        {
          module: 'Logistics',
          action: 'DISPATCH_SHIPMENT',
          entityType: 'Shipment',
          summary: `Dispatched ${shipmentNo} (${shipForm.movementType}) via ${veh.vehicleNo} — ${shipForm.origin} to ${shipForm.destination}`,
        }
      );

      await updateEntity('vehicles', veh.id, { status: 'In Transit' }, actor);
      notify('success', `Shipment ${shipmentNo} dispatched with E-Way Bill ${ewayBillNo}.`);
      setShipModal(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Shipment dispatch failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateShipmentStatus = async (
    sh: Shipment,
    nextStatus: Shipment['status'],
    markPod = false,
    payFreight = false
  ) => {
    try {
      await updateEntity(
        'shipments',
        sh.id,
        {
          status: nextStatus,
          podUploaded: markPod ? true : sh.podUploaded,
          freightPaid: payFreight ? true : sh.freightPaid,
        },
        actor,
        {
          module: 'Logistics',
          action: 'UPDATE_SHIPMENT',
          entityType: 'Shipment',
          summary: `Updated ${sh.shipmentNo} -> ${nextStatus}${markPod ? ' (POD Verified)' : ''}`,
        }
      );
      if (nextStatus === 'Completed' && sh.vehicleId) {
        await updateEntity('vehicles', sh.vehicleId, { status: 'Available' }, actor);
      }
      notify('success', `${sh.shipmentNo} updated to ${nextStatus}.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Shipment update failed.');
    }
  };

  const handleCreateVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vehForm.vehicleNo.trim() || !vehForm.transporterName.trim()) return;
    setSubmitting(true);
    try {
      await createEntity<Vehicle>(
        'vehicles',
        {
          id: generateDocId('VEH'),
          vehicleNo: vehForm.vehicleNo.trim().toUpperCase(),
          transporterName: vehForm.transporterName.trim(),
          vehicleType: vehForm.vehicleType,
          capacityMt: Number(vehForm.capacityMt),
          driverName: vehForm.driverName.trim() || 'Assigned Fleet Driver',
          driverPhone: vehForm.driverPhone.trim(),
          coldChainEquipped:
            vehForm.coldChainEquipped || vehForm.vehicleType === 'Reefer Cold-Chain',
          utilisationPercent: 72,
          status: 'Available',
        },
        actor,
        {
          module: 'Logistics',
          action: 'REGISTER_VEHICLE',
          entityType: 'Vehicle',
          summary: `Registered fleet vehicle ${vehForm.vehicleNo.trim().toUpperCase()} (${vehForm.transporterName.trim()})`,
        }
      );
      notify('success', `Vehicle ${vehForm.vehicleNo.trim().toUpperCase()} added to fleet.`);
      setVehModal(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Vehicle creation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleVehicleStatus = async (veh: Vehicle) => {
    const nextStatus: Vehicle['status'] =
      veh.status === 'Maintenance' ? 'Available' : 'Maintenance';
    try {
      await updateEntity(
        'vehicles',
        veh.id,
        { status: nextStatus },
        actor,
        {
          module: 'Logistics',
          action: 'UPDATE_VEHICLE_STATUS',
          entityType: 'Vehicle',
          summary: `Vehicle ${veh.vehicleNo} status changed to ${nextStatus}`,
        }
      );
      notify('success', `${veh.vehicleNo} marked ${nextStatus}.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Vehicle update failed.');
    }
  };

  const shipColumns: ColumnDef<Shipment>[] = [
    {
      key: 'no',
      header: 'Shipment / Docs',
      sortValue: (s) => s.shipmentNo,
      render: (s) => (
        <div>
          <p className="font-mono font-semibold text-[#0A6ED1] dark:text-[#4DB1FF]">
            {s.shipmentNo}
          </p>
          <p className="text-[11px] font-mono text-slate-500">
            {s.challanNo} · {s.ewayBillNo}
          </p>
        </div>
      ),
    },
    {
      key: 'route',
      header: 'Corridor & Cargo',
      sortValue: (s) => s.origin,
      render: (s) => (
        <div>
          <p className="font-medium">
            {s.origin} → {s.destination}
          </p>
          <p className="text-[11px] text-slate-500">
            {s.movementType} · {s.cargoMaterial} ({formatNumber(s.weightMt)} MT)
          </p>
        </div>
      ),
    },
    {
      key: 'fleet',
      header: 'Vehicle / Transporter',
      render: (s) => (
        <div>
          <p className="font-mono text-xs font-medium">{s.vehicleNo}</p>
          <p className="text-[11px] text-slate-500">{s.transporterName}</p>
        </div>
      ),
    },
    {
      key: 'freight',
      header: 'Freight (INR)',
      align: 'right',
      sortValue: (s) => s.freightCostInr,
      render: (s) => (
        <div className="text-right font-mono">
          <p className="font-semibold">{formatInr(s.freightCostInr)}</p>
          <p className="text-[10px] text-slate-500">
            {s.freightPaid ? 'Settled' : 'Unpaid'} · {s.podUploaded ? 'POD OK' : 'POD Pending'}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (s) => s.status,
      render: (s) => <StatusBadge status={s.status} />,
    },
    {
      key: 'actions',
      header: 'Execution',
      align: 'right',
      render: (s) =>
        canWrite && s.status !== 'Completed' && s.status !== 'Cancelled' ? (
          <div className="inline-flex items-center gap-1">
            {s.status !== 'Delayed' && (
              <button
                type="button"
                onClick={() => handleUpdateShipmentStatus(s, 'Delayed', s.podUploaded, s.freightPaid)}
                className="px-2 py-1 text-[11px] rounded border border-amber-300 text-amber-700 dark:border-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40"
              >
                Mark Delayed
              </button>
            )}
            {!s.freightPaid && (
              <button
                type="button"
                onClick={() => handleUpdateShipmentStatus(s, s.status, s.podUploaded, true)}
                className="px-2 py-1 text-[11px] rounded border border-[#D9E0E6] dark:border-[#223244] hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Settle Freight
              </button>
            )}
            <button
              type="button"
              onClick={() => handleUpdateShipmentStatus(s, 'Completed', true, true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-emerald-600 hover:bg-emerald-700 text-white rounded"
            >
              <FileCheck className="w-3 h-3" /> Complete + POD
            </button>
          </div>
        ) : (
          <span className="text-[11px] text-slate-400">
            {s.status === 'Cancelled' ? 'Cancelled' : 'Delivered'}
          </span>
        ),
    },
  ];

  const fleetColumns: ColumnDef<Vehicle>[] = [
    {
      key: 'no',
      header: 'Vehicle No',
      sortValue: (v) => v.vehicleNo,
      render: (v) => (
        <div className="flex items-center gap-2">
          <span className="font-mono font-semibold text-[#0A6ED1]">{v.vehicleNo}</span>
          {v.coldChainEquipped && (
            <span title="Cold-Chain Reefer Equipped">
              <Snowflake className="w-3.5 h-3.5 text-sky-500" />
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'trans',
      header: 'Transporter & Type',
      sortValue: (v) => v.transporterName,
      render: (v) => (
        <div>
          <p className="font-medium">{v.transporterName}</p>
          <p className="text-[11px] text-slate-500">{v.vehicleType}</p>
        </div>
      ),
    },
    {
      key: 'driver',
      header: 'Driver',
      render: (v) => (
        <div>
          <p className="font-medium">{v.driverName}</p>
          <p className="text-[11px] font-mono text-slate-500">{v.driverPhone}</p>
        </div>
      ),
    },
    {
      key: 'cap',
      header: 'Capacity / Util',
      align: 'right',
      render: (v) => (
        <span className="font-mono">
          {v.capacityMt} MT · {v.utilisationPercent}%
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (v) => v.status,
      render: (v) => <StatusBadge status={v.status} />,
    },
    ...(canWrite
      ? [
          {
            key: 'actions',
            header: 'Availability',
            align: 'right' as const,
            render: (v: Vehicle) =>
              v.status !== 'In Transit' ? (
                <button
                  type="button"
                  onClick={() => handleToggleVehicleStatus(v)}
                  className="px-2 py-1 text-xs rounded border border-[#D9E0E6] dark:border-[#223244] hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {v.status === 'Maintenance' ? 'Mark Available' : 'Maintenance'}
                </button>
              ) : (
                <span className="text-[11px] text-slate-400">On Trip</span>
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
            Agri-Logistics, Cold-Chain & Fleet Transport (AG12)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Farm-to-silo pickups, reefer cold-chain dispatches, E-Way bills, delivery challans, POD confirmation, and freight billing.
          </p>
        </div>
        {canWrite && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setVehModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded border border-[#D9E0E6] dark:border-[#223244] bg-white dark:bg-[#131D2B] hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Truck className="w-3.5 h-3.5" /> Register Vehicle
            </button>
            <button
              type="button"
              onClick={() => {
                setShipForm((f) => ({ ...f, vehicleId: data.vehicles[0]?.id || '' }));
                setShipModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#0A6ED1] hover:bg-[#085CAF] text-white rounded"
            >
              <Plus className="w-3.5 h-3.5" /> Dispatch Shipment
            </button>
          </div>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Active In-Transit</p>
          <p className="text-xl font-bold font-mono tabular-nums text-[#0A6ED1] dark:text-[#4DB1FF] mt-1">
            {stats.inTransit}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">{data.shipments.length} total shipments</p>
        </div>
        <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Total Freight Spend</p>
          <p className="text-xl font-bold font-mono tabular-nums mt-1">
            {formatInrCompact(stats.totalFreight)}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Primary & secondary transport</p>
        </div>
        <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-3.5">
          <p className="text-[11px] font-medium text-slate-500">POD Pending</p>
          <p className="text-xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-1">
            {stats.podPending}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Awaiting proof of delivery</p>
        </div>
        <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Cold-Chain Reefer Fleet</p>
          <p className="text-xl font-bold font-mono tabular-nums text-sky-600 dark:text-sky-400 mt-1">
            {stats.coldFleet} / {data.vehicles.length}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Temperature-controlled vehicles</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-[#D9E0E6] dark:border-[#223244]">
        <button
          type="button"
          onClick={() => setTab('shipments')}
          className={`px-4 py-2 text-xs font-medium border-b-2 ${
            tab === 'shipments'
              ? 'border-[#0A6ED1] text-[#0A6ED1] dark:text-[#4DB1FF]'
              : 'border-transparent text-slate-500'
          }`}
        >
          Shipments & E-Way Bills ({data.shipments.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('fleet')}
          className={`px-4 py-2 text-xs font-medium border-b-2 ${
            tab === 'fleet'
              ? 'border-[#0A6ED1] text-[#0A6ED1] dark:text-[#4DB1FF]'
              : 'border-transparent text-slate-500'
          }`}
        >
          Transporters & Fleet ({data.vehicles.length})
        </button>
      </div>

      {tab === 'shipments' && (
        <DataTable
          data={data.shipments}
          columns={shipColumns}
          searchPlaceholder="Search shipment, challan, e-way bill, origin, destination..."
          searchKeys={(s) =>
            `${s.shipmentNo} ${s.challanNo} ${s.ewayBillNo} ${s.origin} ${s.destination} ${s.cargoMaterial} ${s.vehicleNo}`
          }
          statusFilterKey={(s) => s.status}
          statusOptions={['Pending', 'In Transit', 'Completed', 'Delayed', 'Cancelled']}
        />
      )}

      {tab === 'fleet' && (
        <DataTable
          data={data.vehicles}
          columns={fleetColumns}
          searchPlaceholder="Search vehicle number, transporter, driver..."
          searchKeys={(v) => `${v.vehicleNo} ${v.transporterName} ${v.vehicleType} ${v.driverName}`}
          statusFilterKey={(v) => v.status}
          statusOptions={['Available', 'In Transit', 'Maintenance']}
        />
      )}

      {/* Dispatch Shipment Modal */}
      <Modal
        open={shipModal}
        onClose={() => setShipModal(false)}
        title="Dispatch Agricultural Shipment"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleCreateShipment} className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block font-medium mb-1">Movement Type</label>
            <select
              value={shipForm.movementType}
              onChange={(e) =>
                setShipForm((f) => ({
                  ...f,
                  movementType: e.target.value as Shipment['movementType'],
                }))
              }
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            >
              <option>Farm-to-Warehouse</option>
              <option>Warehouse-to-Plant</option>
              <option>Cold-Chain</option>
              <option>Perishable Movement</option>
              <option>Commodity Bulk</option>
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Assigned Vehicle *</label>
            <select
              required
              value={shipForm.vehicleId}
              onChange={(e) => setShipForm((f) => ({ ...f, vehicleId: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            >
              {data.vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.vehicleNo} ({v.vehicleType} · {v.capacityMt} MT)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Origin *</label>
            <input
              type="text"
              required
              value={shipForm.origin}
              onChange={(e) => setShipForm((f) => ({ ...f, origin: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Destination *</label>
            <input
              type="text"
              required
              value={shipForm.destination}
              onChange={(e) => setShipForm((f) => ({ ...f, destination: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Cargo Commodity *</label>
            <input
              type="text"
              required
              value={shipForm.cargoMaterial}
              onChange={(e) => setShipForm((f) => ({ ...f, cargoMaterial: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Reference Doc (PO / SO)</label>
            <input
              type="text"
              placeholder="e.g., SO-2026-601"
              value={shipForm.referenceNo}
              onChange={(e) => setShipForm((f) => ({ ...f, referenceNo: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
            />
          </div>
          <div className="grid grid-cols-3 gap-2 md:col-span-2">
            <div>
              <label className="block font-medium mb-1">Weight (MT)</label>
              <input
                type="number"
                min="0.5"
                step="0.5"
                value={shipForm.weightMt}
                onChange={(e) => setShipForm((f) => ({ ...f, weightMt: Number(e.target.value) }))}
                className="w-full px-2.5 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Distance (KM)</label>
              <input
                type="number"
                min="1"
                value={shipForm.distanceKm}
                onChange={(e) => setShipForm((f) => ({ ...f, distanceKm: Number(e.target.value) }))}
                className="w-full px-2.5 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Freight (INR)</label>
              <input
                type="number"
                min="500"
                value={shipForm.freightCostInr}
                onChange={(e) =>
                  setShipForm((f) => ({ ...f, freightCostInr: Number(e.target.value) }))
                }
                className="w-full px-2.5 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
              />
            </div>
          </div>
          <div className="md:col-span-2">
            <label className="block font-medium mb-1">Expected Arrival Date *</label>
            <input
              type="date"
              required
              value={shipForm.expectedArrival}
              onChange={(e) => setShipForm((f) => ({ ...f, expectedArrival: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div className="md:col-span-2 flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShipModal(false)}
              className="px-4 py-2 rounded border border-[#D9E0E6] dark:border-[#223244]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#0A6ED1] hover:bg-[#085CAF] text-white font-medium disabled:opacity-50"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {submitting ? 'Dispatching...' : 'Generate E-Way Bill & Dispatch'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Register Vehicle Modal */}
      <Modal
        open={vehModal}
        onClose={() => setVehModal(false)}
        title="Register Transporter & Fleet Vehicle"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateVehicle} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">Vehicle Reg No *</label>
              <input
                type="text"
                required
                placeholder="CG-04-MN-8821"
                value={vehForm.vehicleNo}
                onChange={(e) => setVehForm((f) => ({ ...f, vehicleNo: e.target.value }))}
                className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Vehicle Type</label>
              <select
                value={vehForm.vehicleType}
                onChange={(e) =>
                  setVehForm((f) => ({
                    ...f,
                    vehicleType: e.target.value as Vehicle['vehicleType'],
                  }))
                }
                className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
              >
                <option>Bulk Grain Truck</option>
                <option>Reefer Cold-Chain</option>
                <option>Container Trailer</option>
                <option>Farm Pickup</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-medium mb-1">Transporter Company *</label>
            <input
              type="text"
              required
              placeholder="e.g., Mahanadi Cold Logistics Pvt. Ltd."
              value={vehForm.transporterName}
              onChange={(e) => setVehForm((f) => ({ ...f, transporterName: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">Driver Name *</label>
              <input
                type="text"
                required
                value={vehForm.driverName}
                onChange={(e) => setVehForm((f) => ({ ...f, driverName: e.target.value }))}
                className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Payload Capacity (MT)</label>
              <input
                type="number"
                min="1"
                value={vehForm.capacityMt}
                onChange={(e) => setVehForm((f) => ({ ...f, capacityMt: Number(e.target.value) }))}
                className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
              />
            </div>
          </div>
          <div>
            <label className="block font-medium mb-1">Driver Contact Phone *</label>
            <input
              type="text"
              required
              value={vehForm.driverPhone}
              onChange={(e) => setVehForm((f) => ({ ...f, driverPhone: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
            />
          </div>
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={vehForm.coldChainEquipped}
              onChange={(e) =>
                setVehForm((f) => ({ ...f, coldChainEquipped: e.target.checked }))
              }
            />
            <span>Active Temperature Telemetry / Cold-Chain Equipped</span>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setVehModal(false)}
              className="px-4 py-2 rounded border border-[#D9E0E6] dark:border-[#223244]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded bg-[#0A6ED1] hover:bg-[#085CAF] text-white font-medium disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Add Vehicle'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
