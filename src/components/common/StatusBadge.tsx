import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  PauseCircle,
  ShieldAlert,
  XCircle,
} from 'lucide-react';

interface StatusBadgeProps {
  status: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status }) => {
  const norm = status.toLowerCase();

  if (
    norm === 'approved' ||
    norm === 'completed' ||
    norm === 'active' ||
    norm === 'paid' ||
    norm === 'delivered' ||
    norm === 'available' ||
    norm === 'low'
  ) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-medium rounded border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300 whitespace-nowrap">
        <CheckCircle2 className="w-3 h-3 shrink-0" />
        <span>{status}</span>
      </span>
    );
  }

  if (norm === 'pending' || norm === 'pending approval' || norm === 'in progress' || norm === 'in transit' || norm === 'occupied' || norm === 'medium') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-medium rounded border border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-900/60 dark:bg-sky-950/40 dark:text-sky-300 whitespace-nowrap">
        <Clock className="w-3 h-3 shrink-0" />
        <span>{status}</span>
      </span>
    );
  }

  if (norm === 'delayed' || norm === 'near expiry' || norm === 'warning' || norm === 'overdue' || norm === 'partially paid' || norm === 'maintenance' || norm === 'full') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-medium rounded border border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300 whitespace-nowrap">
        <AlertCircle className="w-3 h-3 shrink-0" />
        <span>{status}</span>
      </span>
    );
  }

  if (norm === 'rejected' || norm === 'overloaded' || norm === 'critical' || norm === 'quarantined' || norm === 'high') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-medium rounded border border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300 whitespace-nowrap">
        <ShieldAlert className="w-3 h-3 shrink-0" />
        <span>{status}</span>
      </span>
    );
  }

  if (norm === 'cancelled' || norm === 'inactive' || norm === 'exhausted') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-medium rounded border border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 whitespace-nowrap">
        {norm === 'cancelled' ? <XCircle className="w-3 h-3 shrink-0" /> : <PauseCircle className="w-3 h-3 shrink-0" />}
        <span>{status}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-medium rounded border border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 whitespace-nowrap">
      <span>{status}</span>
    </span>
  );
};
