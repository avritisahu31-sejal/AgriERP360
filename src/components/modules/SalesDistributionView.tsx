import React, { useMemo, useState } from 'react';
import { Check, CheckCircle2, Edit3, Plus, Send, Truck, Users, XCircle } from 'lucide-react';
import { canRoleApprove, canRoleWrite } from '../../config/roles';
import { useErp } from '../../context/ErpContext';
import {
  createEntity,
  dispatchSalesOrderWorkflow,
  updateEntity,
} from '../../services/erpService';
import { Customer, Delivery, SalesOrder } from '../../types/erp';
import {
  formatInr,
  formatInrCompact,
  formatNumber,
  generateDocId,
  todayIso,
} from '../../utils/formatters';
import { ColumnDef, DataTable } from '../common/DataTable';
import { Modal } from '../common/Modal';
import { StatusBadge } from '../common/StatusBadge';

export const SalesDistributionView: React.FC = () => {
  const { data, activeRole, actor, notify } = useErp();
  const canWrite = canRoleWrite(activeRole, 'AG11');
  const canApprove = canRoleApprove(activeRole, 'AG11');

  const [tab, setTab] = useState<'orders' | 'customers' | 'deliveries'>('orders');
  const [soModal, setSoModal] = useState(false);
  const [custModal, setCustModal] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [soForm, setSoForm] = useState({
    customerId: '',
    materialId: '',
    warehouseId: '',
    quantity: 50,
    unitPriceInr: 4200,
    discountPercent: 2,
    deliveryDate: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
  });

  const [custForm, setCustForm] = useState({
    name: '',
    customerType: 'Distributor' as Customer['customerType'],
    gstin: '',
    contactPerson: '',
    phone: '',
    email: '',
    city: 'Raipur',
    state: 'Chhattisgarh',
    creditLimitInr: 1500000,
    paymentTerms: 'Net 21 Days',
    status: 'Active' as Customer['status'],
  });

  const stats = useMemo(() => {
    const totalSales = data.salesOrders
      .filter((s) => s.status !== 'Cancelled')
      .reduce((acc, s) => acc + s.totalAmountInr, 0);
    const pendingDispatch = data.salesOrders.filter(
      (s) => !s.stockDispatched && s.status !== 'Cancelled'
    ).length;
    const totalAr = data.customers.reduce((acc, c) => acc + c.outstandingBalanceInr, 0);
    const fulfilled = data.salesOrders.filter((s) => s.status === 'Completed').length;
    const fulfilmentRate =
      data.salesOrders.length > 0 ? ((fulfilled / data.salesOrders.length) * 100).toFixed(1) : '0.0';
    return { totalSales, pendingDispatch, totalAr, fulfilmentRate };
  }, [data.salesOrders, data.customers]);

  const soPreview = useMemo(() => {
    const mat = data.materials.find((m) => m.id === soForm.materialId);
    const cust = data.customers.find((c) => c.id === soForm.customerId);
    const inv = data.inventory.find(
      (i) => i.materialId === soForm.materialId && i.warehouseId === soForm.warehouseId
    );
    const gross = Number(soForm.quantity) * Number(soForm.unitPriceInr);
    const afterDisc = gross * (1 - Number(soForm.discountPercent) / 100);
    const gstPct = mat?.gstPercent ?? 5;
    const gstAmt = Number(((afterDisc * gstPct) / 100).toFixed(2));
    const total = Number((afterDisc + gstAmt).toFixed(2));
    const creditOk = cust ? cust.outstandingBalanceInr + total <= cust.creditLimitInr : true;
    const stockOk = inv ? inv.availableStock >= Number(soForm.quantity) : false;
    return { mat, cust, inv, gstPct, gstAmt, total, creditOk, stockOk };
  }, [soForm, data.materials, data.customers, data.inventory]);

  const handleCreateSo = async (e: React.FormEvent) => {
    e.preventDefault();
    const { mat, cust, gstPct, gstAmt, total, creditOk } = soPreview;
    if (!mat || !cust) return;
    setSubmitting(true);
    try {
      const soNumber = `SO-2026-${601 + data.salesOrders.length + Math.floor(Math.random() * 50)}`;
      await createEntity<SalesOrder>(
        'sales_orders',
        {
          id: generateDocId('SO'),
          soNumber,
          enquiryNo: `ENQ-${Math.floor(1000 + Math.random() * 8999)}`,
          quotationNo: `QTN-${Math.floor(1000 + Math.random() * 8999)}`,
          customerId: cust.id,
          customerName: cust.name,
          materialId: mat.id,
          materialName: mat.name,
          warehouseId: soForm.warehouseId,
          quantity: Number(soForm.quantity),
          unit: mat.unit,
          unitPriceInr: Number(soForm.unitPriceInr),
          discountPercent: Number(soForm.discountPercent),
          gstPercent: gstPct,
          gstAmountInr: gstAmt,
          totalAmountInr: total,
          orderDate: todayIso(),
          deliveryDate: soForm.deliveryDate,
          creditCheckPassed: creditOk,
          stockDispatched: false,
          status: creditOk ? 'Approved' : 'Pending',
        },
        actor,
        {
          module: 'Sales & Distribution',
          action: 'CREATE_SO',
          entityType: 'SalesOrder',
          summary: `Created ${soNumber} for ${cust.name} (${soForm.quantity} ${mat.unit} ${mat.name}) — ${formatInr(total)}`,
        }
      );
      notify(
        creditOk ? 'success' : 'info',
        creditOk
          ? `Sales Order ${soNumber} approved and ready for dispatch.`
          : `Sales Order ${soNumber} saved as Pending (credit limit exceeded).`
      );
      setSoModal(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to create Sales Order.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDispatchSo = async (so: SalesOrder) => {
    try {
      const customer = data.customers.find((c) => c.id === so.customerId);
      const inventoryBalance =
        data.inventory.find(
          (i) => i.materialId === so.materialId && i.warehouseId === so.warehouseId
        ) ||
        data.inventory.find(
          (i) => i.materialId === so.materialId && i.availableStock >= so.quantity
        ) ||
        data.inventory.find((i) => i.materialId === so.materialId);
      const revenueAccount =
        data.accounts.find((a) => a.accountCode === '4010') ||
        data.accounts.find((a) => a.accountType === 'Revenue');

      await dispatchSalesOrderWorkflow(
        {
          salesOrder: so,
          customer,
          inventoryBalance,
          batches: data.inventoryBatches,
          revenueAccount,
        },
        actor
      );
      notify(
        'success',
        `${so.soNumber} dispatched. Inventory deducted, Sales Invoice generated & AR updated.`
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Dispatch failed.');
    }
  };

  const handleApproveSo = async (so: SalesOrder) => {
    try {
      await updateEntity(
        'sales_orders',
        so.id,
        { status: 'Approved', creditCheckPassed: true },
        actor,
        {
          module: 'Sales & Distribution',
          action: 'APPROVE_SO',
          entityType: 'SalesOrder',
          summary: `Override approved ${so.soNumber} for ${so.customerName}`,
        }
      );
      notify('success', `${so.soNumber} approved for dispatch.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Approval failed.');
    }
  };

  const handleCancelSo = async (so: SalesOrder) => {
    try {
      await updateEntity(
        'sales_orders',
        so.id,
        { status: 'Cancelled' },
        actor,
        {
          module: 'Sales & Distribution',
          action: 'CANCEL_SO',
          entityType: 'SalesOrder',
          summary: `Cancelled Sales Order ${so.soNumber} for ${so.customerName}`,
        }
      );
      notify('info', `Sales Order ${so.soNumber} cancelled.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Cancellation failed.');
    }
  };

  const handleCompleteDelivery = async (del: Delivery) => {
    try {
      await updateEntity(
        'deliveries',
        del.id,
        { status: 'Completed' },
        actor,
        {
          module: 'Sales & Distribution',
          action: 'COMPLETE_DELIVERY',
          entityType: 'Delivery',
          summary: `Marked delivery challan ${del.deliveryNo} (${del.soNumber}) as Completed`,
        }
      );
      notify('success', `Delivery ${del.deliveryNo} marked Completed.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Delivery update failed.');
    }
  };

  const openNewCustomer = () => {
    setEditingCustomer(null);
    setCustForm({
      name: '',
      customerType: 'Distributor',
      gstin: '',
      contactPerson: '',
      phone: '',
      email: '',
      city: 'Raipur',
      state: 'Chhattisgarh',
      creditLimitInr: 1500000,
      paymentTerms: 'Net 21 Days',
      status: 'Active',
    });
    setCustModal(true);
  };

  const openEditCustomer = (c: Customer) => {
    setEditingCustomer(c);
    setCustForm({
      name: c.name,
      customerType: c.customerType,
      gstin: c.gstin,
      contactPerson: c.contactPerson,
      phone: c.phone,
      email: c.email,
      city: c.city,
      state: c.state,
      creditLimitInr: c.creditLimitInr,
      paymentTerms: c.paymentTerms,
      status: c.status,
    });
    setCustModal(true);
  };

  const handleSaveCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!custForm.name.trim()) return;
    setSubmitting(true);
    try {
      if (editingCustomer) {
        await updateEntity(
          'customers',
          editingCustomer.id,
          {
            name: custForm.name.trim(),
            customerType: custForm.customerType,
            gstin: custForm.gstin.trim() || editingCustomer.gstin,
            contactPerson: custForm.contactPerson.trim() || 'Procurement Desk',
            phone: custForm.phone.trim() || '+91 98261 11223',
            email: custForm.email.trim() || 'orders@partner.in',
            city: custForm.city.trim(),
            state: custForm.state.trim(),
            creditLimitInr: Number(custForm.creditLimitInr),
            paymentTerms: custForm.paymentTerms,
            status: custForm.status,
          },
          actor,
          {
            module: 'Sales & Distribution',
            action: 'UPDATE_CUSTOMER',
            entityType: 'Customer',
            summary: `Updated customer ${editingCustomer.customerCode} — ${custForm.name.trim()}`,
          }
        );
        notify('success', `Customer ${editingCustomer.customerCode} updated.`);
      } else {
        const customerCode = `CUST-${Math.floor(100 + Math.random() * 899)}`;
        await createEntity<Customer>(
          'customers',
          {
            id: generateDocId('CUS'),
            customerCode,
            name: custForm.name.trim(),
            customerType: custForm.customerType,
            gstin: custForm.gstin.trim() || '22AABCA1234F1Z5',
            contactPerson: custForm.contactPerson.trim() || 'Procurement Desk',
            phone: custForm.phone.trim() || '+91 98261 11223',
            email: custForm.email.trim() || 'orders@partner.in',
            city: custForm.city.trim(),
            state: custForm.state.trim(),
            creditLimitInr: Number(custForm.creditLimitInr),
            outstandingBalanceInr: 0,
            paymentTerms: custForm.paymentTerms,
            status: 'Active',
          },
          actor,
          {
            module: 'Sales & Distribution',
            action: 'CREATE_CUSTOMER',
            entityType: 'Customer',
            summary: `Registered ${customerCode} — ${custForm.name.trim()} (${custForm.city})`,
          }
        );
        notify('success', `Customer ${customerCode} registered.`);
      }
      setCustModal(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Customer save failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const soColumns: ColumnDef<SalesOrder>[] = [
    {
      key: 'so',
      header: 'Sales Order',
      sortValue: (s) => s.soNumber,
      render: (s) => (
        <div>
          <p className="font-mono font-semibold text-[#0A6ED1] dark:text-[#4DB1FF]">
            {s.soNumber}
          </p>
          <p className="text-[11px] text-slate-500">
            {s.orderDate} · Due {s.deliveryDate}
          </p>
        </div>
      ),
    },
    {
      key: 'cust',
      header: 'Customer / Commodity',
      sortValue: (s) => s.customerName,
      render: (s) => (
        <div>
          <p className="font-medium">{s.customerName}</p>
          <p className="text-[11px] text-slate-500">
            {formatNumber(s.quantity)} {s.unit} · {s.materialName}
          </p>
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'Order Value (incl. GST)',
      align: 'right',
      sortValue: (s) => s.totalAmountInr,
      render: (s) => (
        <div className="text-right font-mono">
          <p className="font-semibold">{formatInr(s.totalAmountInr)}</p>
          <p className="text-[10px] text-slate-500">
            Disc {s.discountPercent}% · GST {s.gstPercent}%
          </p>
        </div>
      ),
    },
    {
      key: 'credit',
      header: 'Credit Check',
      render: (s) => (
        <span
          className={`text-xs font-medium ${
            s.creditCheckPassed ? 'text-emerald-600' : 'text-amber-600'
          }`}
        >
          {s.creditCheckPassed ? 'Passed' : 'Limit Review'}
        </span>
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
      header: 'Fulfilment',
      align: 'right',
      render: (s) => (
        <div className="inline-flex items-center gap-1.5">
          {s.status === 'Pending' && canApprove && (
            <button
              type="button"
              onClick={() => handleApproveSo(s)}
              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium bg-sky-600 hover:bg-sky-700 text-white rounded"
            >
              <Check className="w-3 h-3" /> Approve
            </button>
          )}
          {!s.stockDispatched && s.status === 'Approved' && canWrite && (
            <button
              type="button"
              onClick={() => handleDispatchSo(s)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-[#0A6ED1] hover:bg-[#085CAF] text-white rounded"
            >
              <Send className="w-3 h-3" /> Dispatch & Invoice
            </button>
          )}
          {!s.stockDispatched &&
            (s.status === 'Pending' || s.status === 'Approved') &&
            canWrite && (
              <button
                type="button"
                onClick={() => handleCancelSo(s)}
                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium border border-red-300 text-red-600 hover:bg-red-50 dark:border-red-900 dark:hover:bg-red-950/40 rounded"
              >
                <XCircle className="w-3 h-3" /> Cancel
              </button>
            )}
          {s.stockDispatched && (
            <span className="text-[11px] text-emerald-600 font-medium">Invoiced</span>
          )}
        </div>
      ),
    },
  ];

  const custColumns: ColumnDef<Customer>[] = [
    {
      key: 'code',
      header: 'Customer',
      sortValue: (c) => c.name,
      render: (c) => (
        <div>
          <p className="font-semibold text-[#1D2D3E] dark:text-slate-100">{c.name}</p>
          <p className="text-[11px] font-mono text-slate-500">
            {c.customerCode} · {c.customerType} · {c.gstin}
          </p>
        </div>
      ),
    },
    {
      key: 'loc',
      header: 'City / State',
      sortValue: (c) => c.city,
      render: (c) => (
        <span>
          {c.city}, {c.state}
        </span>
      ),
    },
    {
      key: 'credit',
      header: 'Credit Limit',
      align: 'right',
      sortValue: (c) => c.creditLimitInr,
      render: (c) => <span className="font-mono">{formatInr(c.creditLimitInr)}</span>,
    },
    {
      key: 'ar',
      header: 'Outstanding AR',
      align: 'right',
      sortValue: (c) => c.outstandingBalanceInr,
      render: (c) => (
        <span
          className={`font-mono font-semibold ${
            c.outstandingBalanceInr > c.creditLimitInr * 0.85 ? 'text-amber-600' : ''
          }`}
        >
          {formatInr(c.outstandingBalanceInr)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (c) => <StatusBadge status={c.status} />,
    },
    ...(canWrite
      ? [
          {
            key: 'actions',
            header: 'Edit',
            align: 'right' as const,
            render: (c: Customer) => (
              <button
                type="button"
                onClick={() => openEditCustomer(c)}
                className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded border border-[#D9E0E6] dark:border-[#223244] hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Edit3 className="w-3 h-3" /> Edit
              </button>
            ),
          },
        ]
      : []),
  ];

  const delColumns: ColumnDef<Delivery>[] = [
    {
      key: 'del',
      header: 'Delivery Challan',
      sortValue: (d) => d.deliveryNo,
      render: (d) => (
        <div>
          <p className="font-mono font-semibold text-[#0A6ED1]">{d.deliveryNo}</p>
          <p className="text-[11px] text-slate-500">Ref: {d.soNumber}</p>
        </div>
      ),
    },
    {
      key: 'cust',
      header: 'Customer & Item',
      sortValue: (d) => d.customerName,
      render: (d) => (
        <div>
          <p className="font-medium">{d.customerName}</p>
          <p className="text-[11px] text-slate-500">{d.materialName}</p>
        </div>
      ),
    },
    {
      key: 'batch',
      header: 'FEFO Batch',
      render: (d) => <span className="font-mono text-xs">{d.batchNumber}</span>,
    },
    {
      key: 'qty',
      header: 'Dispatched Qty',
      align: 'right',
      render: (d) => (
        <span className="font-mono font-semibold">
          {formatNumber(d.dispatchedQty)} {d.unit}
        </span>
      ),
    },
    {
      key: 'date',
      header: 'Dispatch Date',
      render: (d) => <span className="font-mono text-xs">{d.dispatchDate}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (d) => <StatusBadge status={d.status} />,
    },
    ...(canWrite
      ? [
          {
            key: 'actions',
            header: 'Action',
            align: 'right' as const,
            render: (d: Delivery) =>
              d.status === 'Pending' || d.status === 'In Transit' ? (
                <button
                  type="button"
                  onClick={() => handleCompleteDelivery(d)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-emerald-600 hover:bg-emerald-700 text-white rounded"
                >
                  <CheckCircle2 className="w-3 h-3" /> Mark Completed
                </button>
              ) : (
                <span className="text-[11px] text-slate-400">Closed</span>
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
            Sales, Distribution & Order Fulfilment (AG11)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Dealer/distributor management, credit checks, GST sales orders, FEFO goods issue, and automated AR invoicing.
          </p>
        </div>
        {canWrite && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openNewCustomer}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded border border-[#D9E0E6] dark:border-[#223244] bg-white dark:bg-[#131D2B] hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Users className="w-3.5 h-3.5" /> Add Customer
            </button>
            <button
              type="button"
              onClick={() => {
                const mat = data.materials[0];
                setSoForm({
                  customerId: data.customers[0]?.id || '',
                  materialId: mat?.id || '',
                  warehouseId: data.warehouses[0]?.id || '',
                  quantity: 50,
                  unitPriceInr: mat ? Math.round(mat.standardPriceInr * 1.18) : 3200,
                  discountPercent: 2,
                  deliveryDate: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
                });
                setSoModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#0A6ED1] hover:bg-[#085CAF] text-white rounded"
            >
              <Plus className="w-3.5 h-3.5" /> New Sales Order
            </button>
          </div>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Total Sales Book</p>
          <p className="text-xl font-bold font-mono tabular-nums mt-1">
            {formatInrCompact(stats.totalSales)}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">{data.salesOrders.length} orders</p>
        </div>
        <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Order Fulfilment Rate</p>
          <p className="text-xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
            {stats.fulfilmentRate}%
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">{stats.pendingDispatch} awaiting dispatch</p>
        </div>
        <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Customer Receivables (AR)</p>
          <p className="text-xl font-bold font-mono tabular-nums text-[#0A6ED1] dark:text-[#4DB1FF] mt-1">
            {formatInrCompact(stats.totalAr)}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">{data.customers.length} active buyers</p>
        </div>
        <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Completed Deliveries</p>
          <p className="text-xl font-bold font-mono tabular-nums mt-1">{data.deliveries.length}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">FEFO batch tracked</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-[#D9E0E6] dark:border-[#223244]">
        {[
          { id: 'orders' as const, label: `Sales Orders (${data.salesOrders.length})` },
          { id: 'customers' as const, label: `Customers & Credit (${data.customers.length})` },
          { id: 'deliveries' as const, label: `Deliveries & Goods Issue (${data.deliveries.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 text-xs font-medium border-b-2 ${
              tab === t.id
                ? 'border-[#0A6ED1] text-[#0A6ED1] dark:text-[#4DB1FF]'
                : 'border-transparent text-slate-500'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'orders' && (
        <DataTable
          data={data.salesOrders}
          columns={soColumns}
          searchPlaceholder="Search SO number, customer, commodity..."
          searchKeys={(s) => `${s.soNumber} ${s.customerName} ${s.materialName}`}
          statusFilterKey={(s) => s.status}
          statusOptions={['Pending', 'Approved', 'Completed', 'Delayed', 'Cancelled']}
        />
      )}

      {tab === 'customers' && (
        <DataTable
          data={data.customers}
          columns={custColumns}
          searchPlaceholder="Search customer code, name, city, GSTIN..."
          searchKeys={(c) => `${c.customerCode} ${c.name} ${c.city} ${c.gstin}`}
        />
      )}

      {tab === 'deliveries' && (
        <DataTable
          data={data.deliveries}
          columns={delColumns}
          searchPlaceholder="Search delivery challan, SO, customer, batch..."
          searchKeys={(d) => `${d.deliveryNo} ${d.soNumber} ${d.customerName} ${d.batchNumber}`}
          statusFilterKey={(d) => d.status}
          statusOptions={['Pending', 'In Transit', 'Completed', 'Delayed']}
        />
      )}

      {/* New Sales Order Modal */}
      <Modal
        open={soModal}
        onClose={() => setSoModal(false)}
        title="Create Sales Order"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleCreateSo} className="space-y-3 text-xs">
          <div>
            <label className="block font-medium mb-1">Customer / Buyer *</label>
            <select
              required
              value={soForm.customerId}
              onChange={(e) => setSoForm((f) => ({ ...f, customerId: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            >
              {data.customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.city}) — Credit Avail: {formatInr(c.creditLimitInr - c.outstandingBalanceInr)}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">Product / Commodity *</label>
              <select
                required
                value={soForm.materialId}
                onChange={(e) => {
                  const mat = data.materials.find((m) => m.id === e.target.value);
                  setSoForm((f) => ({
                    ...f,
                    materialId: e.target.value,
                    unitPriceInr: mat ? Math.round(mat.standardPriceInr * 1.18) : f.unitPriceInr,
                  }));
                }}
                className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
              >
                {data.materials.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.unit})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Dispatch Warehouse *</label>
              <select
                required
                value={soForm.warehouseId}
                onChange={(e) => setSoForm((f) => ({ ...f, warehouseId: e.target.value }))}
                className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
              >
                {data.warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block font-medium mb-1">Quantity</label>
              <input
                type="number"
                min="1"
                required
                value={soForm.quantity}
                onChange={(e) => setSoForm((f) => ({ ...f, quantity: Number(e.target.value) }))}
                className="w-full px-2.5 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Unit Price (INR)</label>
              <input
                type="number"
                min="1"
                required
                value={soForm.unitPriceInr}
                onChange={(e) => setSoForm((f) => ({ ...f, unitPriceInr: Number(e.target.value) }))}
                className="w-full px-2.5 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Discount %</label>
              <input
                type="number"
                min="0"
                max="30"
                step="0.5"
                value={soForm.discountPercent}
                onChange={(e) =>
                  setSoForm((f) => ({ ...f, discountPercent: Number(e.target.value) }))
                }
                className="w-full px-2.5 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block font-medium mb-1">Requested Delivery Date *</label>
            <input
              type="date"
              required
              value={soForm.deliveryDate}
              onChange={(e) => setSoForm((f) => ({ ...f, deliveryDate: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>

          <div className="p-3 rounded bg-[#F5F6F7] dark:bg-[#0F1722] border border-[#D9E0E6] dark:border-[#223244] space-y-1">
            <div className="flex justify-between">
              <span>GST ({soPreview.gstPct}%):</span>
              <span className="font-mono">{formatInr(soPreview.gstAmt)}</span>
            </div>
            <div className="flex justify-between font-bold text-sm">
              <span>Total Order Value:</span>
              <span className="font-mono text-[#0A6ED1]">{formatInr(soPreview.total)}</span>
            </div>
            <div className="flex justify-between pt-1 text-[11px]">
              <span>
                Credit Check:{' '}
                <strong className={soPreview.creditOk ? 'text-emerald-600' : 'text-amber-600'}>
                  {soPreview.creditOk ? 'PASS' : 'EXCEEDS LIMIT'}
                </strong>
              </span>
              <span>
                Depot Stock:{' '}
                <strong className={soPreview.stockOk ? 'text-emerald-600' : 'text-amber-600'}>
                  {soPreview.inv ? `${formatNumber(soPreview.inv.availableStock)} avail` : 'No stock at depot'}
                </strong>
              </span>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSoModal(false)}
              className="px-4 py-2 rounded border border-[#D9E0E6] dark:border-[#223244]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#0A6ED1] hover:bg-[#085CAF] text-white font-medium disabled:opacity-50"
            >
              <Truck className="w-3.5 h-3.5" />
              {submitting ? 'Creating...' : 'Create Sales Order'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Add / Edit Customer Modal */}
      <Modal
        open={custModal}
        onClose={() => setCustModal(false)}
        title={
          editingCustomer
            ? `Edit Customer — ${editingCustomer.customerCode}`
            : 'Register Customer / Institutional Buyer'
        }
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSaveCustomer} className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="md:col-span-2">
            <label className="block font-medium mb-1">Company / Firm Name *</label>
            <input
              type="text"
              required
              value={custForm.name}
              onChange={(e) => setCustForm((f) => ({ ...f, name: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Buyer Type</label>
            <select
              value={custForm.customerType}
              onChange={(e) =>
                setCustForm((f) => ({
                  ...f,
                  customerType: e.target.value as Customer['customerType'],
                }))
              }
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            >
              <option>Distributor</option>
              <option>Dealer</option>
              <option>Wholesaler</option>
              <option>Retail Chain</option>
              <option>Processor</option>
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">GSTIN</label>
            <input
              type="text"
              value={custForm.gstin}
              onChange={(e) => setCustForm((f) => ({ ...f, gstin: e.target.value }))}
              placeholder="22AABCA1234F1Z5"
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Contact Person</label>
            <input
              type="text"
              placeholder="e.g., Ramesh Agarwal"
              value={custForm.contactPerson}
              onChange={(e) => setCustForm((f) => ({ ...f, contactPerson: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Phone</label>
            <input
              type="text"
              placeholder="+91 98261 11223"
              value={custForm.phone}
              onChange={(e) => setCustForm((f) => ({ ...f, phone: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block font-medium mb-1">Email</label>
            <input
              type="email"
              placeholder="orders@partner.in"
              value={custForm.email}
              onChange={(e) => setCustForm((f) => ({ ...f, email: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">City *</label>
            <input
              type="text"
              required
              value={custForm.city}
              onChange={(e) => setCustForm((f) => ({ ...f, city: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">State *</label>
            <input
              type="text"
              required
              value={custForm.state}
              onChange={(e) => setCustForm((f) => ({ ...f, state: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Credit Limit (INR)</label>
            <input
              type="number"
              min="50000"
              step="10000"
              value={custForm.creditLimitInr}
              onChange={(e) =>
                setCustForm((f) => ({ ...f, creditLimitInr: Number(e.target.value) }))
              }
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Payment Terms</label>
            <input
              type="text"
              value={custForm.paymentTerms}
              onChange={(e) => setCustForm((f) => ({ ...f, paymentTerms: e.target.value }))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            />
          </div>
          {editingCustomer && (
            <div className="md:col-span-2">
              <label className="block font-medium mb-1">Account Status</label>
              <select
                value={custForm.status}
                onChange={(e) =>
                  setCustForm((f) => ({ ...f, status: e.target.value as Customer['status'] }))
                }
                className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
              >
                <option value="Active">Active</option>
                <option value="Blocked">Blocked</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          )}
          <div className="md:col-span-2 flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCustModal(false)}
              className="px-4 py-2 rounded border border-[#D9E0E6] dark:border-[#223244]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded bg-[#0A6ED1] hover:bg-[#085CAF] text-white font-medium disabled:opacity-50"
            >
              {submitting ? 'Saving...' : editingCustomer ? 'Update Customer' : 'Save Customer'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
