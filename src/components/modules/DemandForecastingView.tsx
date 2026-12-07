import React, { useEffect, useMemo, useState } from 'react';
import { Calculator, Save, TrendingUp } from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { canRoleWrite } from '../../config/roles';
import { useErp } from '../../context/ErpContext';
import { calculateForecastMetrics, createEntity } from '../../services/erpService';
import { Forecast } from '../../types/erp';
import { formatNumber, generateDocId, todayIso } from '../../utils/formatters';
import { ColumnDef, DataTable } from '../common/DataTable';

export const DemandForecastingView: React.FC = () => {
  const { data, activeRole, actor, notify } = useErp();
  const canWrite = canRoleWrite(activeRole, 'AG14');

  const [materialId, setMaterialId] = useState<string>(data.materials[0]?.id || '');
  const [method, setMethod] = useState<Forecast['method']>('Seasonal Index');
  const [horizonMonths, setHorizonMonths] = useState<number>(6);
  const [alpha, setAlpha] = useState<number>(0.35);
  const [orderingCostInr, setOrderingCostInr] = useState<number>(4500);
  const [holdingCostInr, setHoldingCostInr] = useState<number>(120);
  const [leadTimeDays, setLeadTimeDays] = useState<number>(7);
  const [historicalInput, setHistoricalInput] = useState<string>(
    '420, 460, 510, 495, 530, 580, 540, 610, 650, 620, 675, 710'
  );
  const [saving, setSaving] = useState(false);

  const selectedMaterial = useMemo(
    () => data.materials.find((m) => m.id === materialId) || data.materials[0],
    [data.materials, materialId]
  );

  useEffect(() => {
    if (!materialId && data.materials.length > 0) {
      setMaterialId(data.materials[0].id);
    }
  }, [materialId, data.materials]);

  const historicalSeries = useMemo(() => {
    const parsed = historicalInput
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => !Number.isNaN(n) && n >= 0);
    const base = parsed.length > 0 ? parsed : [420, 460, 510, 495, 530, 580];
    return base.slice(-36);
  }, [historicalInput]);

  const metrics = useMemo(
    () =>
      calculateForecastMetrics({
        historicalSeries,
        method,
        horizonMonths,
        alpha,
        orderingCostInr,
        holdingCostPerUnitInr: holdingCostInr,
        leadTimeDays,
      }),
    [historicalSeries, method, horizonMonths, alpha, orderingCostInr, holdingCostInr, leadTimeDays]
  );

  const chartData = useMemo(() => {
    const rows: Array<{ period: string; actual: number | null; forecast: number | null }> = [];
    historicalSeries.forEach((val, idx) => {
      rows.push({
        period: `M-${historicalSeries.length - idx}`,
        actual: val,
        forecast: idx === historicalSeries.length - 1 ? val : null,
      });
    });
    metrics.forecastSeries.forEach((val, idx) => {
      rows.push({
        period: `F+${idx + 1}`,
        actual: null,
        forecast: val,
      });
    });
    return rows;
  }, [historicalSeries, metrics.forecastSeries]);

  const boundedHorizon = Math.min(36, Math.max(1, Math.round(Number(horizonMonths) || 6)));

  const handleSaveForecast = async () => {
    if (!selectedMaterial) return;
    setSaving(true);
    try {
      const forecastCode = `FC-${Math.floor(1000 + Math.random() * 8999)}`;
      await createEntity<Forecast>(
        'forecasts',
        {
          id: generateDocId('FC'),
          forecastCode,
          materialId: selectedMaterial.id,
          materialName: selectedMaterial.name,
          method,
          horizonMonths: boundedHorizon,
          alpha,
          historicalSeries: historicalSeries.slice(-36),
          forecastSeries: metrics.forecastSeries.slice(0, 36),
          eoq: metrics.eoq,
          reorderPoint: metrics.reorderPoint,
          safetyStock: metrics.safetyStock,
          mapePercent: metrics.mapePercent,
          generatedDate: todayIso(),
        },
        actor,
        {
          module: 'Demand Forecasting',
          action: 'SAVE_FORECAST',
          entityType: 'Forecast',
          summary: `Generated ${method} forecast (${forecastCode}) for ${selectedMaterial.name}. EOQ: ${metrics.eoq}, MAPE: ${metrics.mapePercent}%`,
        }
      );
      notify('success', `Forecast snapshot ${forecastCode} saved.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save forecast.');
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<Forecast>[] = [
    {
      key: 'code',
      header: 'Forecast Run',
      sortValue: (f) => f.forecastCode,
      render: (f) => (
        <div>
          <p className="font-mono font-semibold text-[#0A6ED1] dark:text-[#4DB1FF]">
            {f.forecastCode}
          </p>
          <p className="text-[11px] text-slate-500">{f.generatedDate}</p>
        </div>
      ),
    },
    {
      key: 'mat',
      header: 'Material & Algorithm',
      sortValue: (f) => f.materialName,
      render: (f) => (
        <div>
          <p className="font-medium">{f.materialName}</p>
          <p className="text-[11px] text-slate-500">
            {f.method} ({f.horizonMonths}M horizon)
          </p>
        </div>
      ),
    },
    {
      key: 'eoq',
      header: 'EOQ',
      align: 'right',
      sortValue: (f) => f.eoq,
      render: (f) => <span className="font-mono font-semibold">{formatNumber(f.eoq)}</span>,
    },
    {
      key: 'rop',
      header: 'Reorder Pt / Safety',
      align: 'right',
      render: (f) => (
        <span className="font-mono text-xs">
          {formatNumber(f.reorderPoint)} / {formatNumber(f.safetyStock)}
        </span>
      ),
    },
    {
      key: 'mape',
      header: 'MAPE %',
      align: 'right',
      sortValue: (f) => f.mapePercent,
      render: (f) => <span className="font-mono text-emerald-600">{f.mapePercent}%</span>,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-[#1D2D3E] dark:text-white">
            Demand Forecasting, EOQ & Inventory Planning (AG14)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Interactive statistical demand workbench: Moving Average, Weighted MA, Exponential Smoothing, Seasonal Index, EOQ & Safety Stock.
          </p>
        </div>
        {canWrite && (
          <button
            type="button"
            disabled={saving || !selectedMaterial}
            onClick={handleSaveForecast}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#0A6ED1] hover:bg-[#085CAF] text-white rounded disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Save Forecast Snapshot'}
          </button>
        )}
      </div>

      {/* Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-4 space-y-3 text-xs">
          <div className="flex items-center gap-2 font-bold text-sm text-[#1D2D3E] dark:text-white">
            <Calculator className="w-4 h-4 text-[#0A6ED1]" /> Model Parameters
          </div>
          <div>
            <label className="block font-medium mb-1">Target Commodity / Material</label>
            <select
              value={selectedMaterial?.id || ''}
              onChange={(e) => setMaterialId(e.target.value)}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
            >
              {data.materials.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.unit})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-medium mb-1">Forecasting Model</label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as Forecast['method'])}
                className="w-full px-2.5 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
              >
                <option value="Seasonal Index">Seasonal Index</option>
                <option value="Moving Average">Moving Average</option>
                <option value="Weighted Moving Average">Weighted Moving Average</option>
                <option value="Exponential Smoothing">Exponential Smoothing</option>
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Horizon (Months)</label>
              <input
                type="number"
                min="1"
                max="36"
                value={horizonMonths}
                onChange={(e) => setHorizonMonths(Number(e.target.value))}
                className="w-full px-2.5 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block font-medium mb-1">Alpha (α)</label>
              <input
                type="number"
                min="0.05"
                max="0.95"
                step="0.05"
                value={alpha}
                onChange={(e) => setAlpha(Number(e.target.value))}
                className="w-full px-2 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Order Cost (₹)</label>
              <input
                type="number"
                min="100"
                value={orderingCostInr}
                onChange={(e) => setOrderingCostInr(Number(e.target.value))}
                className="w-full px-2 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Hold Cost (₹/u)</label>
              <input
                type="number"
                min="1"
                value={holdingCostInr}
                onChange={(e) => setHoldingCostInr(Number(e.target.value))}
                className="w-full px-2 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
              />
            </div>
          </div>
          <div>
            <label className="block font-medium mb-1">Supplier Lead Time (Days)</label>
            <input
              type="number"
              min="1"
              max="60"
              value={leadTimeDays}
              onChange={(e) => setLeadTimeDays(Number(e.target.value))}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">
              Historical Monthly Demand Series (comma-separated {selectedMaterial?.unit || 'Units'})
            </label>
            <textarea
              rows={2}
              value={historicalInput}
              onChange={(e) => setHistoricalInput(e.target.value)}
              className="w-full px-3 py-2 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722] font-mono"
            />
          </div>
        </div>

        {/* Chart & KPIs */}
        <div className="lg:col-span-2 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-3">
              <p className="text-[11px] text-slate-500">Optimal EOQ</p>
              <p className="text-lg font-bold font-mono text-[#0A6ED1] dark:text-[#4DB1FF]">
                {formatNumber(metrics.eoq)} {selectedMaterial?.unit || ''}
              </p>
            </div>
            <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-3">
              <p className="text-[11px] text-slate-500">Reorder Point (ROP)</p>
              <p className="text-lg font-bold font-mono">
                {formatNumber(metrics.reorderPoint)} {selectedMaterial?.unit || ''}
              </p>
            </div>
            <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-3">
              <p className="text-[11px] text-slate-500">Safety Stock (95% SL)</p>
              <p className="text-lg font-bold font-mono text-amber-600">
                {formatNumber(metrics.safetyStock)} {selectedMaterial?.unit || ''}
              </p>
            </div>
            <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-3">
              <p className="text-[11px] text-slate-500">Backtest MAPE</p>
              <p className="text-lg font-bold font-mono text-emerald-600">
                {metrics.mapePercent}%
              </p>
            </div>
          </div>

          <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#0A6ED1]" />
                <h3 className="text-sm font-bold text-[#1D2D3E] dark:text-white">
                  Historical Actuals vs Forecasted Demand ({method})
                </h3>
              </div>
              <span className="text-[11px] text-slate-500">
                Solid Blue = Historical Actuals · Dashed Emerald = Forecast
              </span>
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line
                    type="monotone"
                    dataKey="actual"
                    name="Historical Actual Demand"
                    stroke="#0A6ED1"
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                    connectNulls={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="forecast"
                    name="Projected Forecast Demand"
                    stroke="#107E3E"
                    strokeWidth={2.5}
                    strokeDasharray="6 4"
                    dot={{ r: 3 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>

      {/* Saved Forecasts */}
      <div>
        <h2 className="text-sm font-bold text-[#1D2D3E] dark:text-white mb-2">
          Saved Demand Forecast Runs ({data.forecasts.length})
        </h2>
        <DataTable
          data={data.forecasts}
          columns={columns}
          searchPlaceholder="Search forecast code, material, method..."
          searchKeys={(f) => `${f.forecastCode} ${f.materialName} ${f.method}`}
          pageSize={6}
        />
      </div>
    </div>
  );
};
