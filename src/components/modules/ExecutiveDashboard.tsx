import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Calendar, Filter, RefreshCw } from 'lucide-react';
import { MODULE_SHORTCUTS } from '../../config/roles';
import { useErp } from '../../context/ErpContext';
import { formatInr, formatInrCompact, formatNumber } from '../../utils/formatters';

export const ExecutiveDashboard: React.FC = () => {
  const { data, navigateTo, reseedDemoData, seeding, activeRole } = useErp();
  const [dateRange, setDateRange] = useState<'30d' | '90d' | 'all'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'analytics' | 'launchpad'>('analytics');

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    data.purchaseOrders.forEach((p) => set.add(p.category));
    return Array.from(set);
  }, [data.purchaseOrders]);

  const dateCutoff = useMemo(() => {
    if (dateRange === 'all') return '';
    const days = dateRange === '30d' ? 30 : 90;
    return new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
  }, [dateRange]);

  const filteredPOs = useMemo(
    () =>
      data.purchaseOrders.filter((p) => {
        if (dateCutoff && p.orderDate < dateCutoff) return false;
        if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
        return p.status !== 'Cancelled' && p.status !== 'Rejected';
      }),
    [data.purchaseOrders, dateCutoff, categoryFilter]
  );

  const filteredSOs = useMemo(
    () =>
      data.salesOrders.filter((s) => {
        if (dateCutoff && s.orderDate < dateCutoff) return false;
        return s.status !== 'Cancelled';
      }),
    [data.salesOrders, dateCutoff]
  );

  const metrics = useMemo(() => {
    const totalProcurementValue = filteredPOs.reduce((sum, p) => sum + p.totalAmountInr, 0);
    const totalInventoryValue = data.inventory.reduce((sum, i) => sum + i.valuationInr, 0);
    const totalFarmers = data.farmers.length;
    const activeSuppliers = data.suppliers.filter((s) => s.status === 'Approved').length;
    const totalWarehouses = data.warehouses.length;
    const totalCommodities = data.commodities.length;

    const totalProductionQty = data.productionOrders.reduce(
      (sum, o) => sum + (o.actualOutputQty || o.plannedQty),
      0
    );
    const salesRevenue = filteredSOs.reduce((sum, s) => sum + s.totalAmountInr, 0);
    const pendingPOs = data.purchaseOrders.filter((p) => {
      if (p.status !== 'Pending') return false;
      if (dateCutoff && p.orderDate < dateCutoff) return false;
      if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
      return true;
    }).length;

    const outstandingPayments = data.invoices.reduce(
      (sum, inv) => sum + Math.max(0, inv.totalAmountInr - inv.paidAmountInr),
      0
    );

    const avgTurnover =
      data.inventory.length > 0
        ? data.inventory.reduce((sum, i) => sum + i.turnoverRatio, 0) / data.inventory.length
        : 0;

    const completedSOs = filteredSOs.filter((s) => s.status === 'Completed').length;
    const fulfilmentRate =
      filteredSOs.length > 0 ? (completedSOs / filteredSOs.length) * 100 : 0;

    return {
      totalProcurementValue,
      totalInventoryValue,
      totalFarmers,
      activeSuppliers,
      totalWarehouses,
      totalCommodities,
      totalProductionQty,
      salesRevenue,
      pendingPOs,
      outstandingPayments,
      avgTurnover,
      fulfilmentRate,
    };
  }, [filteredPOs, filteredSOs, data.inventory, data.farmers, data.suppliers, data.warehouses, data.commodities, data.productionOrders, data.purchaseOrders, data.invoices, dateCutoff, categoryFilter]);

  // Commodity-wise Procurement Bar Chart
  const commodityProcurementData = useMemo(() => {
    const map = new Map<string, number>();
    filteredPOs.forEach((po) => {
      map.set(po.category, (map.get(po.category) || 0) + po.totalAmountInr);
    });
    return Array.from(map.entries())
      .map(([category, amount]) => ({
        category,
        amountLakhs: Number((amount / 100000).toFixed(2)),
      }))
      .sort((a, b) => b.amountLakhs - a.amountLakhs)
      .slice(0, 7);
  }, [filteredPOs]);

  // Monthly Revenue vs Procurement Trend aggregated from actual order dates (YYYY-MM)
  const monthlyTrendData = useMemo(() => {
    const bucketMap = new Map<string, { revenue: number; procurement: number }>();
    filteredSOs.forEach((so) => {
      const ym = (so.orderDate || '').slice(0, 7);
      if (!ym) return;
      const cur = bucketMap.get(ym) || { revenue: 0, procurement: 0 };
      cur.revenue += so.totalAmountInr;
      bucketMap.set(ym, cur);
    });
    filteredPOs.forEach((po) => {
      const ym = (po.orderDate || '').slice(0, 7);
      if (!ym) return;
      const cur = bucketMap.get(ym) || { revenue: 0, procurement: 0 };
      cur.procurement += po.totalAmountInr;
      bucketMap.set(ym, cur);
    });

    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return Array.from(bucketMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-8)
      .map(([ym, vals]) => {
        const [yr, mo] = ym.split('-');
        const mIdx = Number(mo) - 1;
        const label = mIdx >= 0 && mIdx < 12 ? `${monthNames[mIdx]} '${yr.slice(-2)}` : ym;
        return {
          month: label,
          revenueLakhs: Number((vals.revenue / 100000).toFixed(2)),
          procurementLakhs: Number((vals.procurement / 100000).toFixed(2)),
        };
      });
  }, [filteredSOs, filteredPOs]);

  // Warehouse Utilisation
  const warehouseUtilData = useMemo(
    () =>
      data.warehouses.map((w) => ({
        name: w.warehouseCode,
        fullName: w.name,
        utilisation: Number(((w.occupiedCapacityMt / Math.max(1, w.totalCapacityMt)) * 100).toFixed(1)),
        occupied: w.occupiedCapacityMt,
        capacity: w.totalCapacityMt,
      })),
    [data.warehouses]
  );

  // Inventory Ageing Buckets
  const ageingData = useMemo(() => {
    const buckets = [
      { range: '0-30 Days', count: 0, qty: 0 },
      { range: '31-60 Days', count: 0, qty: 0 },
      { range: '61-90 Days', count: 0, qty: 0 },
      { range: '90+ Days', count: 0, qty: 0 },
    ];
    const now = Date.now();
    data.inventoryBatches.forEach((b) => {
      const ageDays = Math.max(
        0,
        Math.floor((now - new Date(b.receivedDate).getTime()) / 86400000)
      );
      const idx = ageDays <= 30 ? 0 : ageDays <= 60 ? 1 : ageDays <= 90 ? 2 : 3;
      buckets[idx].count += 1;
      buckets[idx].qty += Math.round(b.quantity);
    });
    return buckets;
  }, [data.inventoryBatches]);

  // Forecast preview from latest saved forecast
  const forecastPreview = useMemo(() => {
    const primary = data.forecasts[0];
    if (!primary) return [];
    const histTail = primary.historicalSeries.slice(-4).map((val, i) => ({
      period: `M-${4 - i}`,
      actual: val,
      forecast: null as number | null,
    }));
    const fcTail = primary.forecastSeries.map((val, i) => ({
      period: `F+${i + 1}`,
      actual: null as number | null,
      forecast: val,
    }));
    return [...histTail, ...fcTail];
  }, [data.forecasts]);

  const tileCounts: Record<string, string> = {
    AG01: `${data.farmers.length} Farmers`,
    AG02: `${data.farms.length} Farms`,
    AG03: `${data.cropCycles.length} Cycles`,
    AG04: `${data.purchaseRequisitions.length} PRs`,
    AG05: `${data.purchaseOrders.length} POs`,
    AG06: `${data.commodities.length} Commodities`,
    AG07: `${data.inventory.length} Stock Lines`,
    AG08: `${data.warehouses.length} Facilities`,
    AG09: `${data.qualityInspections.length} Inspections`,
    AG10: `${data.productionOrders.length} Orders`,
    AG11: `${data.salesOrders.length} Sales Orders`,
    AG12: `${data.shipments.length} Shipments`,
    AG13: `${data.invoices.length} Invoices`,
    AG14: `${data.forecasts.length} Models`,
    AG15: `${data.suppliers.length} Vendors`,
    AG16: '15 Reports',
    AG17: `${data.auditLogs.length} Audit Logs`,
  };

  return (
    <div className="space-y-6">
      {/* Toolbar & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md px-4 py-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#0F1722] rounded border border-[#D9E0E6] dark:border-[#223244]">
          <button
            type="button"
            onClick={() => setViewMode('analytics')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              viewMode === 'analytics'
                ? 'bg-white dark:bg-[#0A6ED1] text-[#0A6ED1] dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Executive Analytics
          </button>
          <button
            type="button"
            onClick={() => setViewMode('launchpad')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              viewMode === 'launchpad'
                ? 'bg-white dark:bg-[#0A6ED1] text-[#0A6ED1] dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Fiori Application Launchpad
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 text-xs">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as '30d' | '90d' | 'all')}
              className="px-2.5 py-1.5 text-xs bg-[#F8FAFC] dark:bg-[#0F1722] border border-[#D9E0E6] dark:border-[#223244] rounded"
            >
              <option value="all">All Periods</option>
              <option value="90d">Last 90 Days</option>
              <option value="30d">Last 30 Days</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-[#F8FAFC] dark:bg-[#0F1722] border border-[#D9E0E6] dark:border-[#223244] rounded"
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c === 'All' ? 'All Categories' : c}
                </option>
              ))}
            </select>
          </div>

          {activeRole === 'System Administrator' && (
            <button
              type="button"
              disabled={seeding}
              onClick={() => void reseedDemoData()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#D9E0E6] dark:border-[#223244] rounded hover:bg-slate-50 dark:hover:bg-[#1B283A] disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${seeding ? 'animate-spin' : ''}`} />
              <span>{seeding ? 'Syncing...' : 'Reset Demo Data'}</span>
            </button>
          )}
        </div>
      </div>

      {viewMode === 'launchpad' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {MODULE_SHORTCUTS.filter((m) => m.code !== 'AG00').map((tile) => (
            <button
              key={tile.code}
              type="button"
              onClick={() => navigateTo(tile.code)}
              className="text-left p-4 bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md hover:border-[#0A6ED1] dark:hover:border-[#4DB1FF] transition-colors flex flex-col justify-between min-h-[136px]"
            >
              <div>
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
                  <span className="font-mono font-semibold text-[#0A6ED1] dark:text-[#4DB1FF]">
                    {tile.code}
                  </span>
                  <span>{tile.group}</span>
                </div>
                <h3 className="text-sm font-semibold text-[#1D2D3E] dark:text-white">
                  {tile.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                  {tile.description}
                </p>
              </div>
              <div className="mt-4 pt-2.5 border-t border-[#EAEEF2] dark:border-[#1E2B3B] flex items-center justify-between text-xs">
                <span className="font-mono font-medium text-slate-700 dark:text-slate-200">
                  {tileCounts[tile.code] || 'Active'}
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-[#0A6ED1] dark:text-[#4DB1FF]" />
              </div>
            </button>
          ))}
        </div>
      ) : (
        <>
          {/* 12 Live KPI Summary Grid */}
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5">
            {[
              { label: 'Procurement Value', val: formatInrCompact(metrics.totalProcurementValue), sub: `${filteredPOs.length} Active POs`, code: 'AG05' as const },
              { label: 'Inventory Valuation', val: formatInrCompact(metrics.totalInventoryValue), sub: `${data.inventory.length} Stock Lines`, code: 'AG07' as const },
              { label: 'Registered Farmers', val: formatNumber(metrics.totalFarmers), sub: `${data.farms.length} Mapped Farms`, code: 'AG01' as const },
              { label: 'Active Suppliers', val: formatNumber(metrics.activeSuppliers), sub: `${data.suppliers.length} Total Vendors`, code: 'AG15' as const },
              { label: 'Warehouses & Silos', val: formatNumber(metrics.totalWarehouses), sub: `${data.storageBins.length} Storage Bins`, code: 'AG08' as const },
              { label: 'Commodities Tracked', val: formatNumber(metrics.totalCommodities), sub: `${data.commodityContracts.length} Contracts`, code: 'AG06' as const },
              { label: 'Production Quantity', val: `${formatNumber(metrics.totalProductionQty)} QTL`, sub: `${data.productionOrders.length} Plant Orders`, code: 'AG10' as const },
              { label: 'Sales Revenue', val: formatInrCompact(metrics.salesRevenue), sub: `${filteredSOs.length} Sales Orders`, code: 'AG11' as const },
              { label: 'Pending PO Approvals', val: formatNumber(metrics.pendingPOs), sub: 'Requires Sign-Off', code: 'AG05' as const },
              { label: 'Outstanding AP/AR', val: formatInrCompact(metrics.outstandingPayments), sub: `${data.invoices.length} Invoices`, code: 'AG13' as const },
              { label: 'Inventory Turnover', val: `${metrics.avgTurnover.toFixed(2)}x`, sub: 'Annualized Avg', code: 'AG07' as const },
              { label: 'Order Fulfilment Rate', val: `${metrics.fulfilmentRate.toFixed(1)}%`, sub: 'Dispatched / Total SO', code: 'AG11' as const },
            ].map((kpi) => (
              <button
                key={kpi.label}
                type="button"
                onClick={() => navigateTo(kpi.code)}
                className="text-left p-3.5 bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md hover:border-[#0A6ED1] dark:hover:border-[#4DB1FF] transition-colors"
              >
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  {kpi.label}
                </p>
                <p className="text-lg font-semibold font-mono tabular-nums text-[#1D2D3E] dark:text-white mt-1 truncate">
                  {kpi.val}
                </p>
                <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 truncate">
                  {kpi.sub}
                </p>
              </button>
            ))}
          </div>

          {/* Primary Analytics Row */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            {/* Monthly Revenue & Procurement Trend */}
            <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-sm font-semibold">Monthly Revenue vs. Procurement Spend</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Values in ₹ Lakhs · Calculated from Sales &amp; Purchase Orders
                  </p>
                </div>
                <span className="text-xs font-mono text-[#0A6ED1] dark:text-[#4DB1FF]">INR (₹ L)</span>
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={monthlyTrendData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" opacity={0.4} />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(val) => `₹${Number(val)} L`} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Area
                      type="monotone"
                      dataKey="revenueLakhs"
                      name="Sales Revenue (₹L)"
                      stroke="#0A6ED1"
                      fill="#0A6ED1"
                      fillOpacity={0.18}
                    />
                    <Area
                      type="monotone"
                      dataKey="procurementLakhs"
                      name="Procurement Cost (₹L)"
                      stroke="#107E3E"
                      fill="#107E3E"
                      fillOpacity={0.14}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Commodity-Wise Procurement Analysis */}
            <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-sm font-semibold">Commodity-Wise Procurement Analysis</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Procurement spend by agricultural category (₹ Lakhs)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigateTo('AG05')}
                  className="text-xs text-[#0A6ED1] dark:text-[#4DB1FF] hover:underline"
                >
                  Open POs
                </button>
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={commodityProcurementData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" opacity={0.4} />
                    <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(val) => `₹${Number(val)} L`} />
                    <Bar dataKey="amountLakhs" name="Spend (₹L)" fill="#0A6ED1" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Secondary Analytics Row: Warehouse Utilisation, Inventory Ageing, Demand Forecast */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Warehouse Utilisation */}
            <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-sm font-semibold">Warehouse Capacity Utilisation</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Occupied / Total Storage Capacity (%)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigateTo('AG08')}
                  className="text-xs text-[#0A6ED1] dark:text-[#4DB1FF] hover:underline"
                >
                  WMS
                </button>
              </div>
              <div className="space-y-3.5">
                {warehouseUtilData.map((w) => (
                  <div key={w.name}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium truncate max-w-[180px]" title={w.fullName}>
                        {w.fullName}
                      </span>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {w.utilisation}% ({formatNumber(w.occupied)}/{formatNumber(w.capacity)} MT)
                      </span>
                    </div>
                    <div className="h-2 bg-slate-100 dark:bg-[#0F1722] rounded overflow-hidden">
                      <div
                        className={`h-full rounded ${
                          w.utilisation > 90
                            ? 'bg-red-600'
                            : w.utilisation > 75
                            ? 'bg-amber-500'
                            : 'bg-[#0A6ED1]'
                        }`}
                        style={{ width: `${Math.min(100, w.utilisation)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Inventory Ageing Analysis */}
            <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-sm font-semibold">Inventory Ageing Analysis</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Batch distribution by storage duration
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigateTo('AG07')}
                  className="text-xs text-[#0A6ED1] dark:text-[#4DB1FF] hover:underline"
                >
                  Batches
                </button>
              </div>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={ageingData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" opacity={0.4} />
                    <XAxis dataKey="range" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Batch Lots" radius={[3, 3, 0, 0]}>
                      {ageingData.map((_, i) => (
                        <Cell
                          key={i}
                          fill={['#0A6ED1', '#107E3E', '#D97706', '#DC2626'][i]}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Demand Forecast Preview */}
            <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-sm font-semibold">Sales &amp; Demand Forecast</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {data.forecasts[0]?.materialName || 'Swarna Rice'} · Actual vs Forecast
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigateTo('AG14')}
                  className="text-xs text-[#0A6ED1] dark:text-[#4DB1FF] hover:underline"
                >
                  Models
                </button>
              </div>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={forecastPreview}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" opacity={0.4} />
                    <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="actual" name="Actual Demand" fill="#0A6ED1" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="forecast" name="Forecasted" fill="#D97706" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Quick Financial Reconciliation Strip */}
          <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-6 text-xs">
              <div>
                <span className="text-slate-500 dark:text-slate-400">Total Billed Receivables: </span>
                <span className="font-mono font-semibold tabular-nums">
                  {formatInr(
                    data.invoices
                      .filter((i) => i.invoiceType === 'Sales Invoice')
                      .reduce((s, i) => s + i.totalAmountInr, 0)
                  )}
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">Total Billed Payables: </span>
                <span className="font-mono font-semibold tabular-nums">
                  {formatInr(
                    data.invoices
                      .filter((i) => i.invoiceType === 'Purchase Invoice')
                      .reduce((s, i) => s + i.totalAmountInr, 0)
                  )}
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">Approved Operating Expenses: </span>
                <span className="font-mono font-semibold tabular-nums">
                  {formatInr(
                    data.expenses
                      .filter((e) => e.status === 'Approved')
                      .reduce((s, e) => s + e.amountInr, 0)
                  )}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigateTo('AG16')}
              className="text-xs font-medium text-[#0A6ED1] dark:text-[#4DB1FF] hover:underline"
            >
              Export Executive Reports (PDF / Excel / CSV) →
            </button>
          </div>
        </>
      )}
    </div>
  );
};
