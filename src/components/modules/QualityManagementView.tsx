import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Plus,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { canRoleApprove, canRoleWrite } from '../../config/roles';
import { useErp } from '../../context/ErpContext';
import { createEntity, submitQualityDecisionWorkflow } from '../../services/erpService';
import { QualityInspection } from '../../types/erp';
import { generateDocId, todayIso } from '../../utils/formatters';
import { ColumnDef, DataTable } from '../common/DataTable';
import { Modal } from '../common/Modal';
import { StatusBadge } from '../common/StatusBadge';

export const QualityManagementView: React.FC = () => {
  const { data, activeRole, actor, notify } = useErp();
  const canWrite = canRoleWrite(activeRole, 'AG09');
  const canApprove = canRoleApprove(activeRole, 'AG09');

  const [inspectModal, setInspectModal] = useState<QualityInspection | null>(null);
  const [coaModal, setCoaModal] = useState<QualityInspection | null>(null);
  const [newModal, setNewModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [labForm, setLabForm] = useState({
    moisturePercent: 11.8,
    foreignMatterPercent: 0.4,
    weightVerified: true,
    gradeAssigned: 'Grade A' as QualityInspection['gradeAssigned'],
    capaNotes: 'Moisture and foreign matter within FSSAI & Agmark permissible specs.',
  });

  const [newForm, setNewForm] = useState({
    sourceType: 'Farmer Produce' as QualityInspection['sourceType'],
    materialId: '',
    supplierOrFarmerName: '',
    batchNumber: '',
    sampleSizeKg: 5,
    moisturePercent: 12.2,
    foreignMatterPercent: 0.6,
  });

  const stats = useMemo(() => {
    const pending = data.qualityInspections.filter((q) => q.status === 'Pending').length;
    const approved = data.qualityInspections.filter((q) => q.status === 'Approved').length;
    const rejected = data.qualityInspections.filter((q) => q.status === 'Rejected').length;
    const passRate =
      approved + rejected > 0 ? ((approved / (approved + rejected)) * 100).toFixed(1) : '100.0';
    return { pending, approved, rejected, passRate };
  }, [data.qualityInspections]);

  const openInspection = (qi: QualityInspection) => {
    setLabForm({
      moisturePercent: qi.moisturePercent,
      foreignMatterPercent: qi.foreignMatterPercent,
      weightVerified: qi.weightVerified,
      gradeAssigned: qi.gradeAssigned === 'Rejected' ? 'Grade A' : qi.gradeAssigned,
      capaNotes: qi.capaNotes || 'Standard laboratory moisture & purity verification completed.',
    });
    setInspectModal(qi);
  };

  const handleDecision = async (decision: 'Approved' | 'Rejected') => {
    if (!inspectModal) return;
    setSubmitting(true);
    try {
      const grn =
        inspectModal.sourceType === 'Goods Receipt'
          ? data.goodsReceipts.find((g) => g.id === inspectModal.referenceId)
          : undefined;
      const po = grn ? data.purchaseOrders.find((p) => p.id === grn.poId) : undefined;
      const material = data.materials.find((m) => m.id === inspectModal.materialId);
      const warehouse = grn
        ? data.warehouses.find((w) => w.id === grn.warehouseId)
        : undefined;
      const existingInventory =
        grn && warehouse
          ? data.inventory.find(
              (i) => i.materialId === grn.materialId && i.warehouseId === warehouse.id
            )
          : undefined;
      const bin = grn?.binId
        ? data.storageBins.find((b) => b.id === grn.binId)
        : undefined;

      await submitQualityDecisionWorkflow(
        {
          inspection: inspectModal,
          decision,
          moisturePercent: Number(labForm.moisturePercent),
          foreignMatterPercent: Number(labForm.foreignMatterPercent),
          weightVerified: labForm.weightVerified,
          gradeAssigned: labForm.gradeAssigned,
          capaNotes: labForm.capaNotes,
          grn,
          po,
          material,
          warehouse,
          existingInventory,
          bin,
        },
        actor
      );

      notify(
        decision === 'Approved' ? 'success' : 'info',
        decision === 'Approved'
          ? `${inspectModal.inspectionNo} approved. Stock, batch, warehouse capacity & AP invoice updated.`
          : `${inspectModal.inspectionNo} rejected. NCR logged and stock quarantined.`
      );
      setInspectModal(null);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'QMS decision failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateManualQi = async (e: React.FormEvent) => {
    e.preventDefault();
    const mat = data.materials.find((m) => m.id === newForm.materialId);
    if (!mat) return;
    setSubmitting(true);
    try {
      const inspectionNo = `QI-${Math.floor(10000 + Math.random() * 89999)}`;
      const id = generateDocId('QI');
      await createEntity<QualityInspection>(
        'quality_inspections',
        {
          id,
          inspectionNo,
          sourceType: newForm.sourceType,
          referenceId: id,
          referenceNo: inspectionNo,
          batchNumber: newForm.batchNumber || `LOT-${Math.floor(100 + Math.random() * 899)}`,
          materialId: mat.id,
          materialName: mat.name,
          supplierOrFarmerName: newForm.supplierOrFarmerName || 'Field Collection Centre',
          sampleSizeKg: Number(newForm.sampleSizeKg),
          moisturePercent: Number(newForm.moisturePercent),
          foreignMatterPercent: Number(newForm.foreignMatterPercent),
          weightVerified: true,
          gradeAssigned: 'Grade A',
          ncrRequired: false,
          capaNotes: 'Logged for laboratory verification.',
          certificateNo: `COA-${inspectionNo}`,
          inspectorName: actor.displayName,
          inspectionDate: todayIso(),
          status: 'Pending',
        },
        actor,
        {
          module: 'Quality Management',
          action: 'CREATE_QI',
          entityType: 'QualityInspection',
          summary: `Created manual lab inspection ${inspectionNo} for ${mat.name}`,
        }
      );
      notify('success', `Inspection ${inspectionNo} created.`);
      setNewModal(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to log inspection.');
    } finally {
      setSubmitting(false);
    }
  };

  const columns: ColumnDef<QualityInspection>[] = [
    {
      key: 'no',
      header: 'Inspection / Batch',
      sortValue: (q) => q.inspectionNo,
      render: (q) => (
        <div>
          <p className="font-mono font-semibold text-[#0A6ED1] dark:text-[#4DB1FF]">
            {q.inspectionNo}
          </p>
          <p className="text-[11px] font-mono text-slate-500">
            {q.batchNumber} · {q.sourceType}
          </p>
        </div>
      ),
    },
    {
      key: 'material',
      header: 'Commodity & Party',
      sortValue: (q) => q.materialName,
      render: (q) => (
        <div>
          <p className="font-medium">{q.materialName}</p>
          <p className="text-[11px] text-slate-500">{q.supplierOrFarmerName}</p>
        </div>
      ),
    },
    {
      key: 'metrics',
      header: 'Moisture / FM',
      align: 'right',
      sortValue: (q) => q.moisturePercent,
      render: (q) => (
        <span className="font-mono text-xs">
          {q.moisturePercent}% / {q.foreignMatterPercent}%
        </span>
      ),
    },
    {
      key: 'grade',
      header: 'Grade / NCR',
      render: (q) => (
        <div>
          <p className="font-medium text-xs">{q.gradeAssigned}</p>
          {q.ncrRequired && (
            <p className="text-[10px] text-red-600 font-semibold">NCR Raised</p>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (q) => q.status,
      render: (q) => <StatusBadge status={q.status} />,
    },
    {
      key: 'actions',
      header: 'Lab Action',
      align: 'right',
      render: (q) => (
        <div className="inline-flex items-center gap-1.5">
          {q.status === 'Pending' && (canApprove || canWrite) && (
            <button
              type="button"
              onClick={() => openInspection(q)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-[#0A6ED1] hover:bg-[#085CAF] text-white rounded"
            >
              <ClipboardCheck className="w-3.5 h-3.5" /> Inspect & Decide
            </button>
          )}
          <button
            type="button"
            onClick={() => setCoaModal(q)}
            className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded border border-[#D9E0E6] dark:border-[#223244] hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <FileText className="w-3 h-3" /> COA
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-[#1D2D3E] dark:text-white">
            Quality Management System & Lab Assay (AG09)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Moisture & foreign matter lab testing, batch grading, COA generation, and automated GRN-to-Inventory release.
          </p>
        </div>
        {canWrite && (
          <button
            type="button"
            onClick={() => {
              setNewForm((f) => ({
                ...f,
                materialId: data.materials[0]?.id || '',
                supplierOrFarmerName: data.farmers[0]?.fullName || '',
              }));
              setNewModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#0A6ED1] hover:bg-[#085CAF] text-white rounded"
          >
            <Plus className="w-3.5 h-3.5" /> Log Lab Sample
          </button>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Pending Lab Sign-off</p>
          <p className="text-xl font-bold font-mono tabular-nums text-[#0A6ED1] dark:text-[#4DB1FF] mt-1">
            {stats.pending}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Awaiting release to stock</p>
        </div>
        <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Approved Batches</p>
          <p className="text-xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
            {stats.approved}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Cleared with COA</p>
        </div>
        <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Rejected / NCR Quarantined</p>
          <p className="text-xl font-bold font-mono tabular-nums text-red-600 dark:text-red-400 mt-1">
            {stats.rejected}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Blocked from inventory</p>
        </div>
        <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Quality Pass Rate</p>
          <p className="text-xl font-bold font-mono tabular-nums mt-1">{stats.passRate}%</p>
          <p className="text-[11px] text-slate-500 mt-0.5">FSSAI / Agmark compliance</p>
        </div>
      </div>

      <DataTable
        data={data.qualityInspections}
        columns={columns}
        searchPlaceholder="Search inspection no, batch, material, party..."
        searchKeys={(q) =>
          `${q.inspectionNo} ${q.batchNumber} ${q.materialName} ${q.supplierOrFarmerName} ${q.referenceNo}`
        }
        statusFilterKey={(q) => q.status}
        statusOptions={['Pending', 'Approved', 'Rejected']}
      />

      {/* Lab Inspection Modal */}
      <Modal
        open={Boolean(inspectModal)}
        onClose={() => setInspectModal(null)}
        title={`Laboratory Inspection — ${inspectModal?.inspectionNo || ''}`}
        subtitle={
          inspectModal
            ? `${inspectModal.materialName} · Batch ${inspectModal.batchNumber} (${inspectModal.sourceType})`
            : undefined
        }
        maxWidth="max-w-lg"
      >
        {inspectModal && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium mb-1">Moisture Content (%)</label>
                <input
                  type="number"
                  step="0.1"
                  value={labForm.moisturePercent}
                  onChange={(e) =>
                    setLabForm((f) => ({ ...f, moisturePercent: Number(e.target.value) }))
                  }
                  className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Foreign Matter (%)</label>
                <input
                  type="number"
                  step="0.1"
                  value={labForm.foreignMatterPercent}
                  onChange={(e) =>
                    setLabForm((f) => ({ ...f, foreignMatterPercent: Number(e.target.value) }))
                  }
                  className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium mb-1">Assigned Quality Grade</label>
                <select
                  value={labForm.gradeAssigned}
                  onChange={(e) =>
                    setLabForm((f) => ({
                      ...f,
                      gradeAssigned: e.target.value as QualityInspection['gradeAssigned'],
                    }))
                  }
                  className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
                >
                  <option value="Grade A">Grade A (Export / Premium)</option>
                  <option value="Grade B">Grade B (FAQ Standard)</option>
                  <option value="Grade C">Grade C (Industrial Milling)</option>
                </select>
              </div>
              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={labForm.weightVerified}
                    onChange={(e) =>
                      setLabForm((f) => ({ ...f, weightVerified: e.target.checked }))
                    }
                  />
                  <span className="font-medium">Weighbridge Weight Verified</span>
                </label>
              </div>
            </div>

            <div>
              <label className="block font-medium mb-1">CAPA / Assay Remarks</label>
              <textarea
                rows={2}
                value={labForm.capaNotes}
                onChange={(e) => setLabForm((f) => ({ ...f, capaNotes: e.target.value }))}
                className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
              />
            </div>

            {inspectModal.sourceType === 'Goods Receipt' && (
              <div className="p-2.5 rounded bg-[#EBF5FF] dark:bg-[#10263D] border border-sky-200 dark:border-sky-900 text-[11px] text-sky-900 dark:text-sky-200">
                Approving automatically posts GRN stock into Inventory, creates the FEFO Batch, updates Warehouse capacity, completes the PO, and generates the AP Supplier Invoice. Rejecting logs an NCR and blocks stock.
              </div>
            )}

            {!canApprove && (
              <div className="p-2.5 rounded bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-[11px] text-amber-800 dark:text-amber-300">
                Quality Manager or System Administrator sign-off is required to approve or reject inspections.
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={submitting || !canApprove}
                onClick={() => handleDecision('Rejected')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-red-600 hover:bg-red-700 text-white font-medium disabled:opacity-50"
              >
                <XCircle className="w-3.5 h-3.5" /> Reject & Raise NCR
              </button>
              <button
                type="button"
                disabled={submitting || !canApprove}
                onClick={() => handleDecision('Approved')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-medium disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> Approve & Release Stock
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* COA Modal */}
      <Modal
        open={Boolean(coaModal)}
        onClose={() => setCoaModal(null)}
        title={`Certificate of Analysis — ${coaModal?.certificateNo || ''}`}
        maxWidth="max-w-lg"
      >
        {coaModal && (
          <div className="space-y-3 text-xs">
            <div className="p-4 rounded border border-[#D9E0E6] dark:border-[#223244] bg-[#F8FAFC] dark:bg-[#0F1722] space-y-2">
              <div className="flex items-center justify-between border-b border-[#D9E0E6] dark:border-[#223244] pb-2">
                <div>
                  <p className="font-bold text-sm text-[#1D2D3E] dark:text-white">
                    AgroSphere Industries Pvt. Ltd. — Central QA Lab
                  </p>
                  <p className="text-[11px] text-slate-500">Certificate: {coaModal.certificateNo}</p>
                </div>
                <StatusBadge status={coaModal.status} />
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <p>
                  <span className="text-slate-500">Material:</span>{' '}
                  <strong>{coaModal.materialName}</strong>
                </p>
                <p>
                  <span className="text-slate-500">Batch:</span>{' '}
                  <strong className="font-mono">{coaModal.batchNumber}</strong>
                </p>
                <p>
                  <span className="text-slate-500">Party:</span> {coaModal.supplierOrFarmerName}
                </p>
                <p>
                  <span className="text-slate-500">Date:</span> {coaModal.inspectionDate}
                </p>
                <p>
                  <span className="text-slate-500">Moisture:</span>{' '}
                  <strong className="font-mono">{coaModal.moisturePercent}%</strong>
                </p>
                <p>
                  <span className="text-slate-500">Foreign Matter:</span>{' '}
                  <strong className="font-mono">{coaModal.foreignMatterPercent}%</strong>
                </p>
                <p>
                  <span className="text-slate-500">Grade:</span>{' '}
                  <strong>{coaModal.gradeAssigned}</strong>
                </p>
                <p>
                  <span className="text-slate-500">Inspector:</span> {coaModal.inspectorName}
                </p>
              </div>
              <div className="pt-2 border-t border-[#EAEEF2] dark:border-[#1E2B3B]">
                <p className="text-slate-500">Notes / CAPA:</p>
                <p className="mt-0.5">{coaModal.capaNotes}</p>
              </div>
              {coaModal.ncrRequired && (
                <div className="flex items-center gap-1.5 text-red-600 font-semibold pt-1">
                  <ShieldAlert className="w-3.5 h-3.5" /> Non-Conformance Report (NCR) Active
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Manual Sample Log Modal */}
      <Modal
        open={newModal}
        onClose={() => setNewModal(false)}
        title="Log Quality Assay Sample"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateManualQi} className="space-y-3 text-xs">
          <div>
            <label className="block font-medium mb-1">Inspection Source</label>
            <select
              value={newForm.sourceType}
              onChange={(e) =>
                setNewForm((f) => ({
                  ...f,
                  sourceType: e.target.value as QualityInspection['sourceType'],
                }))
              }
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            >
              <option value="Farmer Produce">Farmer Produce</option>
              <option value="Production Output">Production Output</option>
              <option value="Goods Receipt">Goods Receipt</option>
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Material *</label>
            <select
              required
              value={newForm.materialId}
              onChange={(e) => setNewForm((f) => ({ ...f, materialId: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            >
              {data.materials.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.materialCode})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Farmer / Supplier / Plant Line</label>
            <input
              type="text"
              required
              value={newForm.supplierOrFarmerName}
              onChange={(e) =>
                setNewForm((f) => ({ ...f, supplierOrFarmerName: e.target.value }))
              }
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block font-medium mb-1">Sample (KG)</label>
              <input
                type="number"
                min="0.5"
                step="0.5"
                value={newForm.sampleSizeKg}
                onChange={(e) =>
                  setNewForm((f) => ({ ...f, sampleSizeKg: Number(e.target.value) }))
                }
                className="w-full px-2.5 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Moisture %</label>
              <input
                type="number"
                step="0.1"
                value={newForm.moisturePercent}
                onChange={(e) =>
                  setNewForm((f) => ({ ...f, moisturePercent: Number(e.target.value) }))
                }
                className="w-full px-2.5 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">FM %</label>
              <input
                type="number"
                step="0.1"
                value={newForm.foreignMatterPercent}
                onChange={(e) =>
                  setNewForm((f) => ({ ...f, foreignMatterPercent: Number(e.target.value) }))
                }
                className="w-full px-2.5 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setNewModal(false)}
              className="px-4 py-2 rounded border border-[#D9E0E6] dark:border-[#223244]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded bg-[#0A6ED1] hover:bg-[#085CAF] text-white font-medium disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Log Sample'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
