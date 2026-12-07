import React, { useEffect, useState } from 'react';
import { Check, Edit3, Plus, Trash2, X } from 'lucide-react';
import { canRoleApprove, canRoleDelete, canRoleWrite } from '../../config/roles';
import { useErp } from '../../context/ErpContext';
import { createEntity, deleteEntity, updateEntity } from '../../services/erpService';
import { Farm, Farmer } from '../../types/erp';
import { formatNumber, todayIso } from '../../utils/formatters';
import { ColumnDef, DataTable } from '../common/DataTable';
import { ConfirmDialog, Modal } from '../common/Modal';
import { StatusBadge } from '../common/StatusBadge';

export const FarmerManagementView: React.FC<{ initialTab?: 'farmers' | 'farms' }> = ({
  initialTab = 'farmers',
}) => {
  const { data, activeRole, actor, notify, activeModule } = useErp();
  const [tab, setTab] = useState<'farmers' | 'farms'>(initialTab);
  const canWrite = canRoleWrite(activeRole, tab === 'farms' ? 'AG02' : 'AG01');
  const canApprove = canRoleApprove(activeRole, 'AG01');
  const canDel = canRoleDelete(activeRole);
  const [detailFarmer, setDetailFarmer] = useState<Farmer | null>(null);

  useEffect(() => {
    setTab(activeModule === 'AG02' ? 'farms' : 'farmers');
  }, [activeModule]);

  // Farmer Modal State
  const [farmerModalOpen, setFarmerModalOpen] = useState(false);
  const [editingFarmer, setEditingFarmer] = useState<Farmer | null>(null);
  const [farmerForm, setFarmerForm] = useState({
    fullName: '',
    phone: '',
    village: '',
    district: 'Raipur',
    state: 'Chhattisgarh',
    pinCode: '493661',
    ownedLandAcres: 5,
    leasedLandAcres: 0,
    soilType: 'Alluvial Clay',
    irrigationType: 'Canal + Drip',
    currentCrop: 'Paddy (Swarna)',
    cropHistory: 'Kharif 2025: Paddy',
    seasonalPlan: 'Rabi Wheat + Summer Moong',
    kycDocNumber: '',
    bankAccountNumber: '',
    bankIfsc: 'SBIN0004128',
    bankName: 'State Bank of India',
  });

  // Farm Modal State
  const [farmModalOpen, setFarmModalOpen] = useState(false);
  const [editingFarm, setEditingFarm] = useState<Farm | null>(null);
  const [farmForm, setFarmForm] = useState({
    farmerId: '',
    location: '',
    district: 'Raipur',
    state: 'Chhattisgarh',
    gpsCoordinates: '21.2514° N, 81.6296° E',
    areaAcres: 5,
    soilHealthIndex: 82,
    soilPh: 6.8,
    irrigationMethod: 'Drip Irrigation',
    currentCropCycle: 'Paddy (Swarna)',
    nextHarvestDate: todayIso(),
    activityLog: 'Soil baseline check and drip calibration logged.',
  });

  const [deleteTarget, setDeleteTarget] = useState<{ type: 'farmer' | 'farm'; id: string; label: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const openNewFarmer = () => {
    setEditingFarmer(null);
    setFarmerForm({
      fullName: '',
      phone: '+91 ',
      village: '',
      district: 'Raipur',
      state: 'Chhattisgarh',
      pinCode: '493661',
      ownedLandAcres: 5,
      leasedLandAcres: 0,
      soilType: 'Alluvial Clay',
      irrigationType: 'Canal + Drip',
      currentCrop: 'Paddy (Swarna)',
      cropHistory: 'Kharif 2025: Paddy',
      seasonalPlan: 'Rabi Wheat + Summer Moong',
      kycDocNumber: `AADHAR-XXXX-${Math.floor(1000 + Math.random() * 9000)}`,
      bankAccountNumber: '',
      bankIfsc: 'SBIN0004128',
      bankName: 'State Bank of India',
    });
    setFarmerModalOpen(true);
  };

  const openEditFarmer = (f: Farmer) => {
    setEditingFarmer(f);
    setFarmerForm({
      fullName: f.fullName,
      phone: f.phone,
      village: f.village,
      district: f.district,
      state: f.state,
      pinCode: f.pinCode,
      ownedLandAcres: f.ownedLandAcres,
      leasedLandAcres: f.leasedLandAcres,
      soilType: f.soilType,
      irrigationType: f.irrigationType,
      currentCrop: f.currentCrop,
      cropHistory: f.cropHistory,
      seasonalPlan: f.seasonalPlan,
      kycDocNumber: f.kycDocNumber,
      bankAccountNumber: f.bankAccountNumber,
      bankIfsc: f.bankIfsc,
      bankName: f.bankName,
    });
    setFarmerModalOpen(true);
  };

  const saveFarmer = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const totalLandAcres = Number(
        (Number(farmerForm.ownedLandAcres) + Number(farmerForm.leasedLandAcres)).toFixed(2)
      );
      if (editingFarmer) {
        await updateEntity(
          'farmers',
          editingFarmer.id,
          { ...farmerForm, totalLandAcres },
          actor,
          {
            module: 'Farmer Management',
            action: 'UPDATE_FARMER',
            entityType: 'Farmer',
            summary: `Updated farmer ${editingFarmer.farmerCode} (${farmerForm.fullName})`,
          }
        );
        notify('success', `Farmer ${farmerForm.fullName} updated.`);
      } else {
        const farmerCode = `AGF-${1001 + data.farmers.length + Math.floor(Math.random() * 50)}`;
        await createEntity<Farmer>(
          'farmers',
          {
            id: `FRM-${Date.now().toString(36).toUpperCase()}`,
            farmerCode,
            ...farmerForm,
            ownedLandAcres: Number(farmerForm.ownedLandAcres),
            leasedLandAcres: Number(farmerForm.leasedLandAcres),
            totalLandAcres,
            kycStatus: 'Pending',
            verified: false,
            performanceScore: 85,
            status: 'Pending',
          },
          actor,
          {
            module: 'Farmer Management',
            action: 'CREATE_FARMER',
            entityType: 'Farmer',
            summary: `Registered farmer ${farmerCode} (${farmerForm.fullName}, ${farmerForm.village})`,
          }
        );
        notify('success', `Registered farmer ${farmerCode}.`);
      }
      setFarmerModalOpen(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save farmer.');
    } finally {
      setSubmitting(false);
    }
  };

  const verifyFarmerKyc = async (f: Farmer, decision: 'Approved' | 'Rejected') => {
    try {
      await updateEntity(
        'farmers',
        f.id,
        {
          kycStatus: decision,
          verified: decision === 'Approved',
          status: decision === 'Approved' ? 'Active' : 'Inactive',
        },
        actor,
        {
          module: 'Farmer Management',
          action: decision === 'Approved' ? 'VERIFY_KYC' : 'REJECT_KYC',
          entityType: 'Farmer',
          summary: `${decision} KYC for ${f.farmerCode} (${f.fullName})`,
        }
      );
      notify('success', `Farmer ${f.fullName} KYC ${decision.toLowerCase()}.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'KYC update failed.');
    }
  };

  const openNewFarm = () => {
    setEditingFarm(null);
    const defaultFarmer = data.farmers[0];
    setFarmForm({
      farmerId: defaultFarmer?.id || '',
      location: '',
      district: defaultFarmer?.district || 'Raipur',
      state: defaultFarmer?.state || 'Chhattisgarh',
      gpsCoordinates: '21.2514° N, 81.6296° E',
      areaAcres: 5,
      soilHealthIndex: 82,
      soilPh: 6.8,
      irrigationMethod: 'Drip Irrigation',
      currentCropCycle: 'Paddy (Swarna)',
      nextHarvestDate: todayIso(),
      activityLog: 'Registered parcel; baseline soil & water audit logged.',
    });
    setFarmModalOpen(true);
  };

  const openEditFarm = (farm: Farm) => {
    setEditingFarm(farm);
    setFarmForm({
      farmerId: farm.farmerId,
      location: farm.location,
      district: farm.district,
      state: farm.state,
      gpsCoordinates: farm.gpsCoordinates,
      areaAcres: farm.areaAcres,
      soilHealthIndex: farm.soilHealthIndex,
      soilPh: farm.soilPh,
      irrigationMethod: farm.irrigationMethod,
      currentCropCycle: farm.currentCropCycle,
      nextHarvestDate: farm.nextHarvestDate,
      activityLog: farm.activityLog,
    });
    setFarmModalOpen(true);
  };

  const saveFarm = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const farmer = data.farmers.find((f) => f.id === farmForm.farmerId);
      const areaAcres = Number(farmForm.areaAcres);
      const areaHectares = Number((areaAcres * 0.404686).toFixed(2));
      if (editingFarm) {
        await updateEntity(
          'farms',
          editingFarm.id,
          {
            location: farmForm.location,
            district: farmForm.district,
            state: farmForm.state,
            gpsCoordinates: farmForm.gpsCoordinates,
            areaAcres,
            areaHectares,
            soilHealthIndex: Number(farmForm.soilHealthIndex),
            soilPh: Number(farmForm.soilPh),
            irrigationMethod: farmForm.irrigationMethod,
            currentCropCycle: farmForm.currentCropCycle,
            nextHarvestDate: farmForm.nextHarvestDate,
            activityLog: farmForm.activityLog,
          },
          actor,
          {
            module: 'Farm Management',
            action: 'UPDATE_FARM',
            entityType: 'Farm',
            summary: `Updated farm ${editingFarm.farmCode} (${farmForm.location})`,
          }
        );
        notify('success', `Farm ${editingFarm.farmCode} updated.`);
      } else {
        const farmCode = `PLT-${201 + data.farms.length + Math.floor(Math.random() * 50)}`;
        await createEntity<Farm>(
          'farms',
          {
            id: `FARM-${Date.now().toString(36).toUpperCase()}`,
            farmCode,
            farmerId: farmForm.farmerId,
            farmerName: farmer?.fullName || 'Assigned Farmer',
            location: farmForm.location,
            district: farmForm.district,
            state: farmForm.state,
            gpsCoordinates: farmForm.gpsCoordinates,
            areaAcres,
            areaHectares,
            soilHealthIndex: Number(farmForm.soilHealthIndex),
            soilPh: Number(farmForm.soilPh),
            irrigationMethod: farmForm.irrigationMethod,
            currentCropCycle: farmForm.currentCropCycle,
            nextHarvestDate: farmForm.nextHarvestDate,
            activityLog: farmForm.activityLog,
            status: 'Active',
          },
          actor,
          {
            module: 'Farm Management',
            action: 'CREATE_FARM',
            entityType: 'Farm',
            summary: `Registered farm ${farmCode} (${areaAcres} Acres) for ${farmer?.fullName || ''}`,
          }
        );
        notify('success', `Registered farm ${farmCode}.`);
      }
      setFarmModalOpen(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save farm.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      await deleteEntity(
        deleteTarget.type === 'farmer' ? 'farmers' : 'farms',
        deleteTarget.id,
        actor,
        {
          module: 'Farmer & Farm Management',
          entityType: deleteTarget.type === 'farmer' ? 'Farmer' : 'Farm',
          summary: `Deleted ${deleteTarget.label}`,
        }
      );
      notify('success', `Deleted ${deleteTarget.label}.`);
      setDeleteTarget(null);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const farmerColumns: ColumnDef<Farmer>[] = [
    {
      key: 'code',
      header: 'Farmer ID',
      sortValue: (r) => r.farmerCode,
      render: (r) => <span className="font-mono font-medium text-[#0A6ED1] dark:text-[#4DB1FF]">{r.farmerCode}</span>,
    },
    {
      key: 'name',
      header: 'Farmer Name & Contact',
      sortValue: (r) => r.fullName,
      render: (r) => (
        <div>
          <p className="font-medium text-slate-800 dark:text-slate-100">{r.fullName}</p>
          <p className="text-[11px] text-slate-500">{r.phone} · KYC: {r.kycDocNumber}</p>
        </div>
      ),
    },
    {
      key: 'location',
      header: 'Village / District / State',
      sortValue: (r) => r.district,
      render: (r) => (
        <span>
          {r.village}, {r.district}, {r.state} ({r.pinCode})
        </span>
      ),
    },
    {
      key: 'land',
      header: 'Land Holding',
      align: 'right',
      sortValue: (r) => r.totalLandAcres,
      render: (r) => (
        <div>
          <span className="font-mono font-semibold">{formatNumber(r.totalLandAcres)} Acres</span>
          <p className="text-[11px] text-slate-500">
            Owned {r.ownedLandAcres} · Leased {r.leasedLandAcres}
          </p>
        </div>
      ),
    },
    {
      key: 'crop',
      header: 'Soil & Current Crop',
      render: (r) => (
        <div>
          <p>{r.currentCrop}</p>
          <p className="text-[11px] text-slate-500">{r.soilType} · {r.irrigationType}</p>
        </div>
      ),
    },
    {
      key: 'kyc',
      header: 'KYC / Status',
      sortValue: (r) => r.kycStatus,
      render: (r) => <StatusBadge status={r.kycStatus} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          {canApprove && r.kycStatus === 'Pending' && (
            <>
              <button
                type="button"
                onClick={() => void verifyFarmerKyc(r, 'Approved')}
                className="px-2 py-1 text-[11px] font-medium bg-emerald-600 text-white rounded hover:bg-emerald-700 inline-flex items-center gap-1"
                title="Verify KYC"
              >
                <Check className="w-3 h-3" /> Verify
              </button>
              <button
                type="button"
                onClick={() => void verifyFarmerKyc(r, 'Rejected')}
                className="px-2 py-1 text-[11px] font-medium bg-red-600 text-white rounded hover:bg-red-700 inline-flex items-center gap-1"
                title="Reject KYC"
              >
                <X className="w-3 h-3" /> Reject
              </button>
            </>
          )}
          {canWrite && (
            <button
              type="button"
              onClick={() => openEditFarmer(r)}
              className="p-1.5 rounded border border-[#D9E0E6] dark:border-[#223244] hover:bg-slate-100 dark:hover:bg-[#1B283A]"
              title="Edit Farmer"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </button>
          )}
          {canDel && (
            <button
              type="button"
              onClick={() => setDeleteTarget({ type: 'farmer', id: r.id, label: r.fullName })}
              className="p-1.5 rounded border border-red-200 dark:border-red-900/60 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
              title="Delete Farmer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      ),
    },
  ];

  const farmColumns: ColumnDef<Farm>[] = [
    {
      key: 'code',
      header: 'Farm Code',
      sortValue: (r) => r.farmCode,
      render: (r) => <span className="font-mono font-medium text-[#0A6ED1] dark:text-[#4DB1FF]">{r.farmCode}</span>,
    },
    {
      key: 'farmer',
      header: 'Owner Farmer',
      sortValue: (r) => r.farmerName,
      render: (r) => (
        <div>
          <p className="font-medium text-slate-800 dark:text-slate-100">{r.farmerName}</p>
          <p className="text-[11px] text-slate-500">{r.location}, {r.district}</p>
        </div>
      ),
    },
    {
      key: 'gps',
      header: 'GPS Coordinates',
      render: (r) => <span className="font-mono text-[11px]">{r.gpsCoordinates}</span>,
    },
    {
      key: 'area',
      header: 'Area (Acres / Ha)',
      align: 'right',
      sortValue: (r) => r.areaAcres,
      render: (r) => (
        <div>
          <span className="font-mono font-semibold">{r.areaAcres} Ac</span>
          <p className="text-[11px] font-mono text-slate-500">{r.areaHectares} Ha</p>
        </div>
      ),
    },
    {
      key: 'soil',
      header: 'Soil Health & pH',
      align: 'right',
      sortValue: (r) => r.soilHealthIndex,
      render: (r) => (
        <div>
          <span className="font-mono font-medium">{r.soilHealthIndex}/100</span>
          <p className="text-[11px] text-slate-500">pH {r.soilPh} · {r.irrigationMethod}</p>
        </div>
      ),
    },
    {
      key: 'cycle',
      header: 'Active Cycle & Harvest',
      render: (r) => (
        <div>
          <p>{r.currentCropCycle}</p>
          <p className="text-[11px] font-mono text-slate-500">Harvest: {r.nextHarvestDate}</p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-1.5">
          {canWrite && (
            <button
              type="button"
              onClick={() => openEditFarm(r)}
              className="p-1.5 rounded border border-[#D9E0E6] dark:border-[#223244] hover:bg-slate-100 dark:hover:bg-[#1B283A]"
              title="Edit Farm"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </button>
          )}
          {canDel && (
            <button
              type="button"
              onClick={() => setDeleteTarget({ type: 'farm', id: r.id, label: r.farmCode })}
              className="p-1.5 rounded border border-red-200 dark:border-red-900/60 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
              title="Delete Farm"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      ),
    },
  ];

  const totalAcres = data.farmers.reduce((s, f) => s + f.totalLandAcres, 0);
  const verifiedCount = data.farmers.filter((f) => f.verified).length;

  return (
    <div className="space-y-5">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-3.5 bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md">
          <p className="text-[11px] text-slate-500">Registered Farmers</p>
          <p className="text-xl font-semibold font-mono tabular-nums mt-1">{data.farmers.length}</p>
        </div>
        <div className="p-3.5 bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md">
          <p className="text-[11px] text-slate-500">KYC Verified Farmers</p>
          <p className="text-xl font-semibold font-mono tabular-nums mt-1 text-emerald-600 dark:text-emerald-400">
            {verifiedCount} / {data.farmers.length}
          </p>
        </div>
        <div className="p-3.5 bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md">
          <p className="text-[11px] text-slate-500">Total Cultivable Acreage</p>
          <p className="text-xl font-semibold font-mono tabular-nums mt-1">{formatNumber(totalAcres)} Acres</p>
        </div>
        <div className="p-3.5 bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md">
          <p className="text-[11px] text-slate-500">Mapped Farm Parcels</p>
          <p className="text-xl font-semibold font-mono tabular-nums mt-1">{data.farms.length}</p>
        </div>
      </div>

      {/* Segmented Tabs + Action Button */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md">
          <button
            type="button"
            onClick={() => setTab('farmers')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors ${
              tab === 'farmers'
                ? 'bg-[#0A6ED1] text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1B283A]'
            }`}
          >
            Farmers Master (AG01)
          </button>
          <button
            type="button"
            onClick={() => setTab('farms')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors ${
              tab === 'farms'
                ? 'bg-[#0A6ED1] text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1B283A]'
            }`}
          >
            Farms &amp; Soil Records (AG02)
          </button>
        </div>

        {canWrite && (
          <button
            type="button"
            onClick={tab === 'farmers' ? openNewFarmer : openNewFarm}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#0A6ED1] hover:bg-[#085CAF] text-white rounded transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{tab === 'farmers' ? 'Register Farmer' : 'Register Farm Plot'}</span>
          </button>
        )}
      </div>

      {tab === 'farmers' ? (
        <DataTable
          data={data.farmers}
          columns={farmerColumns}
          searchPlaceholder="Search farmer code, name, village, district..."
          searchKeys={(f) => `${f.farmerCode} ${f.fullName} ${f.village} ${f.district} ${f.state} ${f.currentCrop}`}
          statusFilterKey={(f) => f.kycStatus}
          statusOptions={['Approved', 'Pending', 'Rejected']}
          onRowClick={(f) => setDetailFarmer(f)}
        />
      ) : (
        <DataTable
          data={data.farms}
          columns={farmColumns}
          searchPlaceholder="Search farm code, farmer, district, crop..."
          searchKeys={(f) => `${f.farmCode} ${f.farmerName} ${f.location} ${f.district} ${f.currentCropCycle}`}
          statusFilterKey={(f) => f.status}
          statusOptions={['Active', 'Pending', 'Inactive']}
        />
      )}

      {/* Farmer Modal */}
      <Modal
        open={farmerModalOpen}
        onClose={() => setFarmerModalOpen(false)}
        title={editingFarmer ? `Edit Farmer · ${editingFarmer.farmerCode}` : 'Register New Farmer'}
        subtitle="KYC, land holding, soil profile, and direct bank transfer details"
      >
        <form onSubmit={(e) => void saveFarmer(e)} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
          <div>
            <label className="block font-medium mb-1">Full Name *</label>
            <input
              required
              value={farmerForm.fullName}
              onChange={(e) => setFarmerForm({ ...farmerForm, fullName: e.target.value })}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Phone Number *</label>
            <input
              required
              value={farmerForm.phone}
              onChange={(e) => setFarmerForm({ ...farmerForm, phone: e.target.value })}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Village *</label>
            <input
              required
              value={farmerForm.village}
              onChange={(e) => setFarmerForm({ ...farmerForm, village: e.target.value })}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">District *</label>
            <input
              required
              value={farmerForm.district}
              onChange={(e) => setFarmerForm({ ...farmerForm, district: e.target.value })}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">State *</label>
            <input
              required
              value={farmerForm.state}
              onChange={(e) => setFarmerForm({ ...farmerForm, state: e.target.value })}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">PIN Code *</label>
            <input
              required
              value={farmerForm.pinCode}
              onChange={(e) => setFarmerForm({ ...farmerForm, pinCode: e.target.value })}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Owned Land (Acres)</label>
            <input
              type="number"
              step="0.1"
              min="0"
              value={farmerForm.ownedLandAcres}
              onChange={(e) => setFarmerForm({ ...farmerForm, ownedLandAcres: Number(e.target.value) })}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Leased Land (Acres)</label>
            <input
              type="number"
              step="0.1"
              min="0"
              value={farmerForm.leasedLandAcres}
              onChange={(e) => setFarmerForm({ ...farmerForm, leasedLandAcres: Number(e.target.value) })}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Soil Type</label>
            <select
              value={farmerForm.soilType}
              onChange={(e) => setFarmerForm({ ...farmerForm, soilType: e.target.value })}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            >
              <option>Alluvial Clay</option>
              <option>Black Cotton</option>
              <option>Loamy Silt</option>
              <option>Sandy Loam</option>
              <option>Red Laterite</option>
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Irrigation Facility</label>
            <select
              value={farmerForm.irrigationType}
              onChange={(e) => setFarmerForm({ ...farmerForm, irrigationType: e.target.value })}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            >
              <option>Canal + Drip</option>
              <option>Tube Well</option>
              <option>Drip Irrigation</option>
              <option>Sprinkler</option>
              <option>Rainfed + Borewell</option>
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Current Crop</label>
            <input
              value={farmerForm.currentCrop}
              onChange={(e) => setFarmerForm({ ...farmerForm, currentCrop: e.target.value })}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">KYC Document Reference</label>
            <input
              value={farmerForm.kycDocNumber}
              onChange={(e) => setFarmerForm({ ...farmerForm, kycDocNumber: e.target.value })}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Bank Account Number</label>
            <input
              value={farmerForm.bankAccountNumber}
              onChange={(e) => setFarmerForm({ ...farmerForm, bankAccountNumber: e.target.value })}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">IFSC &amp; Bank Name</label>
            <div className="grid grid-cols-2 gap-2">
              <input
                value={farmerForm.bankIfsc}
                onChange={(e) => setFarmerForm({ ...farmerForm, bankIfsc: e.target.value })}
                placeholder="IFSC"
                className="w-full px-2.5 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
              />
              <input
                value={farmerForm.bankName}
                onChange={(e) => setFarmerForm({ ...farmerForm, bankName: e.target.value })}
                placeholder="Bank"
                className="w-full px-2.5 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
              />
            </div>
          </div>
          <div>
            <label className="block font-medium mb-1">Crop History</label>
            <input
              value={farmerForm.cropHistory}
              onChange={(e) => setFarmerForm({ ...farmerForm, cropHistory: e.target.value })}
              placeholder="e.g. Kharif 2025: Paddy"
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Seasonal Crop Plan</label>
            <input
              value={farmerForm.seasonalPlan}
              onChange={(e) => setFarmerForm({ ...farmerForm, seasonalPlan: e.target.value })}
              placeholder="e.g. Rabi Wheat + Summer Moong"
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>

          <div className="sm:col-span-2 flex justify-end gap-2 pt-3 border-t border-[#EAEEF2] dark:border-[#223244]">
            <button
              type="button"
              onClick={() => setFarmerModalOpen(false)}
              className="px-4 py-2 rounded border border-[#D9E0E6] dark:border-[#223244]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded bg-[#0A6ED1] text-white font-medium hover:bg-[#085CAF] disabled:opacity-50"
            >
              {submitting ? 'Saving...' : editingFarmer ? 'Update Farmer' : 'Create Farmer'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Farm Modal */}
      <Modal
        open={farmModalOpen}
        onClose={() => setFarmModalOpen(false)}
        title={editingFarm ? `Edit Farm Plot · ${editingFarm.farmCode}` : 'Register Farm Plot'}
        subtitle="GPS coordinates, area conversion (Acres ↔ Hectares), and soil health records"
      >
        <form onSubmit={(e) => void saveFarm(e)} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Owner Farmer *</label>
            <select
              required
              disabled={Boolean(editingFarm)}
              value={farmForm.farmerId}
              onChange={(e) => setFarmForm({ ...farmForm, farmerId: e.target.value })}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            >
              {data.farmers.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.farmerCode} · {f.fullName} ({f.district})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Plot Location *</label>
            <input
              required
              value={farmForm.location}
              onChange={(e) => setFarmForm({ ...farmForm, location: e.target.value })}
              placeholder="e.g. Abhanpur Sector-2"
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">GPS Coordinates</label>
            <input
              value={farmForm.gpsCoordinates}
              onChange={(e) => setFarmForm({ ...farmForm, gpsCoordinates: e.target.value })}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Area (Acres) *</label>
            <input
              type="number"
              step="0.1"
              min="0.1"
              required
              value={farmForm.areaAcres}
              onChange={(e) => setFarmForm({ ...farmForm, areaAcres: Number(e.target.value) })}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
            <p className="text-[11px] text-slate-500 mt-1 font-mono">
              Converted: {(farmForm.areaAcres * 0.404686).toFixed(2)} Hectares
            </p>
          </div>
          <div>
            <label className="block font-medium mb-1">Soil Health Index (0–100) &amp; pH</label>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min="0"
                max="100"
                value={farmForm.soilHealthIndex}
                onChange={(e) => setFarmForm({ ...farmForm, soilHealthIndex: Number(e.target.value) })}
                className="w-full px-2.5 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
              />
              <input
                type="number"
                step="0.1"
                value={farmForm.soilPh}
                onChange={(e) => setFarmForm({ ...farmForm, soilPh: Number(e.target.value) })}
                className="w-full px-2.5 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
              />
            </div>
          </div>
          <div>
            <label className="block font-medium mb-1">Current Crop Cycle</label>
            <input
              value={farmForm.currentCropCycle}
              onChange={(e) => setFarmForm({ ...farmForm, currentCropCycle: e.target.value })}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Expected Harvest Date</label>
            <input
              type="date"
              value={farmForm.nextHarvestDate}
              onChange={(e) => setFarmForm({ ...farmForm, nextHarvestDate: e.target.value })}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Agricultural Activity Record</label>
            <textarea
              rows={2}
              value={farmForm.activityLog}
              onChange={(e) => setFarmForm({ ...farmForm, activityLog: e.target.value })}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>

          <div className="sm:col-span-2 flex justify-end gap-2 pt-3 border-t border-[#EAEEF2] dark:border-[#223244]">
            <button
              type="button"
              onClick={() => setFarmModalOpen(false)}
              className="px-4 py-2 rounded border border-[#D9E0E6] dark:border-[#223244]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded bg-[#0A6ED1] text-white font-medium hover:bg-[#085CAF] disabled:opacity-50"
            >
              {submitting ? 'Saving...' : editingFarm ? 'Update Farm' : 'Create Farm'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(detailFarmer)}
        onClose={() => setDetailFarmer(null)}
        title={`Farmer Profile · ${detailFarmer?.farmerCode}`}
        subtitle={`${detailFarmer?.fullName} · ${detailFarmer?.village}, ${detailFarmer?.district}, ${detailFarmer?.state}`}
      >
        {detailFarmer && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 bg-[#F8FAFC] dark:bg-[#0F1722] rounded border border-[#D9E0E6] dark:border-[#223244]">
              <div>
                <p className="text-slate-500">KYC Status</p>
                <div className="mt-1"><StatusBadge status={detailFarmer.kycStatus} /></div>
              </div>
              <div>
                <p className="text-slate-500">Performance Score</p>
                <p className="font-mono font-semibold mt-1">{detailFarmer.performanceScore}/100</p>
              </div>
              <div>
                <p className="text-slate-500">Total Land Holding</p>
                <p className="font-mono font-semibold mt-1">{formatNumber(detailFarmer.totalLandAcres)} Acres</p>
              </div>
              <div>
                <p className="text-slate-500">KYC Document</p>
                <p className="font-mono font-medium mt-1">{detailFarmer.kycDocNumber || '—'}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 border border-[#D9E0E6] dark:border-[#223244] rounded space-y-1.5">
                <p className="font-semibold text-slate-800 dark:text-slate-100">Agronomy &amp; Crop Profile</p>
                <p><span className="text-slate-500">Current Crop:</span> {detailFarmer.currentCrop}</p>
                <p><span className="text-slate-500">Soil &amp; Irrigation:</span> {detailFarmer.soilType} · {detailFarmer.irrigationType}</p>
                <p><span className="text-slate-500">Crop History:</span> {detailFarmer.cropHistory || '—'}</p>
                <p><span className="text-slate-500">Seasonal Plan:</span> {detailFarmer.seasonalPlan || '—'}</p>
              </div>
              <div className="p-3 border border-[#D9E0E6] dark:border-[#223244] rounded space-y-1.5">
                <p className="font-semibold text-slate-800 dark:text-slate-100">Bank Settlement Details</p>
                <p><span className="text-slate-500">Bank:</span> {detailFarmer.bankName || '—'}</p>
                <p><span className="text-slate-500">Account No:</span> <span className="font-mono">{detailFarmer.bankAccountNumber || '—'}</span></p>
                <p><span className="text-slate-500">IFSC Code:</span> <span className="font-mono">{detailFarmer.bankIfsc || '—'}</span></p>
                <p><span className="text-slate-500">Phone:</span> <span className="font-mono">{detailFarmer.phone}</span></p>
              </div>
            </div>

            <div>
              <p className="font-semibold mb-2">
                Linked Farm Plots ({data.farms.filter((f) => f.farmerId === detailFarmer.id).length})
              </p>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {data.farms.filter((f) => f.farmerId === detailFarmer.id).length === 0 ? (
                  <p className="text-slate-500 italic">No farm parcels linked yet.</p>
                ) : (
                  data.farms
                    .filter((f) => f.farmerId === detailFarmer.id)
                    .map((plot) => (
                      <div key={plot.id} className="p-2 border border-[#EAEEF2] dark:border-[#1E2B3B] rounded flex items-center justify-between">
                        <div>
                          <span className="font-mono font-medium text-[#0A6ED1]">{plot.farmCode}</span> · {plot.location} ({plot.currentCropCycle})
                        </div>
                        <span className="font-mono">{plot.areaAcres} Ac ({plot.areaHectares} Ha)</span>
                      </div>
                    ))
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
        title="Confirm Permanent Deletion"
        message={`Are you sure you want to delete ${deleteTarget?.label}? This action is recorded in the audit log.`}
        confirmLabel="Delete Record"
        danger
        loading={submitting}
      />
    </div>
  );
};
