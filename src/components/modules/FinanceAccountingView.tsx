import React, { useMemo, useState } from 'react';
import { Check, IndianRupee, Plus, Wallet, X } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { canRoleApprove, canRoleWrite } from '../../config/roles';
import { useErp } from '../../context/ErpContext';
import { createEntity, recordPaymentWorkflow, updateEntity } from '../../services/erpService';
import { Account, Expense, Invoice, Payment } from '../../types/erp';
import { formatInr, formatInrCompact, generateDocId, todayIso } from '../../utils/formatters';
import { ColumnDef, DataTable } from '../common/DataTable';
import { Modal } from '../common/Modal';
import { StatusBadge } from '../common/StatusBadge';

export const FinanceAccountingView: React.FC = () => {
  const { data, activeRole, actor, notify } = useErp();
  const canWrite = canRoleWrite(activeRole, 'AG13');
  const canApprove = canRoleApprove(activeRole, 'AG13');

  const [tab, setTab] = useState<'statements' | 'invoices' | 'payments' | 'expenses' | 'coa'>(
    'statements'
  );
  const [payModal, setPayModal] = useState<Invoice | null>(null);
  const [expModal, setExpModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [payForm, setPayForm] = useState({
    amountInr: 0,
    paymentMethod: 'NEFT' as Payment['paymentMethod'],
    referenceUtr: '',
  });

  const [expForm, setExpForm] = useState({
    category: 'Cold Storage Power & Utilities',
    costCenter: 'CC-WH-COLD',
    description: '',
    amountInr: 45000,
    budgetLimitInr: 150000,
    expenseDate: todayIso(),
  });

  const financials = useMemo(() => {
    const salesInvoices = data.invoices.filter((i) => i.invoiceType === 'Sales Invoice');
    const purchaseInvoices = data.invoices.filter((i) => i.invoiceType === 'Purchase Invoice');

    const totalRevenue = salesInvoices.reduce((s, i) => s + i.subtotalInr, 0);
    const totalGstOutput = salesInvoices.reduce((s, i) => s + i.gstAmountInr, 0);
    const totalCogs = purchaseInvoices.reduce((s, i) => s + i.subtotalInr, 0);
    const totalGstInput = purchaseInvoices.reduce((s, i) => s + i.gstAmountInr, 0);
    const approvedExpenses = data.expenses
      .filter((e) => e.status === 'Approved')
      .reduce((s, e) => s + e.amountInr, 0);

    const grossProfit = totalRevenue - totalCogs;
    const netProfit = grossProfit - approvedExpenses;

    const arOutstanding = salesInvoices.reduce(
      (s, i) => s + Math.max(0, i.totalAmountInr - i.paidAmountInr),
      0
    );
    const apOutstanding = purchaseInvoices.reduce(
      (s, i) => s + Math.max(0, i.totalAmountInr - i.paidAmountInr),
      0
    );

    const cashInflow = data.payments
      .filter((p) => p.paymentType === 'Customer Receipt')
      .reduce((s, p) => s + p.amountInr, 0);
    const cashOutflow =
      data.payments
        .filter((p) => p.paymentType === 'Supplier Payment')
        .reduce((s, p) => s + p.amountInr, 0) + approvedExpenses;

    const inventoryAsset = data.inventory.reduce((s, i) => s + i.valuationInr, 0);
    const cashAccountBal = data.accounts
      .filter((a) => a.accountCode.startsWith('10'))
      .reduce((s, a) => s + a.closingBalanceInr, 0);
    const fixedAssets = data.accounts
      .filter(
        (a) =>
          a.accountType === 'Asset' &&
          !a.accountCode.startsWith('10') &&
          !a.accountCode.startsWith('11') &&
          !a.accountCode.startsWith('12')
      )
      .reduce((s, a) => s + a.closingBalanceInr, 0);

    const totalAssets = cashAccountBal + arOutstanding + inventoryAsset + fixedAssets;
    const equityAccounts = data.accounts
      .filter((a) => a.accountType === 'Equity')
      .reduce((s, a) => s + a.closingBalanceInr, 0);
    const netGstLiability = Math.max(0, totalGstOutput - totalGstInput);
    const totalLiabilitiesAndEquity = apOutstanding + netGstLiability + equityAccounts + netProfit;

    return {
      totalRevenue,
      totalCogs,
      grossProfit,
      approvedExpenses,
      netProfit,
      totalGstOutput,
      totalGstInput,
      netGstLiability,
      arOutstanding,
      apOutstanding,
      cashInflow,
      cashOutflow,
      inventoryAsset,
      cashAccountBal,
      fixedAssets,
      totalAssets,
      equityAccounts,
      totalLiabilitiesAndEquity,
    };
  }, [data.invoices, data.expenses, data.payments, data.inventory, data.accounts]);

  const cashFlowChartData = useMemo(
    () => [
      { label: 'AR Inflows', amount: Math.round(financials.cashInflow) },
      { label: 'AP & OpEx Outflows', amount: Math.round(financials.cashOutflow) },
      { label: 'Receivables Open', amount: Math.round(financials.arOutstanding) },
      { label: 'Payables Open', amount: Math.round(financials.apOutstanding) },
    ],
    [financials]
  );

  const openPaymentModal = (inv: Invoice) => {
    const remaining = Math.max(0, Number((inv.totalAmountInr - inv.paidAmountInr).toFixed(2)));
    setPayForm({
      amountInr: remaining,
      paymentMethod: 'NEFT',
      referenceUtr: `UTR${Date.now().toString().slice(-8)}`,
    });
    setPayModal(inv);
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModal) return;
    setSubmitting(true);
    try {
      const customer =
        payModal.invoiceType === 'Sales Invoice'
          ? data.customers.find((c) => c.id === payModal.partyId)
          : undefined;
      const cashAccount =
        data.accounts.find((a) => a.accountCode === '1010') ||
        data.accounts.find((a) => a.accountCode.startsWith('10')) ||
        data.accounts.find((a) => a.accountType === 'Asset');

      await recordPaymentWorkflow(
        {
          invoice: payModal,
          amountInr: Number(payForm.amountInr),
          paymentMethod: payForm.paymentMethod,
          referenceUtr: payForm.referenceUtr.trim() || `UTR${Date.now()}`,
          customer,
          cashAccount,
        },
        actor
      );
      notify('success', `Recorded ${formatInr(Number(payForm.amountInr))} against ${payModal.invoiceNo}.`);
      setPayModal(null);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Payment posting failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expForm.description.trim()) return;
    setSubmitting(true);
    try {
      const expenseNo = `EXP-2026-${801 + data.expenses.length + Math.floor(Math.random() * 50)}`;
      await createEntity<Expense>(
        'expenses',
        {
          id: generateDocId('EXP'),
          expenseNo,
          category: expForm.category,
          costCenter: expForm.costCenter,
          description: expForm.description.trim(),
          amountInr: Number(expForm.amountInr),
          budgetLimitInr: Number(expForm.budgetLimitInr),
          expenseDate: expForm.expenseDate,
          approvedBy: '',
          status: 'Pending',
        },
        actor,
        {
          module: 'Finance & Accounting',
          action: 'CREATE_EXPENSE',
          entityType: 'Expense',
          summary: `Logged expense ${expenseNo} (${expForm.category}) — ${formatInr(Number(expForm.amountInr))}`,
        }
      );
      notify('success', `Expense ${expenseNo} submitted for approval.`);
      setExpModal(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to log expense.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleExpenseDecision = async (exp: Expense, decision: 'Approved' | 'Rejected') => {
    try {
      await updateEntity(
        'expenses',
        exp.id,
        { status: decision, approvedBy: actor.displayName },
        actor,
        {
          module: 'Finance & Accounting',
          action: `EXPENSE_${decision.toUpperCase()}`,
          entityType: 'Expense',
          summary: `${decision} expense ${exp.expenseNo} (${formatInr(exp.amountInr)})`,
        }
      );
      notify('success', `${exp.expenseNo} ${decision.toLowerCase()}.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Expense update failed.');
    }
  };

  const invoiceColumns: ColumnDef<Invoice>[] = [
    {
      key: 'no',
      header: 'Invoice / Ref',
      sortValue: (i) => i.invoiceNo,
      render: (i) => (
        <div>
          <p className="font-mono font-semibold text-[#0A6ED1] dark:text-[#4DB1FF]">
            {i.invoiceNo}
          </p>
          <p className="text-[11px] text-slate-500">
            {i.invoiceType} · Ref {i.referenceNo}
          </p>
        </div>
      ),
    },
    {
      key: 'party',
      header: 'Counterparty',
      sortValue: (i) => i.partyName,
      render: (i) => (
        <div>
          <p className="font-medium">{i.partyName}</p>
          <p className="text-[11px] text-slate-500">
            Inv {i.invoiceDate} · Due {i.dueDate}
          </p>
        </div>
      ),
    },
    {
      key: 'total',
      header: 'Total (incl. GST)',
      align: 'right',
      sortValue: (i) => i.totalAmountInr,
      render: (i) => (
        <div className="text-right font-mono">
          <p className="font-semibold">{formatInr(i.totalAmountInr)}</p>
          <p className="text-[10px] text-slate-500">GST: {formatInr(i.gstAmountInr)}</p>
        </div>
      ),
    },
    {
      key: 'bal',
      header: 'Paid / Balance',
      align: 'right',
      render: (i) => {
        const bal = Math.max(0, i.totalAmountInr - i.paidAmountInr);
        return (
          <div className="text-right font-mono">
            <p className="text-emerald-600">{formatInr(i.paidAmountInr)}</p>
            <p className="text-[10px] text-amber-600 font-semibold">Bal: {formatInr(bal)}</p>
          </div>
        );
      },
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (i) => i.status,
      render: (i) => <StatusBadge status={i.status} />,
    },
    {
      key: 'actions',
      header: 'Settlement',
      align: 'right',
      render: (i) =>
        canWrite && i.status !== 'Completed' && i.totalAmountInr > i.paidAmountInr ? (
          <button
            type="button"
            onClick={() => openPaymentModal(i)}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-[#0A6ED1] hover:bg-[#085CAF] text-white rounded"
          >
            <Wallet className="w-3 h-3" />{' '}
            {i.invoiceType === 'Sales Invoice' ? 'Record Receipt' : 'Pay Supplier'}
          </button>
        ) : (
          <span className="text-[11px] text-emerald-600 font-medium">Settled</span>
        ),
    },
  ];

  const paymentColumns: ColumnDef<Payment>[] = [
    {
      key: 'no',
      header: 'Voucher / UTR',
      sortValue: (p) => p.paymentNo,
      render: (p) => (
        <div>
          <p className="font-mono font-semibold text-[#0A6ED1]">{p.paymentNo}</p>
          <p className="text-[11px] font-mono text-slate-500">
            {p.paymentMethod} · {p.referenceUtr}
          </p>
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Type & Invoice',
      render: (p) => (
        <div>
          <p className="font-medium">{p.paymentType}</p>
          <p className="text-[11px] font-mono text-slate-500">Inv: {p.invoiceNo}</p>
        </div>
      ),
    },
    {
      key: 'party',
      header: 'Party',
      sortValue: (p) => p.partyName,
      render: (p) => <span className="font-medium">{p.partyName}</span>,
    },
    {
      key: 'amt',
      header: 'Amount (INR)',
      align: 'right',
      sortValue: (p) => p.amountInr,
      render: (p) => <span className="font-mono font-semibold">{formatInr(p.amountInr)}</span>,
    },
    {
      key: 'date',
      header: 'Date',
      render: (p) => <span className="font-mono text-xs">{p.paymentDate}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (p) => <StatusBadge status={p.status} />,
    },
  ];

  const expenseColumns: ColumnDef<Expense>[] = [
    {
      key: 'no',
      header: 'Voucher / Cost Centre',
      sortValue: (e) => e.expenseNo,
      render: (e) => (
        <div>
          <p className="font-mono font-semibold">{e.expenseNo}</p>
          <p className="text-[11px] font-mono text-slate-500">{e.costCenter}</p>
        </div>
      ),
    },
    {
      key: 'desc',
      header: 'Category & Particulars',
      sortValue: (e) => e.category,
      render: (e) => (
        <div>
          <p className="font-medium">{e.category}</p>
          <p className="text-[11px] text-slate-500">{e.description}</p>
        </div>
      ),
    },
    {
      key: 'amt',
      header: 'Amount / Budget',
      align: 'right',
      sortValue: (e) => e.amountInr,
      render: (e) => (
        <div className="text-right font-mono">
          <p className="font-semibold">{formatInr(e.amountInr)}</p>
          <p className="text-[10px] text-slate-500">Cap: {formatInr(e.budgetLimitInr)}</p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (e) => e.status,
      render: (e) => <StatusBadge status={e.status} />,
    },
    {
      key: 'actions',
      header: 'Approval',
      align: 'right',
      render: (e) =>
        e.status === 'Pending' && canApprove ? (
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => handleExpenseDecision(e, 'Approved')}
              className="p-1.5 rounded bg-emerald-600 text-white hover:bg-emerald-700"
              title="Approve Expense"
            >
              <Check className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => handleExpenseDecision(e, 'Rejected')}
              className="p-1.5 rounded bg-red-600 text-white hover:bg-red-700"
              title="Reject Expense"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        ) : (
          <span className="text-[11px] text-slate-500">{e.approvedBy || '-'}</span>
        ),
    },
  ];

  const coaColumns: ColumnDef<Account>[] = [
    {
      key: 'code',
      header: 'GL Code',
      sortValue: (a) => a.accountCode,
      render: (a) => <span className="font-mono font-semibold text-[#0A6ED1]">{a.accountCode}</span>,
    },
    {
      key: 'name',
      header: 'Account Name & Cost Centre',
      sortValue: (a) => a.accountName,
      render: (a) => (
        <div>
          <p className="font-medium">{a.accountName}</p>
          <p className="text-[11px] font-mono text-slate-500">
            {a.accountType} · {a.costCenter}
          </p>
        </div>
      ),
    },
    {
      key: 'debit',
      header: 'Debit',
      align: 'right',
      render: (a) => <span className="font-mono">{formatInr(a.debitInr)}</span>,
    },
    {
      key: 'credit',
      header: 'Credit',
      align: 'right',
      render: (a) => <span className="font-mono">{formatInr(a.creditInr)}</span>,
    },
    {
      key: 'closing',
      header: 'Closing Balance',
      align: 'right',
      sortValue: (a) => a.closingBalanceInr,
      render: (a) => (
        <span className="font-mono font-semibold">{formatInr(a.closingBalanceInr)}</span>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-[#1D2D3E] dark:text-white">
            Agribusiness Finance, GST & General Ledger (AG13)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Reconciled P&L, Balance Sheet, Accounts Payable/Receivable, GST ledgers, cost centre expenses & cash flow.
          </p>
        </div>
        {canWrite && (
          <button
            type="button"
            onClick={() => setExpModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#0A6ED1] hover:bg-[#085CAF] text-white rounded"
          >
            <Plus className="w-3.5 h-3.5" /> Record Operating Expense
          </button>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Recognized Revenue (Ex-GST)</p>
          <p className="text-xl font-bold font-mono tabular-nums mt-1">
            {formatInrCompact(financials.totalRevenue)}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Output GST: {formatInrCompact(financials.totalGstOutput)}
          </p>
        </div>
        <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Net Operating Profit</p>
          <p
            className={`text-xl font-bold font-mono tabular-nums mt-1 ${
              financials.netProfit >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-red-600 dark:text-red-400'
            }`}
          >
            {formatInrCompact(financials.netProfit)}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Gross Profit: {formatInrCompact(financials.grossProfit)}
          </p>
        </div>
        <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Accounts Receivable (AR)</p>
          <p className="text-xl font-bold font-mono tabular-nums text-[#0A6ED1] dark:text-[#4DB1FF] mt-1">
            {formatInrCompact(financials.arOutstanding)}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Due from dealers & buyers</p>
        </div>
        <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Accounts Payable (AP)</p>
          <p className="text-xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-1">
            {formatInrCompact(financials.apOutstanding)}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Due to suppliers & FPOs</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-[#D9E0E6] dark:border-[#223244] overflow-x-auto">
        {[
          { id: 'statements' as const, label: 'P&L, Balance Sheet & Cash Flow' },
          { id: 'invoices' as const, label: `AP / AR Invoices (${data.invoices.length})` },
          { id: 'payments' as const, label: `Payments & Receipts (${data.payments.length})` },
          { id: 'expenses' as const, label: `Operating Expenses (${data.expenses.length})` },
          { id: 'coa' as const, label: `Chart of Accounts (${data.accounts.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 text-xs font-medium border-b-2 whitespace-nowrap ${
              tab === t.id
                ? 'border-[#0A6ED1] text-[#0A6ED1] dark:text-[#4DB1FF]'
                : 'border-transparent text-slate-500'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'statements' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* P&L Statement */}
          <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-4">
            <h3 className="text-sm font-bold text-[#1D2D3E] dark:text-white mb-3">
              Profit & Loss Statement (Live Ledger)
            </h3>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-[#EAEEF2] dark:border-[#1E2B3B]">
                <span>Sales Revenue (Net of GST)</span>
                <span className="font-mono font-semibold">{formatInr(financials.totalRevenue)}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#EAEEF2] dark:border-[#1E2B3B]">
                <span>Less: Procurement / COGS</span>
                <span className="font-mono text-amber-600">({formatInr(financials.totalCogs)})</span>
              </div>
              <div className="flex justify-between py-1.5 font-semibold bg-[#F8FAFC] dark:bg-[#0F1722] px-2 rounded">
                <span>Gross Profit</span>
                <span className="font-mono">{formatInr(financials.grossProfit)}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#EAEEF2] dark:border-[#1E2B3B]">
                <span>Less: Approved Operating Expenses</span>
                <span className="font-mono text-amber-600">
                  ({formatInr(financials.approvedExpenses)})
                </span>
              </div>
              <div className="flex justify-between py-2 font-bold text-sm border-t-2 border-[#D9E0E6] dark:border-[#223244]">
                <span>Net Operating Surplus / (Loss)</span>
                <span
                  className={`font-mono ${
                    financials.netProfit >= 0 ? 'text-emerald-600' : 'text-red-600'
                  }`}
                >
                  {formatInr(financials.netProfit)}
                </span>
              </div>
              <div className="pt-2 text-[11px] text-slate-500 flex justify-between">
                <span>Net GST Liability (Output - Input)</span>
                <span className="font-mono">
                  {formatInr(financials.totalGstOutput - financials.totalGstInput)}
                </span>
              </div>
            </div>
          </div>

          {/* Balance Sheet */}
          <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-4">
            <h3 className="text-sm font-bold text-[#1D2D3E] dark:text-white mb-3">
              Balance Sheet Summary
            </h3>
            <div className="space-y-2 text-xs">
              <p className="text-[11px] font-semibold text-slate-500 uppercase">Assets</p>
              <div className="flex justify-between py-1 border-b border-[#EAEEF2] dark:border-[#1E2B3B]">
                <span>Cash & Bank Treasury</span>
                <span className="font-mono">{formatInr(financials.cashAccountBal)}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#EAEEF2] dark:border-[#1E2B3B]">
                <span>Trade Receivables (AR)</span>
                <span className="font-mono">{formatInr(financials.arOutstanding)}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#EAEEF2] dark:border-[#1E2B3B]">
                <span>Agricultural Inventory Valuation</span>
                <span className="font-mono">{formatInr(financials.inventoryAsset)}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#EAEEF2] dark:border-[#1E2B3B]">
                <span>Silos, Mills & Fixed Assets</span>
                <span className="font-mono">{formatInr(financials.fixedAssets)}</span>
              </div>
              <div className="flex justify-between py-1.5 font-bold bg-[#F8FAFC] dark:bg-[#0F1722] px-2 rounded">
                <span>Total Assets</span>
                <span className="font-mono text-[#0A6ED1]">{formatInr(financials.totalAssets)}</span>
              </div>

              <p className="text-[11px] font-semibold text-slate-500 uppercase pt-2">
                Liabilities & Equity
              </p>
              <div className="flex justify-between py-1 border-b border-[#EAEEF2] dark:border-[#1E2B3B]">
                <span>Accounts Payable (AP)</span>
                <span className="font-mono">{formatInr(financials.apOutstanding)}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#EAEEF2] dark:border-[#1E2B3B]">
                <span>Net GST Payable</span>
                <span className="font-mono">{formatInr(financials.netGstLiability)}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#EAEEF2] dark:border-[#1E2B3B]">
                <span>Share Capital & Reserves</span>
                <span className="font-mono">{formatInr(financials.equityAccounts)}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#EAEEF2] dark:border-[#1E2B3B]">
                <span>Current Period Operating Surplus</span>
                <span className="font-mono">{formatInr(financials.netProfit)}</span>
              </div>
              <div className="flex justify-between py-1.5 font-bold bg-[#F8FAFC] dark:bg-[#0F1722] px-2 rounded">
                <span>Total Liabilities &amp; Equity</span>
                <span className="font-mono text-[#0A6ED1]">
                  {formatInr(financials.totalLiabilitiesAndEquity)}
                </span>
              </div>
            </div>
          </div>

          {/* Cash Flow Chart */}
          <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-4">
            <h3 className="text-sm font-bold text-[#1D2D3E] dark:text-white mb-3">
              Cash Flow & Working Capital
            </h3>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={cashFlowChartData} margin={{ top: 8, right: 8, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                  <YAxis
                    tick={{ fontSize: 10 }}
                    tickFormatter={(v) => `₹${(Number(v) / 100000).toFixed(1)}L`}
                  />
                  <Tooltip formatter={(val) => formatInr(Number(val))} />
                  <Bar dataKey="amount" fill="#0A6ED1" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {tab === 'invoices' && (
        <DataTable
          data={data.invoices}
          columns={invoiceColumns}
          searchPlaceholder="Search invoice number, reference, party..."
          searchKeys={(i) => `${i.invoiceNo} ${i.referenceNo} ${i.partyName} ${i.invoiceType}`}
          statusFilterKey={(i) => i.status}
          statusOptions={['Pending', 'Approved', 'Completed', 'Delayed']}
        />
      )}

      {tab === 'payments' && (
        <DataTable
          data={data.payments}
          columns={paymentColumns}
          searchPlaceholder="Search payment no, UTR, invoice, party..."
          searchKeys={(p) => `${p.paymentNo} ${p.referenceUtr} ${p.invoiceNo} ${p.partyName}`}
        />
      )}

      {tab === 'expenses' && (
        <DataTable
          data={data.expenses}
          columns={expenseColumns}
          searchPlaceholder="Search expense no, cost centre, category..."
          searchKeys={(e) => `${e.expenseNo} ${e.costCenter} ${e.category} ${e.description}`}
          statusFilterKey={(e) => e.status}
          statusOptions={['Pending', 'Approved', 'Rejected']}
        />
      )}

      {tab === 'coa' && (
        <DataTable
          data={data.accounts}
          columns={coaColumns}
          searchPlaceholder="Search GL code, account name, cost centre..."
          searchKeys={(a) => `${a.accountCode} ${a.accountName} ${a.accountType} ${a.costCenter}`}
        />
      )}

      {/* Payment Modal */}
      <Modal
        open={Boolean(payModal)}
        onClose={() => setPayModal(null)}
        title={
          payModal?.invoiceType === 'Sales Invoice'
            ? `Record Customer Receipt — ${payModal.invoiceNo}`
            : `Process Supplier Payment — ${payModal?.invoiceNo || ''}`
        }
        subtitle={payModal ? `${payModal.partyName} · Total: ${formatInr(payModal.totalAmountInr)}` : undefined}
        maxWidth="max-w-md"
      >
        {payModal && (
          <form onSubmit={handleRecordPayment} className="space-y-3 text-xs">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-medium">Amount (INR) *</label>
                <span className="text-[11px] font-mono text-slate-500">
                  Max Remaining: {formatInr(Math.max(0, payModal.totalAmountInr - payModal.paidAmountInr))}
                </span>
              </div>
              <input
                type="number"
                min="1"
                max={Math.max(1, Number((payModal.totalAmountInr - payModal.paidAmountInr).toFixed(2)))}
                step="0.01"
                required
                value={payForm.amountInr}
                onChange={(e) => setPayForm((f) => ({ ...f, amountInr: Number(e.target.value) }))}
                className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Payment Mode</label>
              <select
                value={payForm.paymentMethod}
                onChange={(e) =>
                  setPayForm((f) => ({
                    ...f,
                    paymentMethod: e.target.value as Payment['paymentMethod'],
                  }))
                }
                className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
              >
                <option value="NEFT">NEFT</option>
                <option value="RTGS">RTGS</option>
                <option value="UPI">UPI</option>
                <option value="Cheque">Cheque</option>
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Bank UTR / Reference *</label>
              <input
                type="text"
                required
                value={payForm.referenceUtr}
                onChange={(e) => setPayForm((f) => ({ ...f, referenceUtr: e.target.value }))}
                className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPayModal(null)}
                className="px-4 py-2 rounded border border-[#D9E0E6] dark:border-[#223244]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#0A6ED1] hover:bg-[#085CAF] text-white font-medium disabled:opacity-50"
              >
                <IndianRupee className="w-3.5 h-3.5" />
                {submitting ? 'Posting...' : 'Post Voucher'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* New Expense Modal */}
      <Modal
        open={expModal}
        onClose={() => setExpModal(false)}
        title="Record Operating Expense"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateExpense} className="space-y-3 text-xs">
          <div>
            <label className="block font-medium mb-1">Expense Category</label>
            <select
              value={expForm.category}
              onChange={(e) => setExpForm((f) => ({ ...f, category: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            >
              <option>Cold Storage Power & Utilities</option>
              <option>Milling Plant Maintenance</option>
              <option>Fumigation & Pest Control</option>
              <option>Lab Assay Consumables</option>
              <option>Mandi Loading & Weighbridge</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">Cost Centre</label>
              <input
                type="text"
                required
                value={expForm.costCenter}
                onChange={(e) => setExpForm((f) => ({ ...f, costCenter: e.target.value }))}
                className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Amount (INR)</label>
              <input
                type="number"
                min="100"
                required
                value={expForm.amountInr}
                onChange={(e) => setExpForm((f) => ({ ...f, amountInr: Number(e.target.value) }))}
                className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">Cost Centre Budget Cap (INR)</label>
              <input
                type="number"
                min="1000"
                required
                value={expForm.budgetLimitInr}
                onChange={(e) =>
                  setExpForm((f) => ({ ...f, budgetLimitInr: Number(e.target.value) }))
                }
                className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Expense Date *</label>
              <input
                type="date"
                required
                value={expForm.expenseDate}
                onChange={(e) => setExpForm((f) => ({ ...f, expenseDate: e.target.value }))}
                className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
              />
            </div>
          </div>
          <div>
            <label className="block font-medium mb-1">Description *</label>
            <input
              type="text"
              required
              placeholder="e.g., Monthly chiller compressor servicing at Pune Depot"
              value={expForm.description}
              onChange={(e) => setExpForm((f) => ({ ...f, description: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setExpModal(false)}
              className="px-4 py-2 rounded border border-[#D9E0E6] dark:border-[#223244]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded bg-[#0A6ED1] hover:bg-[#085CAF] text-white font-medium disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Submit Expense'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
