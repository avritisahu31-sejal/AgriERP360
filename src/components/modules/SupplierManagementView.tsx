import React, { useState } from 'react';
import { Check, Edit3, Plus, X } from 'lucide-react';
import { canRoleApprove, canRoleWrite } from '../../config/roles';
import { useErp } from '../../context/ErpContext';
import { createEntity, updateEntity } from '../../services/erpService';
import { Supplier } from '../../types/erp';
import { formatInr } from '../../utils/formatters';
import { ColumnDef, DataTable } from '../common/DataTable';
import { Modal } from '../common/Modal';
import { StatusBadge } from '../common/StatusBadge';

export const SupplierManagementView: React.FC = () => {
  const { data, activeRole, actor, notify } = useErp();
  const canWrite = canRoleWrite(activeRole, 'AG15');
  const canApprove = canRoleApprove(activeRole, 'AG15');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    name: '',
    category: 'Paddy & Grains',
    gstin: '22AABCA1234F1Z5',
    contactPerson: '',
    phone: '+91 ',
    email: '',
    city: 'Raipur',
    state: 'Chhattisgarh',
    leadTimeDays: 4,
    qualityRating: 90,
    deliveryScore: 90,
    pricingScore: 88,
    paymentTerms: 'Net 30 Days',
  });

  const openNew = () => {
    setEditing(null);
    setForm({
      name: '',
      category: 'Paddy & Grains',
      gstin: '22AABCA1234F1Z5',
      contactPerson: '',
      phone: '+91 ',
      email: '',
      city: 'Raipur',
      state: 'Chhattisgarh',
      leadTimeDays: 4,
      qualityRating: 90,
      deliveryScore: 90,
      pricingScore: 88,
      paymentTerms: 'Net 30 Days',
    });
    setModalOpen(true);
  };

  const openEdit = (s: Supplier) => {
    setEditing(s);
    setForm({
      name: s.name,
      category: s.category,
      gstin: s.gstin,
      contactPerson: s.contactPerson,
      phone: s.phone,
      email: s.email,
      city: s.city,
      state: s.state,
      leadTimeDays: s.leadTimeDays,
      qualityRating: s.qualityRating,
      deliveryScore: s.deliveryScore,
      pricingScore: s.pricingScore,
      paymentTerms: s.paymentTerms,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const q = Number(form.qualityRating);
      const d = Number(form.deliveryScore);
      const p = Number(form.pricingScore);
      const overallScore = Number((q * 0.4 + d * 0.35 + p * 0.25).toFixed(1));
      const riskLevel: Supplier['riskLevel'] =
        overallScore >= 90 ? 'Low' : overallScore >= 85 ? 'Medium' : 'High';

      if (editing) {
        await updateEntity(
          'suppliers',
          editing.id,
          {
            ...form,
            leadTimeDays: Number(form.leadTimeDays),
            qualityRating: q,
            deliveryScore: d,
            pricingScore: p,
            overallScore,
            riskLevel,
          },
          actor,
          {
            module: 'Supplier Management',
            action: 'UPDATE_SUPPLIER',
            entityType: 'Supplier',
            summary: `Updated supplier ${editing.supplierCode} (${form.name}) — Score ${overallScore}`,
          }
        );
        notify('success', `Supplier ${form.name} updated.`);
      } else {
        const supplierCode = `VND-${2001 + data.suppliers.length + Math.floor(Math.random() * 50)}`;
        await createEntity<Supplier>(
          'suppliers',
          {
            id: `SUP-${Date.now().toString(36).toUpperCase()}`,
            supplierCode,
            ...form,
            leadTimeDays: Number(form.leadTimeDays),
            qualityRating: q,
            deliveryScore: d,
            pricingScore: p,
            overallScore,
            riskLevel,
            kycVerified: false,
            status: 'Pending',
          },
          actor,
          {
            module: 'Supplier Management',
            action: 'CREATE_SUPPLIER',
            entityType: 'Supplier',
            summary: `Registered supplier ${supplierCode} (${form.name})`,
          }
        );
        notify('success', `Supplier ${supplierCode} registered for KYC approval.`);
      }
      setModalOpen(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save supplier.');
    } finally {
      setSubmitting(false);
    }
  };

  const approveSupplier = async (s: Supplier) => {
    try {
      await updateEntity(
        'suppliers',
        s.id,
        { kycVerified: true, status: 'Approved' },
        actor,
        {
          module: 'Supplier Management',
          action: 'APPROVE_SUPPLIER',
          entityType: 'Supplier',
          summary: `Verified KYC and approved supplier ${s.supplierCode} (${s.name})`,
        }
      );
      notify('success', `${s.name} approved.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Approval failed.');
    }
  };

  const rejectSupplier = async (s: Supplier) => {
    try {
      await updateEntity(
        'suppliers',
        s.id,
        { kycVerified: false, status: 'Rejected' },
        actor,
        {
          module: 'Supplier Management',
          action: 'REJECT_SUPPLIER',
          entityType: 'Supplier',
          summary: `Rejected supplier KYC for ${s.supplierCode} (${s.name})`,
        }
      );
      notify('info', `${s.name} KYC rejected.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Rejection failed.');
    }
  };

  const columns: ColumnDef<Supplier>[] = [
    {
      key: 'code',
      header: 'Vendor Code',
      sortValue: (r) => r.supplierCode,
      render: (r) => <span className="font-mono font-medium text-[#0A6ED1]">{r.supplierCode}</span>,
    },
    {
      key: 'name',
      header: 'Supplier Name & GSTIN',
      sortValue: (r) => r.name,
      render: (r) => (
        <div>
          <p className="font-medium text-slate-800 dark:text-slate-100">{r.name}</p>
          <p className="text-[11px] text-slate-500">{r.category} · GSTIN {r.gstin}</p>
        </div>
      ),
    },
    {
      key: 'loc',
      header: 'Location & Lead Time',
      render: (r) => (
        <div>
          <p>{r.city}, {r.state}</p>
          <p className="text-[11px] font-mono text-slate-500">Lead: {r.leadTimeDays} days · {r.paymentTerms}</p>
        </div>
      ),
    },
    {
      key: 'score',
      header: 'Performance Score',
      align: 'right',
      sortValue: (r) => r.overallScore,
      render: (r) => (
        <div>
          <p className="font-mono font-semibold">{r.overallScore} / 100</p>
          <p className="text-[11px] font-mono text-slate-500">Q:{r.qualityRating} · D:{r.deliveryScore} · P:{r.pricingScore}</p>
        </div>
      ),
    },
    { key: 'risk', header: 'Risk Class', render: (r) => <StatusBadge status={r.riskLevel} /> },
    { key: 'status', header: 'Approval', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'act',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          {canApprove && r.status === 'Pending' && (
            <>
              <button
                type="button"
                onClick={() => void approveSupplier(r)}
                className="px-2 py-1 text-[11px] bg-emerald-600 text-white rounded hover:bg-emerald-700 inline-flex items-center gap-1"
              >
                <Check className="w-3 h-3" /> Approve
              </button>
              <button
                type="button"
                onClick={() => void rejectSupplier(r)}
                className="px-2 py-1 text-[11px] bg-red-600 text-white rounded hover:bg-red-700 inline-flex items-center gap-1"
              >
                <X className="w-3 h-3" /> Reject
              </button>
            </>
          )}
          {canWrite && (
            <button
              type="button"
              onClick={() => openEdit(r)}
              className="p-1.5 rounded border border-[#D9E0E6] dark:border-[#223244] hover:bg-slate-100 dark:hover:bg-[#1B283A]"
              title="Edit Supplier"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      ),
    },
  ];

  const supplierPOs = selectedSupplier
    ? data.purchaseOrders.filter((p) => p.supplierId === selectedSupplier.id)
    : [];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-3.5 bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md">
          <p className="text-[11px] text-slate-500">Total Vendors</p>
          <p className="text-xl font-semibold font-mono tabular-nums mt-1">{data.suppliers.length}</p>
        </div>
        <div className="p-3.5 bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md">
          <p className="text-[11px] text-slate-500">Approved &amp; KYC Verified</p>
          <p className="text-xl font-semibold font-mono tabular-nums mt-1 text-emerald-600">
            {data.suppliers.filter((s) => s.status === 'Approved').length}
          </p>
        </div>
        <div className="p-3.5 bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md">
          <p className="text-[11px] text-slate-500">Avg Vendor Score</p>
          <p className="text-xl font-semibold font-mono tabular-nums mt-1">
            {data.suppliers.length > 0
              ? (data.suppliers.reduce((s, v) => s + v.overallScore, 0) / data.suppliers.length).toFixed(1)
              : '0'}{' '}
            / 100
          </p>
        </div>
        <div className="p-3.5 bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md">
          <p className="text-[11px] text-slate-500">Low Risk Suppliers</p>
          <p className="text-xl font-semibold font-mono tabular-nums mt-1">
            {data.suppliers.filter((s) => s.riskLevel === 'Low').length}
          </p>
        </div>
      </div>

      <DataTable
        data={data.suppliers}
        columns={columns}
        searchPlaceholder="Search vendor code, name, category, city..."
        searchKeys={(s) => `${s.supplierCode} ${s.name} ${s.category} ${s.city} ${s.state}`}
        statusFilterKey={(s) => s.status}
        statusOptions={['Approved', 'Pending', 'Rejected', 'Inactive']}
        onRowClick={(s) => setSelectedSupplier(s)}
        toolbarExtra={
          canWrite ? (
            <button
              type="button"
              onClick={openNew}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#0A6ED1] text-white rounded hover:bg-[#085CAF]"
            >
              <Plus className="w-3.5 h-3.5" /> Register Vendor
            </button>
          ) : undefined
        }
      />

      {/* Supplier History Modal */}
      <Modal
        open={Boolean(selectedSupplier)}
        onClose={() => setSelectedSupplier(null)}
        title={`${selectedSupplier?.supplierCode} · ${selectedSupplier?.name}`}
        subtitle={`Contact: ${selectedSupplier?.contactPerson} (${selectedSupplier?.phone}) · Score ${selectedSupplier?.overallScore}/100`}
      >
        <div className="space-y-4 text-xs">
          {selectedSupplier && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 p-3 bg-white dark:bg-[#131D2B] rounded border border-[#D9E0E6] dark:border-[#223244]">
              <div>
                <p className="text-slate-500">Email</p>
                <p className="font-medium break-all">{selectedSupplier.email || '—'}</p>
              </div>
              <div>
                <p className="text-slate-500">GSTIN</p>
                <p className="font-mono font-medium">{selectedSupplier.gstin}</p>
              </div>
              <div>
                <p className="text-slate-500">Payment Terms</p>
                <p className="font-medium">{selectedSupplier.paymentTerms}</p>
              </div>
              <div>
                <p className="text-slate-500">City / State</p>
                <p className="font-medium">{selectedSupplier.city}, {selectedSupplier.state}</p>
              </div>
              <div>
                <p className="text-slate-500">Lead Time</p>
                <p className="font-mono font-medium">{selectedSupplier.leadTimeDays} days</p>
              </div>
              <div>
                <p className="text-slate-500">Risk &amp; KYC</p>
                <p className="font-medium">{selectedSupplier.riskLevel} · {selectedSupplier.kycVerified ? 'KYC Verified' : 'Unverified'}</p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-3 gap-3 p-3 bg-[#F8FAFC] dark:bg-[#0F1722] rounded border border-[#D9E0E6] dark:border-[#223244]">
            <div>
              <p className="text-slate-500">Quality Rating (40%)</p>
              <p className="font-mono font-semibold text-sm">{selectedSupplier?.qualityRating}/100</p>
            </div>
            <div>
              <p className="text-slate-500">Delivery Score (35%)</p>
              <p className="font-mono font-semibold text-sm">{selectedSupplier?.deliveryScore}/100</p>
            </div>
            <div>
              <p className="text-slate-500">Pricing Score (25%)</p>
              <p className="font-mono font-semibold text-sm">{selectedSupplier?.pricingScore}/100</p>
            </div>
          </div>

          <h4 className="font-semibold">Purchase &amp; Pricing History ({supplierPOs.length} Orders)</h4>
          {supplierPOs.length === 0 ? (
            <p className="text-slate-500">No purchase orders placed with this vendor yet.</p>
          ) : (
            <div className="divide-y divide-[#EAEEF2] dark:divide-[#1E2B3B] border border-[#D9E0E6] dark:border-[#223244] rounded">
              {supplierPOs.map((po) => (
                <div key={po.id} className="p-2.5 flex items-center justify-between">
                  <div>
                    <p className="font-mono font-medium">{po.poNumber} · {po.materialName}</p>
                    <p className="text-[11px] text-slate-500">{po.orderDate} · {po.quantity} {po.unit} @ {formatInr(po.unitPriceInr)}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono font-semibold">{formatInr(po.totalAmountInr)}</p>
                    <StatusBadge status={po.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>

      {/* Create/Edit Supplier Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Supplier · ${editing.supplierCode}` : 'Register New Supplier'}
        subtitle="Overall performance score is auto-calculated from Quality (40%), Delivery (35%), and Pricing (25%)."
      >
        <form onSubmit={(e) => void handleSave(e)} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Company / FPO Name *</label>
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]" />
          </div>
          <div>
            <label className="block font-medium mb-1">Category *</label>
            <input required value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]" />
          </div>
          <div>
            <label className="block font-medium mb-1">GSTIN</label>
            <input value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value })} className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]" />
          </div>
          <div>
            <label className="block font-medium mb-1">Contact Person *</label>
            <input required value={form.contactPerson} onChange={(e) => setForm({ ...form, contactPerson: e.target.value })} className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]" />
          </div>
          <div>
            <label className="block font-medium mb-1">Phone *</label>
            <input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]" />
          </div>
          <div>
            <label className="block font-medium mb-1">Email *</label>
            <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="accounts@vendor.in" className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]" />
          </div>
          <div>
            <label className="block font-medium mb-1">Payment Terms</label>
            <input value={form.paymentTerms} onChange={(e) => setForm({ ...form, paymentTerms: e.target.value })} placeholder="Net 30 Days" className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]" />
          </div>
          <div>
            <label className="block font-medium mb-1">City *</label>
            <input required value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]" />
          </div>
          <div>
            <label className="block font-medium mb-1">State *</label>
            <input required value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]" />
          </div>
          <div>
            <label className="block font-medium mb-1">Lead Time (Days)</label>
            <input type="number" min="1" value={form.leadTimeDays} onChange={(e) => setForm({ ...form, leadTimeDays: Number(e.target.value) })} className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]" />
          </div>
          <div>
            <label className="block font-medium mb-1">Quality / Delivery / Pricing Scores</label>
            <div className="grid grid-cols-3 gap-1.5">
              <input type="number" min="0" max="100" value={form.qualityRating} onChange={(e) => setForm({ ...form, qualityRating: Number(e.target.value) })} className="px-2 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]" />
              <input type="number" min="0" max="100" value={form.deliveryScore} onChange={(e) => setForm({ ...form, deliveryScore: Number(e.target.value) })} className="px-2 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]" />
              <input type="number" min="0" max="100" value={form.pricingScore} onChange={(e) => setForm({ ...form, pricingScore: Number(e.target.value) })} className="px-2 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]" />
            </div>
          </div>

          <div className="sm:col-span-2 flex justify-end gap-2 pt-3 border-t border-[#EAEEF2] dark:border-[#223244]">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded border border-[#D9E0E6] dark:border-[#223244]">Cancel</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 rounded bg-[#0A6ED1] text-white font-medium hover:bg-[#085CAF]">
              {submitting ? 'Saving...' : editing ? 'Update Supplier' : 'Register Supplier'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
