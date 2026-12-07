import React from 'react';
import { Loader2 } from 'lucide-react';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { ErpShell } from './components/layout/ErpShell';
import { AdminAccessView } from './components/modules/AdminAccessView';
import { CommodityTradingView } from './components/modules/CommodityTradingView';
import { CropPlanningView } from './components/modules/CropPlanningView';
import { DemandForecastingView } from './components/modules/DemandForecastingView';
import { ExecutiveDashboard } from './components/modules/ExecutiveDashboard';
import { FarmerManagementView } from './components/modules/FarmerManagementView';
import { FinanceAccountingView } from './components/modules/FinanceAccountingView';
import { InventoryManagementView } from './components/modules/InventoryManagementView';
import { LogisticsManagementView } from './components/modules/LogisticsManagementView';
import { ProcurementView } from './components/modules/ProcurementView';
import { ProductionManagementView } from './components/modules/ProductionManagementView';
import { QualityManagementView } from './components/modules/QualityManagementView';
import { ReportsAnalyticsView } from './components/modules/ReportsAnalyticsView';
import { SalesDistributionView } from './components/modules/SalesDistributionView';
import { SupplierManagementView } from './components/modules/SupplierManagementView';
import { WarehouseManagementView } from './components/modules/WarehouseManagementView';
import { ErpProvider, useErp } from './context/ErpContext';

const ErpRouter: React.FC = () => {
  const { authReady, activeModule, seeding, dataLoading } = useErp();

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F6F7] dark:bg-[#0B121B]">
        <div className="flex items-center gap-3 text-sm font-medium text-[#1D2D3E] dark:text-slate-200">
          <Loader2 className="w-5 h-5 animate-spin text-[#0A6ED1]" />
          <span>Initializing AgriERP 360 Workspace...</span>
        </div>
      </div>
    );
  }

  const renderActiveModule = () => {
    switch (activeModule) {
      case 'AG00':
        return <ExecutiveDashboard />;
      case 'AG01':
      case 'AG02':
        return <FarmerManagementView />;
      case 'AG03':
        return <CropPlanningView />;
      case 'AG04':
      case 'AG05':
        return <ProcurementView />;
      case 'AG06':
        return <CommodityTradingView />;
      case 'AG07':
        return <InventoryManagementView />;
      case 'AG08':
        return <WarehouseManagementView />;
      case 'AG09':
        return <QualityManagementView />;
      case 'AG10':
        return <ProductionManagementView />;
      case 'AG11':
        return <SalesDistributionView />;
      case 'AG12':
        return <LogisticsManagementView />;
      case 'AG13':
        return <FinanceAccountingView />;
      case 'AG14':
        return <DemandForecastingView />;
      case 'AG15':
        return <SupplierManagementView />;
      case 'AG16':
        return <ReportsAnalyticsView />;
      case 'AG17':
        return <AdminAccessView />;
      default:
        return <ExecutiveDashboard />;
    }
  };

  return (
    <ErpShell>
      {(seeding || dataLoading) && (
        <div className="mb-4 px-4 py-2.5 rounded-md bg-[#EBF5FF] dark:bg-[#10263D] border border-sky-200 dark:border-sky-900 flex items-center gap-2.5 text-xs text-[#0A6ED1] dark:text-[#4DB1FF]">
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          <span>
            {seeding
              ? 'Provisioning AgroSphere Industries enterprise demonstration dataset in Firestore...'
              : 'Synchronizing real-time enterprise ledgers...'}
          </span>
        </div>
      )}
      {renderActiveModule()}
    </ErpShell>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <ErpProvider>
        <ErpRouter />
      </ErpProvider>
    </ErrorBoundary>
  );
}
