import React, { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, FileText, HardDriveDownload } from 'lucide-react';
import { useErp } from '../../context/ErpContext';
import {
  exportJsonBackup,
  exportRowsToCsv,
  exportRowsToExcel,
  exportRowsToPdf,
  formatInr,
  formatNumber,
  todayIso,
} from '../../utils/formatters';

type ReportId =
  | 'farmer_master'
  | 'crop_production'
  | 'procurement'
  | 'purchase_orders'
  | 'supplier_perf'
  | 'commodity_trading'
  | 'inventory_val'
  | 'stock_ageing'
  | 'warehouse_util'
  | 'quality_insp'
  | 'production_eff'
  | 'sales_dist'
  | 'logistics_freight'
  | 'finance_pnl'
  | 'demand_forecast';

const REPORT_CATALOG: Array<{ id: ReportId; title: string; category: string }> = [
  { id: 'farmer_master', title: '1. Farmer Master & KYC Report', category: 'Agronomy' },
  { id: 'crop_production', title: '2. Crop Production & Yield Variance Report', category: 'Agronomy' },
  { id: 'procurement', title: '3. Agricultural Procurement (PR & GRN) Report', category: 'Procurement' },
  { id: 'purchase_orders', title: '4. Purchase Orders & GST Summary', category: 'Procurement' },
  { id: 'supplier_perf', title: '5. Supplier Scorecard & Risk Report', category: 'Procurement' },
  { id: 'commodity_trading', title: '6. Commodity Trading & Contract Margin Report', category: 'Trading' },
  { id: 'inventory_val', title: '7. Inventory Valuation & Balance Report', category: 'Inventory' },
  { id: 'stock_ageing', title: '8. Stock Ageing & Batch Expiry Report', category: 'Inventory' },
  { id: 'warehouse_util', title: '9. Warehouse Capacity & Telemetry Report', category: 'Warehouse' },
  { id: 'quality_insp', title: '10. Quality Assurance & Lab Assay Report', category: 'Quality' },
  { id: 'production_eff', title: '11. Food Processing Yield & Wastage Report', category: 'Production' },
  { id: 'sales_dist', title: '12. Sales & Customer Distribution Report', category: 'Sales' },
  { id: 'logistics_freight', title: '13. Logistics, E-Way Bill & Freight Report', category: 'Logistics' },
  { id: 'finance_pnl', title: '14. Financial Invoices, P&L & Cash Ledger', category: 'Finance' },
  { id: 'demand_forecast', title: '15. Demand Forecasting & EOQ Plan Report', category: 'Analytics' },
];

export const ReportsAnalyticsView: React.FC = () => {
  const { data, notify } = useErp();
  const [selectedReport, setSelectedReport] = useState<ReportId>('inventory_val');
  const [searchFilter, setSearchFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('2025-01-01');
  const [dateTo, setDateTo] = useState('2027-12-31');

  const reportPayload = useMemo(() => {
    let headers: string[] = [];
    let rows: Array<Array<string | number | boolean>> = [];

    switch (selectedReport) {
      case 'farmer_master':
        headers = ['Code', 'Farmer Name', 'Village / District', 'State', 'Total Acres', 'Current Crop', 'KYC', 'Score'];
        rows = data.farmers.map((f) => [
          f.farmerCode,
          f.fullName,
          `${f.village}, ${f.district}`,
          f.state,
          f.totalLandAcres,
          f.currentCrop,
          f.kycStatus,
          f.performanceScore,
        ]);
        break;
      case 'crop_production':
        headers = ['Cycle', 'Crop', 'Season', 'Farm', 'Area (Ha)', 'Planned (QTL)', 'Actual (QTL)', 'Variance', 'Status'];
        rows = data.cropCycles
          .filter((c) => c.sowingDate >= dateFrom && c.sowingDate <= dateTo)
          .map((c) => [
            c.cycleCode,
            `${c.cropName} (${c.variety})`,
            c.season,
            c.farmName,
            c.cultivatedAreaHa,
            c.plannedProductionQtl,
            c.actualProductionQtl,
            Number((c.actualProductionQtl - c.plannedProductionQtl).toFixed(2)),
            c.status,
          ]);
        break;
      case 'procurement':
        headers = ['GRN No', 'PO No', 'Supplier', 'Material', 'Qty', 'Batch', 'Received Date', 'QMS Status'];
        rows = data.goodsReceipts
          .filter((g) => g.receivedDate >= dateFrom && g.receivedDate <= dateTo)
          .map((g) => [
            g.grnNumber,
            g.poNumber,
            g.supplierName,
            g.materialName,
            `${g.receivedQty} ${g.unit}`,
            g.batchNumber,
            g.receivedDate,
            g.qualityStatus,
          ]);
        break;
      case 'purchase_orders':
        headers = ['PO Number', 'Source', 'Vendor / Farmer', 'Material', 'Qty', 'Total INR', 'Order Date', 'Status'];
        rows = data.purchaseOrders
          .filter((p) => p.orderDate >= dateFrom && p.orderDate <= dateTo)
          .map((p) => [
            p.poNumber,
            p.sourceType,
            p.supplierName,
            p.materialName,
            `${p.quantity} ${p.unit}`,
            p.totalAmountInr,
            p.orderDate,
            p.status,
          ]);
        break;
      case 'supplier_perf':
        headers = ['Code', 'Supplier', 'Category', 'City', 'Quality', 'Delivery', 'Pricing', 'Overall', 'Risk'];
        rows = data.suppliers.map((s) => [
          s.supplierCode,
          s.name,
          s.category,
          s.city,
          s.qualityRating,
          s.deliveryScore,
          s.pricingScore,
          s.overallScore,
          s.riskLevel,
        ]);
        break;
      case 'commodity_trading':
        headers = ['Contract No', 'Type', 'Commodity', 'Counterparty', 'Qty (QTL)', 'Contract ₹/QTL', 'Margin INR', 'Expiry'];
        rows = data.commodityContracts
          .filter((c) => c.expiryDate >= dateFrom && c.expiryDate <= dateTo)
          .map((c) => [
            c.contractNo,
            c.contractType,
            c.commodityName,
            c.counterpartyName,
            c.quantityQtl,
            c.contractPricePerQtl,
            c.marginInr,
            c.expiryDate,
          ]);
        break;
      case 'inventory_val':
        headers = ['SKU', 'Material', 'Warehouse', 'Available', 'Unit', 'Unit Cost ₹', 'Valuation INR', 'ABC/FSN'];
        rows = data.inventory.map((i) => [
          i.materialCode,
          i.materialName,
          i.warehouseName,
          i.availableStock,
          i.unit,
          i.unitCostInr,
          i.valuationInr,
          `${i.abcClass}/${i.fsnClass}`,
        ]);
        break;
      case 'stock_ageing':
        headers = ['Batch No', 'Material', 'Warehouse', 'Bin', 'Qty', 'Received', 'Expiry', 'Status'];
        rows = data.inventoryBatches
          .filter((b) => b.receivedDate >= dateFrom && b.receivedDate <= dateTo)
          .map((b) => [
            b.batchNumber,
            b.materialName,
            b.warehouseName,
            b.binCode,
            `${b.quantity} ${b.unit}`,
            b.receivedDate,
            b.expiryDate,
            b.status,
          ]);
        break;
      case 'warehouse_util':
        headers = ['Code', 'Warehouse', 'Type', 'City', 'Total MT', 'Occupied MT', 'Util %', 'Temp °C', 'Status'];
        rows = data.warehouses.map((w) => [
          w.warehouseCode,
          w.name,
          w.storageType,
          w.city,
          w.totalCapacityMt,
          w.occupiedCapacityMt,
          w.totalCapacityMt > 0 ? Number(((w.occupiedCapacityMt / w.totalCapacityMt) * 100).toFixed(1)) : 0,
          w.temperatureC,
          w.status,
        ]);
        break;
      case 'quality_insp':
        headers = ['Inspection No', 'Source', 'Batch', 'Material', 'Moisture %', 'FM %', 'Grade', 'Date', 'Status'];
        rows = data.qualityInspections
          .filter((q) => q.inspectionDate >= dateFrom && q.inspectionDate <= dateTo)
          .map((q) => [
            q.inspectionNo,
            q.sourceType,
            q.batchNumber,
            q.materialName,
            q.moisturePercent,
            q.foreignMatterPercent,
            q.gradeAssigned,
            q.inspectionDate,
            q.status,
          ]);
        break;
      case 'production_eff':
        headers = ['Order No', 'Product', 'Planned', 'Actual Output', 'Wastage %', 'Efficiency %', 'Stage', 'Status'];
        rows = data.productionOrders
          .filter((p) => p.startDate >= dateFrom && p.startDate <= dateTo)
          .map((p) => [
            p.orderNumber,
            p.productName,
            p.plannedQty,
            p.actualOutputQty,
            p.wastagePercent,
            p.efficiencyPercent,
            p.currentStage,
            p.status,
          ]);
        break;
      case 'sales_dist':
        headers = ['SO Number', 'Customer', 'Material', 'Qty', 'Total INR', 'Order Date', 'Dispatched', 'Status'];
        rows = data.salesOrders
          .filter((s) => s.orderDate >= dateFrom && s.orderDate <= dateTo)
          .map((s) => [
            s.soNumber,
            s.customerName,
            s.materialName,
            `${s.quantity} ${s.unit}`,
            s.totalAmountInr,
            s.orderDate,
            s.stockDispatched ? 'Yes' : 'No',
            s.status,
          ]);
        break;
      case 'logistics_freight':
        headers = ['Shipment', 'Movement Type', 'Vehicle', 'Origin', 'Destination', 'Weight MT', 'Freight INR', 'Status'];
        rows = data.shipments
          .filter((s) => s.dispatchDate >= dateFrom && s.dispatchDate <= dateTo)
          .map((s) => [
            s.shipmentNo,
            s.movementType,
            s.vehicleNo,
            s.origin,
            s.destination,
            s.weightMt,
            s.freightCostInr,
            s.status,
          ]);
        break;
      case 'finance_pnl':
        headers = ['Invoice No', 'Type', 'Party', 'Subtotal INR', 'GST INR', 'Total INR', 'Paid INR', 'Status'];
        rows = data.invoices
          .filter((i) => i.invoiceDate >= dateFrom && i.invoiceDate <= dateTo)
          .map((i) => [
            i.invoiceNo,
            i.invoiceType,
            i.partyName,
            i.subtotalInr,
            i.gstAmountInr,
            i.totalAmountInr,
            i.paidAmountInr,
            i.status,
          ]);
        break;
      case 'demand_forecast':
        headers = ['Code', 'Material', 'Method', 'Horizon', 'EOQ', 'Reorder Pt', 'Safety Stock', 'MAPE %'];
        rows = data.forecasts
          .filter((f) => f.generatedDate >= dateFrom && f.generatedDate <= dateTo)
          .map((f) => [
            f.forecastCode,
            f.materialName,
            f.method,
            `${f.horizonMonths}M`,
            f.eoq,
            f.reorderPoint,
            f.safetyStock,
            f.mapePercent,
          ]);
        break;
    }

    const q = searchFilter.trim().toLowerCase();
    const filteredRows = q
      ? rows.filter((r) => r.some((cell) => String(cell).toLowerCase().includes(q)))
      : rows;

    return { headers, rows: filteredRows };
  }, [selectedReport, data, searchFilter, dateFrom, dateTo]);

  const activeMeta = REPORT_CATALOG.find((r) => r.id === selectedReport) || REPORT_CATALOG[0];

  const handleExport = (format: 'pdf' | 'xlsx' | 'csv') => {
    const filename = `agrierp360_${selectedReport}_${todayIso()}`;
    if (format === 'pdf') {
      exportRowsToPdf(
        filename,
        activeMeta.title,
        `Period: ${dateFrom} to ${dateTo} · Records: ${reportPayload.rows.length}`,
        reportPayload.headers,
        reportPayload.rows
      );
      notify('success', `Exported PDF report (${reportPayload.rows.length} rows).`);
    } else if (format === 'xlsx') {
      exportRowsToExcel(filename, activeMeta.category, reportPayload.headers, reportPayload.rows);
      notify('success', `Exported Excel workbook (.xlsx).`);
    } else {
      exportRowsToCsv(filename, reportPayload.headers, reportPayload.rows);
      notify('success', `Exported CSV dataset.`);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-[#1D2D3E] dark:text-white">
            Enterprise Reports & Analytics Centre (AG16)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            15 live operational & financial reports with date/keyword filtering and native PDF, Excel (.xlsx), CSV, and full JSON backup export.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            exportJsonBackup(`agrierp360_full_backup_${todayIso()}`, data);
            notify('success', 'Full ERP JSON backup downloaded.');
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded border border-[#D9E0E6] dark:border-[#223244] bg-white dark:bg-[#131D2B] hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <HardDriveDownload className="w-3.5 h-3.5 text-[#0A6ED1]" /> Full ERP JSON Backup
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        {/* Report Selector Sidebar */}
        <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-2 space-y-1 max-h-[600px] overflow-y-auto">
          <p className="px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Standard ERP Reports (15)
          </p>
          {REPORT_CATALOG.map((rep) => (
            <button
              key={rep.id}
              type="button"
              onClick={() => setSelectedReport(rep.id)}
              className={`w-full text-left px-2.5 py-2 rounded text-xs transition-colors ${
                selectedReport === rep.id
                  ? 'bg-[#EBF5FF] dark:bg-[#10263D] text-[#0A6ED1] dark:text-[#4DB1FF] font-semibold'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#192638]'
              }`}
            >
              {rep.title}
            </button>
          ))}
        </div>

        {/* Report Preview & Export */}
        <div className="lg:col-span-3 space-y-3">
          <div className="bg-white dark:bg-[#131D2B] border border-[#D9E0E6] dark:border-[#223244] rounded-md p-4">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <div>
                <h2 className="text-sm font-bold text-[#1D2D3E] dark:text-white">
                  {activeMeta.title}
                </h2>
                <p className="text-[11px] text-slate-500">
                  {reportPayload.rows.length} matching records · Real-time Firestore data
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleExport('pdf')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-red-600 hover:bg-red-700 text-white rounded"
                >
                  <FileText className="w-3.5 h-3.5" /> PDF
                </button>
                <button
                  type="button"
                  onClick={() => handleExport('xlsx')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-emerald-600 hover:bg-emerald-700 text-white rounded"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" /> Excel (.xlsx)
                </button>
                <button
                  type="button"
                  onClick={() => handleExport('csv')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0A6ED1] hover:bg-[#085CAF] text-white rounded"
                >
                  <Download className="w-3.5 h-3.5" /> CSV
                </button>
              </div>
            </div>

            {/* Filters */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs mb-3">
              <input
                type="text"
                placeholder="Filter rows by city, party, commodity..."
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                className="px-3 py-1.5 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
              />
              <div className="flex items-center gap-2">
                <span className="text-slate-500 shrink-0">From:</span>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
                />
              </div>
              <div className="flex items-center gap-2">
                <span className="text-slate-500 shrink-0">To:</span>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-[#D9E0E6] dark:border-[#223244] rounded bg-white dark:bg-[#0F1722]"
                />
              </div>
            </div>

            {/* Preview Table */}
            <div className="overflow-x-auto border border-[#D9E0E6] dark:border-[#223244] rounded">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F5F6F7] dark:bg-[#101926] border-b border-[#D9E0E6] dark:border-[#223244] text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    {reportPayload.headers.map((h) => (
                      <th key={h} className="px-3 py-2 whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAEEF2] dark:divide-[#1E2B3B]">
                  {reportPayload.rows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={reportPayload.headers.length}
                        className="px-4 py-8 text-center text-slate-500"
                      >
                        No records match the current date or keyword filters.
                      </td>
                    </tr>
                  ) : (
                    reportPayload.rows.slice(0, 50).map((row, idx) => (
                      <tr key={idx} className="hover:bg-[#F2F7FC] dark:hover:bg-[#192638]">
                        {row.map((cell, cIdx) => {
                          const header = reportPayload.headers[cIdx] || '';
                          const isInr =
                            typeof cell === 'number' &&
                            (header.includes('INR') || header.includes('₹'));
                          return (
                            <td key={cIdx} className="px-3 py-2 whitespace-nowrap font-mono">
                              {isInr
                                ? formatInr(cell)
                                : typeof cell === 'number'
                                ? formatNumber(cell)
                                : String(cell)}
                            </td>
                          );
                        })}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
