import React, { useState } from 'react';
import { Edit3, Plus, RefreshCw, Shield, UserCheck } from 'lucide-react';
import { ALL_USER_ROLES, ROLE_CAPABILITIES } from '../../config/roles';
import { useErp } from '../../context/ErpContext';
import { createEntity, updateEntity } from '../../services/erpService';
import { AuditLog, StaffRosterEntry, UserRole } from '../../types/erp';
import { formatInr, generateDocId } from '../../utils/formatters';
import { ColumnDef, DataTable } from '../common/DataTable';
import { Modal } from '../common/Modal';
import { StatusBadge } from '../common/StatusBadge';

export const AdminAccessView: React.FC = () => {
  const { data, activeRole, setActiveRole, actor, notify, reseedDemoData, seeding } = useErp();
  const isAdmin = activeRole === 'System Administrator';

  const [tab, setTab] = useState<'roles' | 'staff' | 'audit'>('roles');
  const [staffModal, setStaffModal] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffRosterEntry | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [staffForm, setStaffForm] = useState({
    employeeId: '',
    displayName: '',
    role: 'Procurement Manager' as UserRole,
    location: 'Raipur HQ',
  });

  const openEditStaff = (s: StaffRosterEntry) => {
    setEditingStaff(s);
    setStaffForm({
      employeeId: s.employeeId,
      displayName: s.displayName,
      role: s.role,
      location: s.location,
    });
    setStaffModal(true);
  };

  const handleToggleStaffActive = async (s: StaffRosterEntry) => {
    try {
      await updateEntity(
        'staff_roster',
        s.id,
        { active: !s.active },
        actor,
        {
          module: 'User Access & Audit',
          action: 'TOGGLE_STAFF_STATUS',
          entityType: 'StaffRosterEntry',
          summary: `${!s.active ? 'Activated' : 'Deactivated'} staff member ${s.displayName} (${s.employeeId})`,
        }
      );
      notify('success', `${s.displayName} marked ${!s.active ? 'Active' : 'Inactive'}.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Status update failed (requires System Administrator).');
    }
  };

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffForm.displayName.trim() || !staffForm.employeeId.trim()) return;
    setSubmitting(true);
    try {
      const cap = ROLE_CAPABILITIES[staffForm.role];
      if (editingStaff) {
        await updateEntity(
          'staff_roster',
          editingStaff.id,
          {
            employeeId: staffForm.employeeId.trim().toUpperCase(),
            displayName: staffForm.displayName.trim(),
            role: staffForm.role,
            department: cap.department,
            location: staffForm.location.trim(),
            approvalLimit: cap.approvalLimitInr,
          },
          actor,
          {
            module: 'User Access & Audit',
            action: 'UPDATE_STAFF',
            entityType: 'StaffRosterEntry',
            summary: `Updated staff ${staffForm.displayName.trim()} (${staffForm.employeeId.trim().toUpperCase()}) -> ${staffForm.role}`,
          }
        );
        notify('success', `Staff member ${staffForm.displayName.trim()} updated.`);
      } else {
        await createEntity<StaffRosterEntry>(
          'staff_roster',
          {
            id: generateDocId('EMP'),
            employeeId: staffForm.employeeId.trim().toUpperCase(),
            displayName: staffForm.displayName.trim(),
            role: staffForm.role,
            department: cap.department,
            location: staffForm.location.trim(),
            approvalLimit: cap.approvalLimitInr,
            active: true,
          },
          actor,
          {
            module: 'User Access & Audit',
            action: 'PROVISION_STAFF',
            entityType: 'StaffRosterEntry',
            summary: `Provisioned ${staffForm.displayName.trim()} (${staffForm.employeeId.trim().toUpperCase()}) as ${staffForm.role}`,
          }
        );
        notify('success', `Staff member ${staffForm.displayName.trim()} added to roster.`);
      }
      setStaffModal(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Staff provisioning failed (requires System Administrator).');
    } finally {
      setSubmitting(false);
    }
  };

  const staffColumns: ColumnDef<StaffRosterEntry>[] = [
    {
      key: 'emp',
      header: 'Employee ID',
      sortValue: (s) => s.employeeId,
      render: (s) => <span className="font-mono font-semibold text-[#0A6ED1]">{s.employeeId}</span>,
    },
    {
      key: 'name',
      header: 'Name & Department',
      sortValue: (s) => s.displayName,
      render: (s) => (
        <div>
          <p className="font-medium">{s.displayName}</p>
          <p className="text-[11px] text-slate-500">
            {s.department} · {s.location}
          </p>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Assigned Role',
      sortValue: (s) => s.role,
      render: (s) => (
        <div className="flex items-center gap-2">
          <span className="font-medium text-xs">{s.role}</span>
          <button
            type="button"
            onClick={() => {
              setActiveRole(s.role);
              notify('info', `Switched RBAC simulator view to ${s.role}`);
            }}
            className="px-2 py-0.5 text-[10px] rounded border border-[#D9E0E6] dark:border-[#223244] hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Simulate
          </button>
        </div>
      ),
    },
    {
      key: 'limit',
      header: 'Approval Limit',
      align: 'right',
      sortValue: (s) => s.approvalLimit,
      render: (s) => <span className="font-mono">{formatInr(s.approvalLimit)}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (s) => <StatusBadge status={s.active ? 'Active' : 'Inactive'} />,
    },
    ...(isAdmin
      ? [
          {
            key: 'actions',
            header: 'Manage',
            align: 'right' as const,
            render: (s: StaffRosterEntry) => (
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => openEditStaff(s)}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded border border-[#D9E0E6] dark:border-[#223244] hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Edit3 className="w-3 h-3" /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => void handleToggleStaffActive(s)}
                  className="px-2 py-1 text-[11px] rounded border border-[#D9E0E6] dark:border-[#223244] hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {s.active ? 'Deactivate' : 'Activate'}
                </button>
              </div>
            ),
          },
        ]
      : []),
  ];

  const auditColumns: ColumnDef<AuditLog>[] = [
    {
      key: 'time',
      header: 'Timestamp',
      sortValue: (a) => a.timestampIso,
      render: (a) => (
        <span className="font-mono text-[11px] text-slate-500">
          {new Date(a.timestampIso).toLocaleString('en-IN')}
        </span>
      ),
    },
    {
      key: 'mod',
      header: 'Module / Action',
      sortValue: (a) => a.module,
      render: (a) => (
        <div>
          <p className="font-medium">{a.module}</p>
          <p className="text-[11px] font-mono text-[#0A6ED1]">{a.action}</p>
        </div>
      ),
    },
    {
      key: 'actor',
      header: 'Actor & Role',
      sortValue: (a) => a.actorName,
      render: (a) => (
        <div>
          <p className="font-medium">{a.actorName}</p>
          <p className="text-[11px] text-slate-500">{a.actorRole}</p>
        </div>
      ),
    },
    {
      key: 'summary',
      header: 'Event Summary',
      render: (a) => <span className="text-xs">{a.summary}</span>,
    },
  ];

  const sortedAudits = [...data.auditLogs].sort((a, b) =>
    b.timestampIso.localeCompare(a.timestampIso)
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-[#1D2D3E] dark:text-white">
            RBAC Security, Staff Roster & Immutable Audit Trail (AG17)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            12-role enterprise permission matrix, approval limits, live role simulator, staff directory, and append-only audit logs.
          </p>
        </div>
        {isAdmin && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={seeding}
              onClick={() => reseedDemoData()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded border border-[#D9E0E6] dark:border-[#223244] bg-white dark:bg-[#131D2B] hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${seeding ? 'animate-spin' : ''}`} />
              {seeding ? 'Refreshing...' : 'Refresh Demo Dataset'}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingStaff(null);
                setStaffForm({
                  employeeId: `EMP-${1013 + data.staffRoster.length}`,
                  displayName: '',
                  role: 'Procurement Manager',
                  location: 'Raipur HQ',
                });
                setStaffModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#0A6ED1] hover:bg-[#085CAF] text-white rounded"
            >
              <Plus className="w-3.5 h-3.5" /> Provision Staff
            </button>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-[#D9E0E6] dark:border-[#223244]">
        <button
          type="button"
          onClick={() => setTab('roles')}
          className={`px-4 py-2 text-xs font-medium border-b-2 ${
            tab === 'roles'
              ? 'border-[#0A6ED1] text-[#0A6ED1] dark:text-[#4DB1FF]'
              : 'border-transparent text-slate-500'
          }`}
        >
          12-Role RBAC Matrix
        </button>
        <button
          type="button"
          onClick={() => setTab('staff')}
          className={`px-4 py-2 text-xs font-medium border-b-2 ${
            tab === 'staff'
              ? 'border-[#0A6ED1] text-[#0A6ED1] dark:text-[#4DB1FF]'
              : 'border-transparent text-slate-500'
          }`}
        >
          Enterprise Staff Roster ({data.staffRoster.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('audit')}
          className={`px-4 py-2 text-xs font-medium border-b-2 ${
            tab === 'audit'
              ? 'border-[#0A6ED1] text-[#0A6ED1] dark:text-[#4DB1FF]'
              : 'border-transparent text-slate-500'
          }`}
        >
          Immutable Audit Trail ({data.auditLogs.length})
        </button>
      </div>

      {tab === 'roles' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {ALL_USER_ROLES.map((roleName) => {
            const cap = ROLE_CAPABILITIES[roleName];
            const isCurrent = activeRole === roleName;
            return (
              <div
                key={roleName}
                className={`bg-white dark:bg-[#131D2B] border rounded-md p-4 flex flex-col justify-between gap-3 ${
                  isCurrent
                    ? 'border-[#0A6ED1] ring-1 ring-[#0A6ED1]/30'
                    : 'border-[#D9E0E6] dark:border-[#223244]'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Shield className="w-4 h-4 text-[#0A6ED1]" />
                      <h3 className="text-sm font-bold text-[#1D2D3E] dark:text-white">
                        {roleName}
                      </h3>
                    </div>
                    {isCurrent && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-[#EBF5FF] text-[#0A6ED1]">
                        ACTIVE
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">{cap.department}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-2">
                    {cap.description}
                  </p>
                </div>
                <div className="pt-3 border-t border-[#EAEEF2] dark:border-[#1E2B3B] space-y-2 text-[11px]">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Approval Limit:</span>
                    <span className="font-mono font-semibold">{formatInr(cap.approvalLimitInr)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Write / Approve Modules:</span>
                    <span className="font-mono">
                      {cap.isReadOnly
                        ? 'Read-Only'
                        : `${cap.canWriteModules.length}W / ${cap.canApproveModules.length}A`}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveRole(roleName);
                      notify('info', `Simulated session switched to ${roleName}`);
                    }}
                    disabled={isCurrent}
                    className="w-full mt-1 py-1.5 text-xs font-medium rounded border border-[#D9E0E6] dark:border-[#223244] hover:bg-[#F5F6F7] dark:hover:bg-[#192638] disabled:opacity-40 inline-flex items-center justify-center gap-1.5"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    {isCurrent ? 'Current Active Role' : 'Activate Role Simulator'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'staff' && (
        <DataTable
          data={data.staffRoster}
          columns={staffColumns}
          searchPlaceholder="Search employee ID, name, role, location..."
          searchKeys={(s) => `${s.employeeId} ${s.displayName} ${s.role} ${s.department} ${s.location}`}
        />
      )}

      {tab === 'audit' && (
        <DataTable
          data={sortedAudits}
          columns={auditColumns}
          searchPlaceholder="Search module, action, actor, summary..."
          searchKeys={(a) => `${a.module} ${a.action} ${a.actorName} ${a.actorRole} ${a.summary}`}
          pageSize={10}
        />
      )}

      {/* Provision / Edit Staff Modal */}
      <Modal
        open={staffModal}
        onClose={() => setStaffModal(false)}
        title={
          editingStaff
            ? `Edit Staff Member — ${editingStaff.employeeId}`
            : 'Provision Staff Member in Enterprise Roster'
        }
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveStaff} className="space-y-3 text-xs">
          <div>
            <label className="block font-medium mb-1">Employee ID *</label>
            <input
              type="text"
              required
              value={staffForm.employeeId}
              onChange={(e) => setStaffForm((f) => ({ ...f, employeeId: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Full Name *</label>
            <input
              type="text"
              required
              value={staffForm.displayName}
              onChange={(e) => setStaffForm((f) => ({ ...f, displayName: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Assigned RBAC Role</label>
            <select
              value={staffForm.role}
              onChange={(e) => setStaffForm((f) => ({ ...f, role: e.target.value as UserRole }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            >
              {ALL_USER_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Work Location</label>
            <input
              type="text"
              required
              value={staffForm.location}
              onChange={(e) => setStaffForm((f) => ({ ...f, location: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setStaffModal(false)}
              className="px-4 py-2 rounded border border-[#D9E0E6] dark:border-[#223244]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded bg-[#0A6ED1] hover:bg-[#085CAF] text-white font-medium disabled:opacity-50"
            >
              {submitting ? 'Saving...' : editingStaff ? 'Update Staff' : 'Add Staff'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
