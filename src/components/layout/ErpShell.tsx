import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Bell,
  Boxes,
  CheckCheck,
  ChevronRight,
  ClipboardCheck,
  Coins,
  Factory,
  FileSpreadsheet,
  HelpCircle,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Shield,
  ShoppingCart,
  Sprout,
  Sun,
  Tractor,
  TrendingUp,
  Truck,
  Users,
  Warehouse as WarehouseIcon,
  X,
} from 'lucide-react';
import { ALL_USER_ROLES, MODULE_SHORTCUTS, ROLE_CAPABILITIES } from '../../config/roles';
import { useErp } from '../../context/ErpContext';
import { updateEntity } from '../../services/erpService';
import { ModuleCode, UserRole } from '../../types/erp';
import { Modal } from '../common/Modal';
import { StatusBadge } from '../common/StatusBadge';

const MODULE_ICONS: Record<ModuleCode, React.ReactNode> = {
  AG00: <LayoutDashboard className="w-4 h-4" />,
  AG01: <Users className="w-4 h-4" />,
  AG02: <Tractor className="w-4 h-4" />,
  AG03: <Sprout className="w-4 h-4" />,
  AG04: <ShoppingCart className="w-4 h-4" />,
  AG05: <ClipboardCheck className="w-4 h-4" />,
  AG06: <TrendingUp className="w-4 h-4" />,
  AG07: <Boxes className="w-4 h-4" />,
  AG08: <WarehouseIcon className="w-4 h-4" />,
  AG09: <Shield className="w-4 h-4" />,
  AG10: <Factory className="w-4 h-4" />,
  AG11: <BarChart3 className="w-4 h-4" />,
  AG12: <Truck className="w-4 h-4" />,
  AG13: <Coins className="w-4 h-4" />,
  AG14: <TrendingUp className="w-4 h-4" />,
  AG15: <Users className="w-4 h-4" />,
  AG16: <FileSpreadsheet className="w-4 h-4" />,
  AG17: <Shield className="w-4 h-4" />,
};

export const ErpShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    user,
    userProfile,
    activeRole,
    setActiveRole,
    darkMode,
    toggleDarkMode,
    activeModule,
    navigateTo,
    data,
    actor,
    signInWithGoogle,
    logout,
    toasts,
    dismissToast,
    notify,
  } = useErp();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState('');
  const [commandOpen, setCommandOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const currentShortcut = useMemo(
    () => MODULE_SHORTCUTS.find((m) => m.code === activeModule) || MODULE_SHORTCUTS[0],
    [activeModule]
  );

  const unreadCount = useMemo(
    () => data.notifications.filter((n) => !n.read).length,
    [data.notifications]
  );

  const groupedShortcuts = useMemo(() => {
    const groups = new Map<string, typeof MODULE_SHORTCUTS>();
    for (const item of MODULE_SHORTCUTS) {
      const existing = groups.get(item.group) || [];
      existing.push(item);
      groups.set(item.group, existing);
    }
    return Array.from(groups.entries());
  }, []);

  const commandResults = useMemo(() => {
    const q = commandQuery.trim().toLowerCase();
    if (!q) return MODULE_SHORTCUTS.slice(0, 8).map((m) => ({ type: 'T-Code' as const, code: m.code, label: `${m.code} — ${m.title}`, sub: m.group }));
    const results: Array<{ type: string; code: ModuleCode; label: string; sub: string }> = [];

    MODULE_SHORTCUTS.forEach((m) => {
      if (
        m.code.toLowerCase().includes(q) ||
        m.title.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q)
      ) {
        results.push({ type: 'Function', code: m.code, label: `${m.code} — ${m.title}`, sub: m.group });
      }
    });

    data.farmers.slice(0, 20).forEach((f) => {
      if (f.fullName.toLowerCase().includes(q) || f.farmerCode.toLowerCase().includes(q)) {
        results.push({ type: 'Farmer', code: 'AG01', label: `${f.farmerCode} · ${f.fullName}`, sub: `${f.village}, ${f.district}` });
      }
    });

    data.purchaseOrders.forEach((po) => {
      if (po.poNumber.toLowerCase().includes(q) || po.supplierName.toLowerCase().includes(q)) {
        results.push({ type: 'PO', code: 'AG05', label: `${po.poNumber} · ${po.materialName}`, sub: po.supplierName });
      }
    });

    data.materials.forEach((mat) => {
      if (mat.name.toLowerCase().includes(q) || mat.materialCode.toLowerCase().includes(q)) {
        results.push({ type: 'Material', code: 'AG07', label: `${mat.materialCode} · ${mat.name}`, sub: mat.category });
      }
    });

    data.salesOrders.forEach((so) => {
      if (so.soNumber.toLowerCase().includes(q) || so.customerName.toLowerCase().includes(q)) {
        results.push({ type: 'SO', code: 'AG11', label: `${so.soNumber} · ${so.materialName}`, sub: so.customerName });
      }
    });

    data.suppliers.forEach((sup) => {
      if (sup.name.toLowerCase().includes(q) || sup.supplierCode.toLowerCase().includes(q)) {
        results.push({ type: 'Supplier', code: 'AG15', label: `${sup.supplierCode} · ${sup.name}`, sub: `${sup.city}, ${sup.state}` });
      }
    });

    data.warehouses.forEach((wh) => {
      if (wh.name.toLowerCase().includes(q) || wh.warehouseCode.toLowerCase().includes(q)) {
        results.push({ type: 'Warehouse', code: 'AG08', label: `${wh.warehouseCode} · ${wh.name}`, sub: wh.storageType });
      }
    });

    return results.slice(0, 12);
  }, [commandQuery, data.farmers, data.purchaseOrders, data.materials, data.salesOrders, data.suppliers, data.warehouses]);

  const handleMarkRead = async (id: string) => {
    try {
      await updateEntity('notifications', id, { read: true }, actor);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to mark notification read.');
    }
  };

  const handleMarkAllRead = async () => {
    try {
      const unread = data.notifications.filter((n) => !n.read);
      await Promise.all(unread.map((n) => updateEntity('notifications', n.id, { read: true }, actor)));
      notify('info', 'All notifications marked as read.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to mark all notifications read.');
    }
  };

  const roleCap = ROLE_CAPABILITIES[activeRole];

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F6F7] dark:bg-[#0B121B] text-[#1D2D3E] dark:text-[#E8EDF2]">
      {/* SAP Fiori Shell Bar */}
      <header className="sticky top-0 z-30 h-14 bg-[#1D2D3E] dark:bg-[#0F1722] text-white border-b border-slate-700/60 px-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="lg:hidden p-1.5 rounded hover:bg-white/10"
            aria-label="Toggle navigation menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => setSidebarCollapsed((v) => !v)}
            className="hidden lg:inline-flex p-1.5 rounded hover:bg-white/10 text-slate-300 hover:text-white"
            aria-label="Collapse sidebar"
          >
            {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => navigateTo('AG00')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0"
          >
            <div className="w-7 h-7 rounded bg-[#0A6ED1] flex items-center justify-center">
              <Sprout className="w-4 h-4 text-white" />
            </div>
            <span className="text-sm font-bold tracking-tight">AgriERP 360</span>
          </button>
        </div>

        {/* SAP Command / T-Code Search Bar */}
        <div className="relative flex-1 max-w-lg">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={commandQuery}
              onFocus={() => setCommandOpen(true)}
              onBlur={() => setTimeout(() => setCommandOpen(false), 180)}
              onChange={(e) => {
                setCommandQuery(e.target.value);
                setCommandOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && commandResults.length > 0) {
                  navigateTo(commandResults[0].code);
                  setCommandQuery('');
                  setCommandOpen(false);
                }
              }}
              placeholder="Command / T-Code (e.g. AG01, AG04, AG07) or search entities..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white/10 border border-white/15 rounded text-white placeholder:text-slate-300/70 focus:outline-none focus:bg-white/15 focus:border-[#4DB1FF]"
            />
          </div>

          {commandOpen && commandResults.length > 0 && (
            <div className="absolute left-0 right-0 mt-1.5 bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md shadow-xl overflow-hidden z-50">
              {commandResults.map((res, idx) => (
                <button
                  key={`${res.code}-${idx}`}
                  type="button"
                  onMouseDown={() => {
                    navigateTo(res.code);
                    setCommandQuery('');
                    setCommandOpen(false);
                  }}
                  className="w-full px-3.5 py-2 text-left flex items-center justify-between gap-3 hover:bg-[#F2F7FC] dark:hover:bg-[#1B283A] border-b last:border-b-0 border-[#EAEEF2] dark:border-[#1E2B3B]"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-800 dark:text-slate-100 truncate">
                      {res.label}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{res.sub}</p>
                  </div>
                  <span className="text-[10px] font-mono font-semibold text-[#0A6ED1] dark:text-[#4DB1FF] shrink-0">
                    {res.type}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right Utility Actions */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={toggleDarkMode}
            className="p-2 rounded hover:bg-white/10 text-slate-300 hover:text-white transition-colors"
            title={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            aria-label="Toggle theme"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            className="p-2 rounded hover:bg-white/10 text-slate-300 hover:text-white transition-colors"
            title="SAP Navigation Shortcuts & Help"
            aria-label="Help and shortcuts"
          >
            <HelpCircle className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setNotifOpen(true)}
            className="relative p-2 rounded hover:bg-white/10 text-slate-300 hover:text-white transition-colors"
            title="Notifications & Alerts"
            aria-label="Notifications"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded bg-red-600 text-[10px] font-mono font-semibold text-white flex items-center justify-center">
                {unreadCount}
              </span>
            )}
          </button>

          <div className="relative ml-1">
            <button
              type="button"
              onClick={() => setProfileOpen((v) => !v)}
              className="flex items-center gap-2 pl-2 pr-2.5 py-1 rounded hover:bg-white/10 transition-colors"
            >
              <img
                src="/src/assets/images/avatar_erp_executive_1796214393405.jpg"
                alt="User Avatar"
                referrerPolicy="no-referrer"
                className="w-7 h-7 rounded object-cover border border-white/25"
              />
              <div className="hidden md:block text-left">
                <p className="text-xs font-medium leading-tight max-w-[130px] truncate">
                  {userProfile?.displayName || 'User'}
                </p>
                <p className="text-[10px] text-slate-300 leading-tight max-w-[130px] truncate">
                  {activeRole}
                </p>
              </div>
            </button>

            {profileOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setProfileOpen(false)}
                  aria-hidden="true"
                />
                <div
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setProfileOpen(false);
                  }}
                  className="absolute right-0 mt-2 w-72 bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md shadow-xl p-3 z-50 text-slate-800 dark:text-slate-100"
                >
                <div className="pb-2.5 mb-2.5 border-b border-[#EAEEF2] dark:border-[#223244]">
                  <p className="text-xs font-semibold">{userProfile?.displayName}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {userProfile?.employeeId} · Assigned: {userProfile?.role}
                  </p>
                </div>

                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Active RBAC Role View (12 Roles)
                </label>
                <select
                  value={activeRole}
                  onChange={(e) => {
                    const next = e.target.value as UserRole;
                    setActiveRole(next);
                    notify('info', `Switched active workspace perspective to ${next}.`);
                  }}
                  className="w-full px-2.5 py-1.5 text-xs bg-[#F8FAFC] dark:bg-[#0F1722] border border-[#D9E0E6] dark:border-[#223244] rounded mb-3"
                >
                  {ALL_USER_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    navigateTo('AG17');
                  }}
                  className="w-full text-left px-2.5 py-1.5 text-xs rounded hover:bg-slate-100 dark:hover:bg-[#1B283A] flex items-center gap-2 mb-1"
                >
                  <Shield className="w-3.5 h-3.5 text-[#0A6ED1] dark:text-[#4DB1FF]" />
                  <span>User Access &amp; Audit Control (AG17)</span>
                </button>
                {user ? (
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      void logout();
                    }}
                    className="w-full text-left px-2.5 py-1.5 text-xs rounded text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center gap-2"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      void signInWithGoogle();
                    }}
                    className="w-full text-left px-2.5 py-1.5 text-xs rounded text-[#0A6ED1] dark:text-[#4DB1FF] hover:bg-sky-50 dark:hover:bg-sky-950/30 flex items-center gap-2"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Sign in with Google SSO</span>
                  </button>
                )}
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      <div className="flex flex-1 min-h-0">
        {/* Left Collapsible Sidebar */}
        <aside
          className={`${
            mobileMenuOpen ? 'fixed inset-y-14 left-0 z-40 block' : 'hidden'
          } lg:block shrink-0 bg-white dark:bg-[#131D2B] border-r border-[#D9E0E6] dark:border-[#223244] overflow-y-auto transition-all duration-150 ${
            sidebarCollapsed ? 'w-16' : 'w-64'
          }`}
        >
          <div className="p-3 space-y-4">
            {groupedShortcuts.map(([groupName, items]) => (
              <div key={groupName}>
                {!sidebarCollapsed && (
                  <p className="px-2.5 mb-1.5 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                    {groupName}
                  </p>
                )}
                <div className="space-y-0.5">
                  {items.map((item) => {
                    const active = activeModule === item.code;
                    return (
                      <button
                        key={item.code}
                        type="button"
                        onClick={() => {
                          navigateTo(item.code);
                          setMobileMenuOpen(false);
                        }}
                        title={`${item.code} — ${item.title}`}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded text-xs transition-colors ${
                          active
                            ? 'bg-[#EBF4FC] dark:bg-[#0A6ED1]/20 text-[#0A6ED1] dark:text-[#4DB1FF] font-semibold'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1A2738]'
                        }`}
                      >
                        <span className="shrink-0">{MODULE_ICONS[item.code]}</span>
                        {!sidebarCollapsed && (
                          <>
                            <span className="truncate flex-1 text-left">{item.shortTitle}</span>
                            <span className="text-[10px] font-mono text-slate-400 shrink-0">
                              {item.code}
                            </span>
                          </>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </aside>

        {/* Main Content Viewport */}
        <main className="flex-1 min-w-0 flex flex-col">
          {/* Breadcrumb & Org Header */}
          <div className="bg-white dark:bg-[#131D2B] border-b border-[#D9E0E6] dark:border-[#223244] px-6 py-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <button
                  type="button"
                  onClick={() => navigateTo('AG00')}
                  className="hover:text-[#0A6ED1] dark:hover:text-[#4DB1FF]"
                >
                  AgroSphere Industries Pvt. Ltd.
                </button>
                <ChevronRight className="w-3.5 h-3.5" />
                <span>{currentShortcut.group}</span>
                <ChevronRight className="w-3.5 h-3.5" />
                <span className="font-mono text-[#0A6ED1] dark:text-[#4DB1FF] font-medium">
                  {currentShortcut.code}
                </span>
              </div>
              <h1 className="text-lg font-semibold text-[#1D2D3E] dark:text-white mt-0.5">
                {currentShortcut.title}
              </h1>
            </div>

            <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
              <span>Demo Dataset</span>
              <span aria-hidden="true">·</span>
              <span>Role: {activeRole}</span>
              {roleCap.isReadOnly && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-700 dark:text-amber-300 font-medium">Read-Only Mode</span>
                </>
              )}
            </div>
          </div>

          <div className="flex-1 p-5 lg:p-6 overflow-y-auto">{children}</div>
        </main>
      </div>

      {/* Notification Centre Slide-Over */}
      {notifOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/45">
          <div className="w-full max-w-md bg-white dark:bg-[#131D2B] h-full border-l border-[#D9E0E6] dark:border-[#223244] flex flex-col">
            <div className="px-5 py-4 border-b border-[#D9E0E6] dark:border-[#223244] flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold">Operational Notification Centre</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {unreadCount} unread alerts across ERP workflows
                </p>
              </div>
              <div className="flex items-center gap-2">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleMarkAllRead()}
                    className="inline-flex items-center gap-1 text-xs text-[#0A6ED1] dark:text-[#4DB1FF] hover:underline"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>Mark all read</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setNotifOpen(false)}
                  className="p-1 rounded hover:bg-slate-100 dark:hover:bg-[#1D2B3E]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#EAEEF2] dark:divide-[#1E2B3B]">
              {data.notifications.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  No alerts recorded.
                </div>
              ) : (
                data.notifications
                  .slice()
                  .sort((a, b) => b.timestampIso.localeCompare(a.timestampIso))
                  .map((n) => (
                    <div
                      key={n.id}
                      className={`p-4 ${
                        n.read
                          ? 'bg-white dark:bg-[#131D2B] opacity-75'
                          : 'bg-[#F2F7FC] dark:bg-[#162334]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <StatusBadge status={n.severity} />
                        <span className="text-[11px] font-mono text-slate-500">
                          {n.moduleCode} · {n.category}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 mt-1">
                        {n.title}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                        {n.message}
                      </p>
                      <div className="flex items-center justify-between mt-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            if (n.moduleCode) {
                              navigateTo(n.moduleCode as ModuleCode);
                              setNotifOpen(false);
                            }
                          }}
                          className="text-xs font-medium text-[#0A6ED1] dark:text-[#4DB1FF] hover:underline"
                        >
                          Open Module {n.moduleCode}
                        </button>
                        {!n.read && (
                          <button
                            type="button"
                            onClick={() => void handleMarkRead(n.id)}
                            className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-white"
                          >
                            Mark read
                          </button>
                        )}
                      </div>
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Help & Function Codes Modal */}
      <Modal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="SAP-Style Function Codes & Navigation Guide"
        subtitle="Type any function code in the top command bar and press Enter to jump directly."
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {MODULE_SHORTCUTS.map((m) => (
            <button
              key={m.code}
              type="button"
              onClick={() => {
                navigateTo(m.code);
                setHelpOpen(false);
              }}
              className="p-3 text-left rounded border border-[#D9E0E6] dark:border-[#223244] hover:border-[#0A6ED1] dark:hover:border-[#4DB1FF] bg-[#F8FAFC] dark:bg-[#0F1722] transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-semibold text-[#0A6ED1] dark:text-[#4DB1FF]">
                  {m.code}
                </span>
                <span className="text-[11px] text-slate-400">{m.group}</span>
              </div>
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 mt-1">
                {m.title}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {m.description}
              </p>
            </button>
          ))}
        </div>
      </Modal>

      {/* Toast Stack */}
      <div className="fixed bottom-4 right-4 z-50 space-y-2 max-w-sm">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`px-4 py-3 rounded-md border shadow-lg text-xs flex items-start justify-between gap-3 ${
              t.type === 'error'
                ? 'bg-red-50 border-red-200 text-red-800 dark:bg-red-950/90 dark:border-red-800 dark:text-red-200'
                : t.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/90 dark:border-emerald-800 dark:text-emerald-200'
                : 'bg-white border-[#D9E0E6] text-slate-800 dark:bg-[#131D2B] dark:border-[#223244] dark:text-slate-100'
            }`}
          >
            <span>{t.text}</span>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-white shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
