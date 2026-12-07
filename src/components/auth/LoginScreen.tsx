import React from 'react';
import { Building2, CheckCircle2, Lock, ShieldCheck, Sprout } from 'lucide-react';
import { ALL_USER_ROLES, ROLE_CAPABILITIES } from '../../config/roles';
import { useErp } from '../../context/ErpContext';

export const LoginScreen: React.FC = () => {
  const { signInWithGoogle, authError } = useErp();

  return (
    <div className="min-h-screen bg-[#F5F6F7] dark:bg-[#0B121B] flex flex-col lg:flex-row">
      {/* Left Enterprise Facility Showcase */}
      <div className="relative lg:w-7/12 min-h-[320px] lg:min-h-screen flex flex-col justify-between p-8 lg:p-12 overflow-hidden bg-[#1D2D3E]">
        <img
          src="/src/assets/images/agrosphere_facility_hero_1796214393401.jpg"
          alt="AgroSphere Industries Grain Silos and Cold-Chain Logistics Facility"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-65"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0F1722]/95 via-[#0F1722]/65 to-[#0F1722]/45" />

        <div className="relative z-10 flex items-center gap-3 text-white">
          <div className="w-9 h-9 rounded bg-[#0A6ED1] flex items-center justify-center">
            <Sprout className="w-5 h-5 text-white" />
          </div>
          <div>
            <span className="text-lg font-bold tracking-tight">AgriERP 360</span>
            <p className="text-xs text-slate-300">AgroSphere Industries Pvt. Ltd.</p>
          </div>
        </div>

        <div className="relative z-10 max-w-xl my-8">
          <p className="text-xs font-medium text-[#70C2FF] mb-2">
            Enterprise Agribusiness Management · India Operations
          </p>
          <h1 className="text-3xl lg:text-4xl font-semibold text-white leading-tight mb-4 [text-wrap:balance]">
            Integrated Digital Core for Agricultural Procurement, Milling, Cold-Chain &amp; Finance
          </h1>
          <p className="text-sm text-slate-200 leading-relaxed mb-6">
            Unified SAP Fiori-inspired operations connecting 20+ farm networks, regional mandis, grain silos, cold storage facilities, quality labs, food processing plants, and GST-compliant accounting.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-white/15">
            <div>
              <p className="text-xs text-slate-300">Operating Hubs</p>
              <p className="text-sm font-semibold text-white mt-0.5">Raipur · Nagpur · Indore · Pune</p>
            </div>
            <div>
              <p className="text-xs text-slate-300">Business Modules</p>
              <p className="text-sm font-semibold text-white mt-0.5 tabular-nums">AG00 – AG17 Integrated</p>
            </div>
            <div>
              <p className="text-xs text-slate-300">Currency &amp; Tax</p>
              <p className="text-sm font-semibold text-white mt-0.5">INR (₹) · GST &amp; E-Way Bill</p>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-4 text-xs text-slate-300">
          <span>Demo Dataset: AgroSphere Industries Pvt. Ltd.</span>
          <span aria-hidden="true">·</span>
          <span>12-Role RBAC &amp; Audit Trail</span>
        </div>
      </div>

      {/* Right Authentication & Role Directory Panel */}
      <div className="lg:w-5/12 flex items-center justify-center p-6 sm:p-10 lg:p-14 bg-white dark:bg-[#131D2B]">
        <div className="w-full max-w-md">
          <div className="mb-8">
            <div className="flex items-center gap-2 text-xs font-medium text-[#0A6ED1] dark:text-[#4DB1FF] mb-2">
              <Lock className="w-3.5 h-3.5" />
              <span>Enterprise Single Sign-On</span>
            </div>
            <h2 className="text-2xl font-semibold text-[#1D2D3E] dark:text-white">
              Sign in to AgriERP 360
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
              Authenticate with your verified Google Workspace account to access live Cloud Firestore persistence, role-based approvals, and transaction workflows.
            </p>
          </div>

          {authError && (
            <div className="mb-5 p-3 rounded border border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300 text-xs">
              {authError}
            </div>
          )}

          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="w-full flex items-center justify-center gap-3 px-5 py-3 text-sm font-medium bg-[#0A6ED1] hover:bg-[#085CAF] text-white rounded transition-colors shadow-xs"
          >
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Sign in with Google Enterprise SSO</span>
          </button>

          <div className="mt-8 pt-6 border-t border-[#D9E0E6] dark:border-[#223244]">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold text-[#1D2D3E] dark:text-slate-200 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-[#0A6ED1] dark:text-[#4DB1FF]" />
                <span>Available Enterprise RBAC Roles (12)</span>
              </h3>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Switchable after login
              </span>
            </div>

            <div className="max-h-56 overflow-y-auto border border-[#D9E0E6] dark:border-[#223244] rounded divide-y divide-[#EAEEF2] dark:divide-[#1E2B3B]">
              {ALL_USER_ROLES.map((roleName) => {
                const cap = ROLE_CAPABILITIES[roleName];
                return (
                  <div
                    key={roleName}
                    className="px-3 py-2 flex items-center justify-between gap-2 text-xs bg-[#F8FAFC] dark:bg-[#0F1722]"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-slate-800 dark:text-slate-100 truncate">
                        {roleName}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {cap.demoEmployeeId} · {cap.demoName} · {cap.department}
                      </p>
                    </div>
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#0A6ED1] dark:text-[#4DB1FF] shrink-0" />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
