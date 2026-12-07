import React, { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CheckCircle2, Edit3, Plus, TrendingDown, TrendingUp, XCircle } from 'lucide-react';
import { canRoleWrite } from '../../config/roles';
import { useErp } from '../../context/ErpContext';
import { createEntity, updateEntity } from '../../services/erpService';
import { Commodity, CommodityContract } from '../../types/erp';
import { daysUntil, formatInr } from '../../utils/formatters';
import { ColumnDef, DataTable } from '../common/DataTable';
import { Modal } from '../common/Modal';
import { StatusBadge } from '../common/StatusBadge';

export const CommodityTradingView: React.FC = () => {
  const { data, activeRole, actor, notify } = useErp();
  const canWrite = canRoleWrite(activeRole, 'AG06');

  const [tab, setTab] = useState<'prices' | 'contracts'>('prices');
  const [priceModal, setPriceModal] = useState<Commodity | null>(null);
  const [mandiPrice, setMandiPrice] = useState(0);
  const [marketPrice, setMarketPrice] = useState(0);
  const [priceLabel, setPriceLabel] = useState('Manual / Simulated Demo Reference');

  const [commodityModal, setCommodityModal] = useState(false);
  const [commodityForm, setCommodityForm] = useState({
    name: '',
    category: 'Food Grains',
    grade: 'Grade A',
    moistureSpecMax: 12,
    foreignMatterMax: 1,
    mspInrPerQtl: 2300,
    mandiPriceInrPerQtl: 2400,
    marketPriceInrPerQtl: 2550,
    priceSourceLabel: 'Manual / Simulated Demo Reference',
  });

  const [contractModal, setContractModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [contractForm, setContractForm] = useState({
    contractType: 'Purchase Contract' as CommodityContract['contractType'],
    commodityId: '',
    counterpartyName: '',
    quantityQtl: 250,
    contractPricePerQtl: 2600,
    expiryDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
  });

  const openPriceEdit = (c: Commodity) => {
    setPriceModal(c);
    setMandiPrice(c.mandiPriceInrPerQtl);
    setMarketPrice(c.marketPriceInrPerQtl);
    setPriceLabel('Manually Entered Demo Price');
  };

  const handleSavePrice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!priceModal) return;
    setSubmitting(true);
    try {
      await updateEntity(
        'commodities',
        priceModal.id,
        {
          previousPriceInrPerQtl: priceModal.marketPriceInrPerQtl,
          mandiPriceInrPerQtl: Number(mandiPrice),
          marketPriceInrPerQtl: Number(marketPrice),
          priceSourceLabel: priceLabel,
        },
        actor,
        {
          module: 'Commodity Trading',
          action: 'UPDATE_PRICE',
          entityType: 'Commodity',
          summary: `Updated manual price for ${priceModal.name}: Mandi ₹${mandiPrice}/QTL, Market ₹${marketPrice}/QTL`,
        }
      );
      notify('success', `Updated prices for ${priceModal.name}.`);
      setPriceModal(null);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to update price.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateContract = async (e: React.FormEvent) => {
    e.preventDefault();
    const cmd = data.commodities.find((c) => c.id === contractForm.commodityId);
    if (!cmd) return;
    setSubmitting(true);
    try {
      const qty = Number(contractForm.quantityQtl);
      const cPrice = Number(contractForm.contractPricePerQtl);
      const marginInr =
        contractForm.contractType === 'Purchase Contract'
          ? (cmd.marketPriceInrPerQtl - cPrice) * qty
          : (cPrice - cmd.marketPriceInrPerQtl) * qty;
      const contractNo = `CTR-2026-${501 + data.commodityContracts.length + Math.floor(Math.random() * 50)}`;

      await createEntity<CommodityContract>(
        'commodity_contracts',
        {
          id: `CNT-${Date.now().toString(36).toUpperCase()}`,
          contractNo,
          contractType: contractForm.contractType,
          commodityId: cmd.id,
          commodityName: cmd.name,
          counterpartyName: contractForm.counterpartyName,
          quantityQtl: qty,
          contractPricePerQtl: cPrice,
          marketPriceAtSign: cmd.marketPriceInrPerQtl,
          expiryDate: contractForm.expiryDate,
          marginInr: Math.round(marginInr),
          status: 'Active',
        },
        actor,
        {
          module: 'Commodity Trading',
          action: 'CREATE_CONTRACT',
          entityType: 'CommodityContract',
          summary: `Signed ${contractForm.contractType} ${contractNo} for ${qty} QTL ${cmd.name}`,
        }
      );
      notify('success', `Commodity contract ${contractNo} created.`);
      setContractModal(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to create contract.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleContractStatus = async (c: CommodityContract, status: 'Completed' | 'Cancelled') => {
    try {
      await updateEntity(
        'commodity_contracts',
        c.id,
        { status },
        actor,
        {
          module: 'Commodity Trading',
          action: status === 'Completed' ? 'SETTLE_CONTRACT' : 'CANCEL_CONTRACT',
          entityType: 'CommodityContract',
          summary: `${status} contract ${c.contractNo} (${c.commodityName})`,
        }
      );
      notify('success', `Contract ${c.contractNo} marked ${status.toLowerCase()}.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to update contract.');
    }
  };

  const handleCreateCommodity = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const commodityCode = `CMD-${101 + data.commodities.length + Math.floor(Math.random() * 50)}`;
      await createEntity<Commodity>(
        'commodities',
        {
          id: `CMD-${Date.now().toString(36).toUpperCase()}`,
          commodityCode,
          name: commodityForm.name,
          category: commodityForm.category,
          grade: commodityForm.grade,
          moistureSpecMax: Number(commodityForm.moistureSpecMax),
          foreignMatterMax: Number(commodityForm.foreignMatterMax),
          mspInrPerQtl: Number(commodityForm.mspInrPerQtl),
          mandiPriceInrPerQtl: Number(commodityForm.mandiPriceInrPerQtl),
          marketPriceInrPerQtl: Number(commodityForm.marketPriceInrPerQtl),
          previousPriceInrPerQtl: Number(commodityForm.marketPriceInrPerQtl),
          priceSourceLabel: commodityForm.priceSourceLabel,
          unit: 'QTL',
          status: 'Active',
        },
        actor,
        {
          module: 'Commodity Trading',
          action: 'CREATE_COMMODITY',
          entityType: 'Commodity',
          summary: `Added commodity ${commodityCode} (${commodityForm.name})`,
        }
      );
      notify('success', `Commodity ${commodityForm.name} added.`);
      setCommodityModal(false);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to add commodity.');
    } finally {
      setSubmitting(false);
    }
  };

  const chartData = useMemo(
    () =>
      data.commodities.map((c) => ({
        name: c.name.split(' ')[0],
        msp: c.mspInrPerQtl,
        mandi: c.mandiPriceInrPerQtl,
        market: c.marketPriceInrPerQtl,
      })),
    [data.commodities]
  );

  const commodityColumns: ColumnDef<Commodity>[] = [
    { key: 'code', header: 'Code', render: (c) => <span className="font-mono font-medium text-[#0A6ED1]">{c.commodityCode}</span> },
    {
      key: 'name',
      header: 'Commodity & Quality Spec',
      sortValue: (c) => c.name,
      render: (c) => (
        <div>
          <p className="font-medium text-slate-800 dark:text-slate-100">{c.name}</p>
          <p className="text-[11px] text-slate-500">{c.category} · {c.grade} · Max Moist {c.moistureSpecMax}%</p>
        </div>
      ),
    },
    { key: 'msp', header: 'MSP Ref (₹/QTL)', align: 'right', render: (c) => <span className="font-mono">{formatInr(c.mspInrPerQtl)}</span> },
    { key: 'mandi', header: 'Mandi Price', align: 'right', render: (c) => <span className="font-mono">{formatInr(c.mandiPriceInrPerQtl)}</span> },
    {
      key: 'mkt',
      header: 'Market Price (Manual/Sim)',
      align: 'right',
      sortValue: (c) => c.marketPriceInrPerQtl,
      render: (c) => {
        const diff = c.marketPriceInrPerQtl - c.previousPriceInrPerQtl;
        const pct = c.previousPriceInrPerQtl > 0 ? ((diff / c.previousPriceInrPerQtl) * 100).toFixed(1) : '0.0';
        return (
          <div>
            <p className="font-mono font-semibold">{formatInr(c.marketPriceInrPerQtl)}</p>
            <p className={`text-[11px] font-mono inline-flex items-center gap-0.5 ${diff >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
              {diff >= 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
              {diff >= 0 ? `+${pct}%` : `${pct}%`}
            </p>
          </div>
        );
      },
    },
    { key: 'src', header: 'Price Source Label', render: (c) => <span className="text-[11px] text-slate-500">{c.priceSourceLabel}</span> },
    {
      key: 'act',
      header: 'Action',
      align: 'right',
      render: (c) =>
        canWrite ? (
          <button
            type="button"
            onClick={() => openPriceEdit(c)}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] border border-[#D9E0E6] dark:border-[#223244] rounded hover:bg-slate-100 dark:hover:bg-[#1B283A]"
          >
            <Edit3 className="w-3 h-3" /> Update Price
          </button>
        ) : null,
    },
  ];

  const contractColumns: ColumnDef<CommodityContract>[] = [
    { key: 'no', header: 'Contract No', render: (c) => <span className="font-mono font-medium text-[#0A6ED1]">{c.contractNo}</span> },
    { key: 'type', header: 'Type & Commodity', render: (c) => <div><p className="font-medium">{c.commodityName}</p><p className="text-[11px] text-slate-500">{c.contractType} · {c.counterpartyName}</p></div> },
    { key: 'qty', header: 'Qty (QTL)', align: 'right', render: (c) => <span className="font-mono">{c.quantityQtl} QTL</span> },
    { key: 'price', header: 'Contract Price', align: 'right', render: (c) => <span className="font-mono">{formatInr(c.contractPricePerQtl)}/QTL</span> },
    { key: 'margin', header: 'Trading Margin', align: 'right', sortValue: (c) => c.marginInr, render: (c) => <span className={`font-mono font-semibold ${c.marginInr >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>{formatInr(c.marginInr)}</span> },
    {
      key: 'exp',
      header: 'Expiry',
      render: (c) => {
        const d = daysUntil(c.expiryDate);
        return (
          <div>
            <p className="font-mono">{c.expiryDate}</p>
            {c.status === 'Active' && d <= 10 && <p className="text-[11px] text-amber-600 font-medium">Expires in {d}d</p>}
          </div>
        );
      },
    },
    { key: 'st', header: 'Status', render: (c) => <StatusBadge status={c.status} /> },
    {
      key: 'act',
      header: 'Actions',
      align: 'right',
      render: (c) =>
        canWrite && (c.status === 'Active' || c.status === 'Pending') ? (
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleContractStatus(c, 'Completed')}
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] bg-emerald-600 text-white rounded hover:bg-emerald-700"
            >
              <CheckCircle2 className="w-3 h-3" /> Settle
            </button>
            <button
              type="button"
              onClick={() => void handleContractStatus(c, 'Cancelled')}
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] border border-red-200 dark:border-red-900/60 text-red-600 rounded hover:bg-red-50 dark:hover:bg-red-950/30"
              title="Cancel Contract"
            >
              <XCircle className="w-3 h-3" />
            </button>
          </div>
        ) : (
          <span className="text-[11px] text-slate-400">Closed</span>
        ),
    },
  ];

  const totalMargin = data.commodityContracts.reduce((s, c) => s + c.marginInr, 0);

  return (
    <div className="space-y-5">
      <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 rounded text-xs text-amber-800 dark:text-amber-300">
        Notice: Commodity mandi and market prices shown below are manually entered / simulated demonstration references for trading evaluation, not live exchange feeds.
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-4">
          <h2 className="text-sm font-semibold mb-1">MSP vs. Mandi vs. Demo Market Price (₹/QTL)</h2>
          <p className="text-xs text-slate-500 mb-3">Manual / Simulated price comparison across tracked commodities</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" opacity={0.4} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val) => formatInr(Number(val))} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="msp" name="MSP Ref" fill="#64748B" />
                <Bar dataKey="mandi" name="Mandi Price" fill="#0A6ED1" />
                <Bar dataKey="market" name="Market Price (Demo)" fill="#107E3E" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-4 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-semibold mb-3">Trading Desk Summary</h2>
            <div className="space-y-3 text-xs">
              <div className="flex justify-between py-2 border-b border-[#EAEEF2] dark:border-[#1E2B3B]">
                <span className="text-slate-500">Tracked Commodities</span>
                <span className="font-mono font-semibold">{data.commodities.length}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-[#EAEEF2] dark:border-[#1E2B3B]">
                <span className="text-slate-500">Active Contracts</span>
                <span className="font-mono font-semibold">{data.commodityContracts.filter((c) => c.status === 'Active').length}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-[#EAEEF2] dark:border-[#1E2B3B]">
                <span className="text-slate-500">Expiring Within 10 Days</span>
                <span className="font-mono font-semibold text-amber-600">
                  {data.commodityContracts.filter((c) => c.status === 'Active' && daysUntil(c.expiryDate) <= 10).length}
                </span>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-slate-500">Net Contract Margin</span>
                <span className="font-mono font-semibold text-emerald-600">{formatInr(totalMargin)}</span>
              </div>
            </div>
          </div>
          {canWrite && (
            <button
              type="button"
              onClick={() => {
                setContractForm({
                  contractType: 'Purchase Contract',
                  commodityId: data.commodities[0]?.id || '',
                  counterpartyName: data.suppliers[0]?.name || '',
                  quantityQtl: 250,
                  contractPricePerQtl: data.commodities[0]?.marketPriceInrPerQtl || 2600,
                  expiryDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
                });
                setContractModal(true);
              }}
              className="w-full mt-4 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#0A6ED1] text-white rounded hover:bg-[#085CAF]"
            >
              <Plus className="w-3.5 h-3.5" /> New Forward Contract
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 w-fit bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md">
          <button type="button" onClick={() => setTab('prices')} className={`px-3.5 py-1.5 text-xs font-medium rounded ${tab === 'prices' ? 'bg-[#0A6ED1] text-white' : 'text-slate-600 dark:text-slate-300'}`}>
            Commodity Master &amp; Prices
          </button>
          <button type="button" onClick={() => setTab('contracts')} className={`px-3.5 py-1.5 text-xs font-medium rounded ${tab === 'contracts' ? 'bg-[#0A6ED1] text-white' : 'text-slate-600 dark:text-slate-300'}`}>
            Trading Contracts ({data.commodityContracts.length})
          </button>
        </div>

        {canWrite && tab === 'prices' && (
          <button
            type="button"
            onClick={() => {
              setCommodityForm({
                name: '',
                category: 'Food Grains',
                grade: 'Grade A',
                moistureSpecMax: 12,
                foreignMatterMax: 1,
                mspInrPerQtl: 2300,
                mandiPriceInrPerQtl: 2400,
                marketPriceInrPerQtl: 2550,
                priceSourceLabel: 'Manual / Simulated Demo Reference',
              });
              setCommodityModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#0A6ED1] text-white rounded hover:bg-[#085CAF]"
          >
            <Plus className="w-3.5 h-3.5" /> Add Commodity
          </button>
        )}
      </div>

      {tab === 'prices' ? (
        <DataTable
          data={data.commodities}
          columns={commodityColumns}
          searchPlaceholder="Search commodity name, category, grade..."
          searchKeys={(c) => `${c.commodityCode} ${c.name} ${c.category} ${c.grade}`}
        />
      ) : (
        <DataTable
          data={data.commodityContracts}
          columns={contractColumns}
          searchPlaceholder="Search contract no, commodity, counterparty..."
          searchKeys={(c) => `${c.contractNo} ${c.commodityName} ${c.counterpartyName}`}
          statusFilterKey={(c) => c.status}
          statusOptions={['Active', 'Completed', 'Pending', 'Cancelled']}
        />
      )}

      {/* Manual Price Update Modal */}
      <Modal
        open={Boolean(priceModal)}
        onClose={() => setPriceModal(null)}
        title={`Update Demo Market Price · ${priceModal?.name}`}
        subtitle="Manually entered prices are explicitly labeled as demonstration / manual values."
        maxWidth="max-w-md"
      >
        <form onSubmit={(e) => void handleSavePrice(e)} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-medium mb-1">Mandi Reference Price (₹/QTL)</label>
            <input type="number" min="1" required value={mandiPrice} onChange={(e) => setMandiPrice(Number(e.target.value))} className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]" />
          </div>
          <div>
            <label className="block font-medium mb-1">Market Benchmark Price (₹/QTL)</label>
            <input type="number" min="1" required value={marketPrice} onChange={(e) => setMarketPrice(Number(e.target.value))} className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]" />
          </div>
          <div>
            <label className="block font-medium mb-1">Source Label</label>
            <input required value={priceLabel} onChange={(e) => setPriceLabel(e.target.value)} className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPriceModal(null)} className="px-4 py-2 rounded border border-[#D9E0E6] dark:border-[#223244]">Cancel</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 rounded bg-[#0A6ED1] text-white font-medium">Update Price</button>
          </div>
        </form>
      </Modal>

      {/* New Contract Modal */}
      <Modal open={contractModal} onClose={() => setContractModal(false)} title="Create Commodity Trading Contract">
        <form onSubmit={(e) => void handleCreateContract(e)} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
          <div>
            <label className="block font-medium mb-1">Contract Type</label>
            <select value={contractForm.contractType} onChange={(e) => setContractForm({ ...contractForm, contractType: e.target.value as CommodityContract['contractType'] })} className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]">
              <option value="Purchase Contract">Purchase Contract</option>
              <option value="Sales Contract">Sales Contract</option>
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Commodity *</label>
            <select
              required
              value={contractForm.commodityId}
              onChange={(e) => {
                const cmd = data.commodities.find((c) => c.id === e.target.value);
                setContractForm({
                  ...contractForm,
                  commodityId: e.target.value,
                  contractPricePerQtl: cmd?.marketPriceInrPerQtl || contractForm.contractPricePerQtl,
                });
              }}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            >
              {data.commodities.map((c) => (
                <option key={c.id} value={c.id}>{c.name} (Mkt {formatInr(c.marketPriceInrPerQtl)})</option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Buyer / Seller Counterparty *</label>
            <input required value={contractForm.counterpartyName} onChange={(e) => setContractForm({ ...contractForm, counterpartyName: e.target.value })} className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]" />
          </div>
          <div>
            <label className="block font-medium mb-1">Quantity (QTL) *</label>
            <input type="number" min="1" required value={contractForm.quantityQtl} onChange={(e) => setContractForm({ ...contractForm, quantityQtl: Number(e.target.value) })} className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]" />
          </div>
          <div>
            <label className="block font-medium mb-1">Contract Price (₹/QTL) *</label>
            <input type="number" min="1" required value={contractForm.contractPricePerQtl} onChange={(e) => setContractForm({ ...contractForm, contractPricePerQtl: Number(e.target.value) })} className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]" />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Contract Expiry Date *</label>
            <input type="date" required value={contractForm.expiryDate} onChange={(e) => setContractForm({ ...contractForm, expiryDate: e.target.value })} className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]" />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setContractModal(false)} className="px-4 py-2 rounded border border-[#D9E0E6] dark:border-[#223244]">Cancel</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 rounded bg-[#0A6ED1] text-white font-medium">Create Contract</button>
          </div>
        </form>
      </Modal>

      {/* Add Commodity Modal */}
      <Modal open={commodityModal} onClose={() => setCommodityModal(false)} title="Add Commodity Master Record">
        <form onSubmit={(e) => void handleCreateCommodity(e)} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
          <div>
            <label className="block font-medium mb-1">Commodity Name *</label>
            <input required value={commodityForm.name} onChange={(e) => setCommodityForm({ ...commodityForm, name: e.target.value })} placeholder="e.g. Tur Dal (Pigeon Pea)" className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]" />
          </div>
          <div>
            <label className="block font-medium mb-1">Category</label>
            <select value={commodityForm.category} onChange={(e) => setCommodityForm({ ...commodityForm, category: e.target.value })} className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]">
              <option>Food Grains</option>
              <option>Pulses &amp; Lentils</option>
              <option>Oilseeds</option>
              <option>Spices</option>
              <option>Cash Crops</option>
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Grade Spec</label>
            <input required value={commodityForm.grade} onChange={(e) => setCommodityForm({ ...commodityForm, grade: e.target.value })} className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]" />
          </div>
          <div>
            <label className="block font-medium mb-1">Max Moisture (%) &amp; FM (%)</label>
            <div className="grid grid-cols-2 gap-2">
              <input type="number" step="0.1" min="0" value={commodityForm.moistureSpecMax} onChange={(e) => setCommodityForm({ ...commodityForm, moistureSpecMax: Number(e.target.value) })} className="w-full px-2.5 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]" />
              <input type="number" step="0.1" min="0" value={commodityForm.foreignMatterMax} onChange={(e) => setCommodityForm({ ...commodityForm, foreignMatterMax: Number(e.target.value) })} className="w-full px-2.5 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]" />
            </div>
          </div>
          <div>
            <label className="block font-medium mb-1">MSP Reference (₹/QTL)</label>
            <input type="number" min="1" required value={commodityForm.mspInrPerQtl} onChange={(e) => setCommodityForm({ ...commodityForm, mspInrPerQtl: Number(e.target.value) })} className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]" />
          </div>
          <div>
            <label className="block font-medium mb-1">Mandi Price (₹/QTL)</label>
            <input type="number" min="1" required value={commodityForm.mandiPriceInrPerQtl} onChange={(e) => setCommodityForm({ ...commodityForm, mandiPriceInrPerQtl: Number(e.target.value) })} className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]" />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Market Price (₹/QTL)</label>
            <input type="number" min="1" required value={commodityForm.marketPriceInrPerQtl} onChange={(e) => setCommodityForm({ ...commodityForm, marketPriceInrPerQtl: Number(e.target.value) })} className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]" />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCommodityModal(false)} className="px-4 py-2 rounded border border-[#D9E0E6] dark:border-[#223244]">Cancel</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 rounded bg-[#0A6ED1] text-white font-medium">Add Commodity</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
