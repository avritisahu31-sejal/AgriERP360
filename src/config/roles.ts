import { ModuleCode, UserRole } from '../types/erp';

export interface ModuleShortcut {
  code: ModuleCode;
  title: string;
  shortTitle: string;
  group:
    | 'Overview'
    | 'Agronomy & Sourcing'
    | 'Supply & Trading'
    | 'Operations & Quality'
    | 'Commercial & Finance'
    | 'Analytics & Governance';
  description: string;
}

export const MODULE_SHORTCUTS: ModuleShortcut[] = [
  {
    code: 'AG00',
    title: 'Executive Dashboard & Launchpad',
    shortTitle: 'Executive Dashboard',
    group: 'Overview',
    description: 'Real-time enterprise KPIs, trends, and Fiori application launchpad',
  },
  {
    code: 'AG01',
    title: 'Farmer Management',
    shortTitle: 'Farmers & KYC',
    group: 'Agronomy & Sourcing',
    description: 'Farmer registration, KYC verification, land holding, and bank details',
  },
  {
    code: 'AG02',
    title: 'Farm Management',
    shortTitle: 'Farms & Plots',
    group: 'Agronomy & Sourcing',
    description: 'Farm GPS mapping, soil health, irrigation, and activity records',
  },
  {
    code: 'AG03',
    title: 'Crop Planning & Production',
    shortTitle: 'Crop Planning',
    group: 'Agronomy & Sourcing',
    description: 'Kharif/Rabi/Zaid crop calendar, input calculators, and yield variance',
  },
  {
    code: 'AG04',
    title: 'Agricultural Procurement',
    shortTitle: 'Procurement & RFQ',
    group: 'Supply & Trading',
    description: 'Purchase requisitions, RFQs, quotation comparison, and goods receipts',
  },
  {
    code: 'AG05',
    title: 'Purchase Order Management',
    shortTitle: 'Purchase Orders',
    group: 'Supply & Trading',
    description: 'PO approvals, GST/grade pricing, and supplier/farmer procurement',
  },
  {
    code: 'AG06',
    title: 'Commodity Management & Trading',
    shortTitle: 'Commodity Trading',
    group: 'Supply & Trading',
    description: 'Mandi/MSP tracking, forward contracts, margins, and expiry alerts',
  },
  {
    code: 'AG15',
    title: 'Supplier & Vendor Management',
    shortTitle: 'Suppliers & Vendors',
    group: 'Supply & Trading',
    description: 'Vendor onboarding, KYC, automated scorecards, and risk levels',
  },
  {
    code: 'AG07',
    title: 'Inventory Management',
    shortTitle: 'Inventory Control',
    group: 'Operations & Quality',
    description: 'Stock ledger, FIFO/FEFO batches, expiry alerts, ABC/FSN analysis',
  },
  {
    code: 'AG08',
    title: 'Warehouse Management (WMS)',
    shortTitle: 'Warehouses & Silos',
    group: 'Operations & Quality',
    description: 'Silos, cold storage telemetry, bin allocation, and capacity utilisation',
  },
  {
    code: 'AG09',
    title: 'Quality Management (QMS)',
    shortTitle: 'Quality Inspections',
    group: 'Operations & Quality',
    description: 'Moisture & foreign matter testing, batch grading, NCR & CAPA',
  },
  {
    code: 'AG10',
    title: 'Food Processing & Manufacturing',
    shortTitle: 'Processing & BOM',
    group: 'Operations & Quality',
    description: 'BOMs, milling stages, raw material issue, efficiency & by-products',
  },
  {
    code: 'AG11',
    title: 'Sales & Distribution',
    shortTitle: 'Sales & Dispatch',
    group: 'Commercial & Finance',
    description: 'Customer/dealer management, sales orders, credit check, and dispatch',
  },
  {
    code: 'AG12',
    title: 'Logistics & Transportation',
    shortTitle: 'Logistics & Fleet',
    group: 'Commercial & Finance',
    description: 'Vehicles, cold-chain shipments, e-way bills, POD, and freight costs',
  },
  {
    code: 'AG13',
    title: 'Finance & Accounting',
    shortTitle: 'Finance & GL',
    group: 'Commercial & Finance',
    description: 'AP/AR invoices, payments, expenses, P&L statement, and balance sheet',
  },
  {
    code: 'AG14',
    title: 'Demand Forecasting & Analytics',
    shortTitle: 'Demand Forecasting',
    group: 'Analytics & Governance',
    description: 'Moving avg, exponential smoothing, EOQ, reorder point, and MAPE',
  },
  {
    code: 'AG16',
    title: 'Reports & Analytics Centre',
    shortTitle: 'Reports & Export',
    group: 'Analytics & Governance',
    description: '15 operational & financial reports with PDF, Excel, and CSV export',
  },
  {
    code: 'AG17',
    title: 'User Access & Audit Control',
    shortTitle: 'Users & Audit Logs',
    group: 'Analytics & Governance',
    description: '12-role RBAC directory, staff provisioning, and immutable audit trail',
  },
];

export interface RoleCapability {
  role: UserRole;
  department: string;
  approvalLimitInr: number;
  canWriteModules: ModuleCode[];
  canApproveModules: ModuleCode[];
  canDelete: boolean;
  isReadOnly: boolean;
  description: string;
  demoEmployeeId: string;
  demoName: string;
}

const ALL_OPERATIONAL_MODULES: ModuleCode[] = [
  'AG01', 'AG02', 'AG03', 'AG04', 'AG05', 'AG06', 'AG07', 'AG08',
  'AG09', 'AG10', 'AG11', 'AG12', 'AG13', 'AG14', 'AG15', 'AG16', 'AG17',
];

export const ROLE_CAPABILITIES: Record<UserRole, RoleCapability> = {
  'System Administrator': {
    role: 'System Administrator',
    department: 'Enterprise IT & Governance',
    approvalLimitInr: 100000000,
    canWriteModules: ALL_OPERATIONAL_MODULES,
    canApproveModules: ALL_OPERATIONAL_MODULES,
    canDelete: true,
    isReadOnly: false,
    description: 'Full access across all modules, RBAC configuration, approvals, and master data.',
    demoEmployeeId: 'EMP-1001',
    demoName: 'Avriti Deshmukh',
  },
  'Agribusiness Manager': {
    role: 'Agribusiness Manager',
    department: 'Agribusiness Operations',
    approvalLimitInr: 5000000,
    canWriteModules: ['AG01', 'AG02', 'AG03', 'AG04', 'AG05', 'AG06', 'AG07', 'AG08', 'AG09', 'AG10', 'AG11', 'AG12', 'AG14', 'AG15', 'AG16'],
    canApproveModules: ['AG01', 'AG03', 'AG04', 'AG05', 'AG06', 'AG10', 'AG11'],
    canDelete: false,
    isReadOnly: false,
    description: 'End-to-end agribusiness oversight across agronomy, procurement, processing, and sales.',
    demoEmployeeId: 'EMP-1002',
    demoName: 'Rajeshwar Kulkarni',
  },
  'Procurement Manager': {
    role: 'Procurement Manager',
    department: 'Strategic Sourcing & Mandi Ops',
    approvalLimitInr: 2500000,
    canWriteModules: ['AG04', 'AG05', 'AG06', 'AG15', 'AG16'],
    canApproveModules: ['AG04', 'AG05', 'AG15'],
    canDelete: false,
    isReadOnly: false,
    description: 'Manages purchase requisitions, RFQs, vendor evaluation, POs, and commodity contracts.',
    demoEmployeeId: 'EMP-1003',
    demoName: 'Siddharth Verma',
  },
  'Warehouse Manager': {
    role: 'Warehouse Manager',
    department: 'Storage & Silo Operations',
    approvalLimitInr: 500000,
    canWriteModules: ['AG04', 'AG07', 'AG08', 'AG12', 'AG16'],
    canApproveModules: ['AG08'],
    canDelete: false,
    isReadOnly: false,
    description: 'Controls goods receipt, putaway, bin allocation, cold storage telemetry, and dispatch.',
    demoEmployeeId: 'EMP-1004',
    demoName: 'Prashant Tiwari',
  },
  'Inventory Manager': {
    role: 'Inventory Manager',
    department: 'Inventory & Material Control',
    approvalLimitInr: 500000,
    canWriteModules: ['AG07', 'AG08', 'AG14', 'AG16'],
    canApproveModules: ['AG07'],
    canDelete: false,
    isReadOnly: false,
    description: 'Manages material master, stock transfers, adjustments, FEFO/FIFO batches, and forecasts.',
    demoEmployeeId: 'EMP-1005',
    demoName: 'Meenakshi Nair',
  },
  'Production Manager': {
    role: 'Production Manager',
    department: 'Food Processing & Milling',
    approvalLimitInr: 1000000,
    canWriteModules: ['AG07', 'AG10', 'AG14', 'AG16'],
    canApproveModules: ['AG10'],
    canDelete: false,
    isReadOnly: false,
    description: 'Runs BOMs, production orders, material issues, milling stages, and output reconciliation.',
    demoEmployeeId: 'EMP-1006',
    demoName: 'Vikramjit Singh',
  },
  'Quality Manager': {
    role: 'Quality Manager',
    department: 'Quality Assurance & Lab',
    approvalLimitInr: 500000,
    canWriteModules: ['AG09', 'AG08', 'AG16'],
    canApproveModules: ['AG09'],
    canDelete: false,
    isReadOnly: false,
    description: 'Inspects incoming batches, records moisture/foreign matter tests, approves or rejects stock.',
    demoEmployeeId: 'EMP-1007',
    demoName: 'Dr. Ananya Sharma',
  },
  'Sales Manager': {
    role: 'Sales Manager',
    department: 'Commercial Sales & Distribution',
    approvalLimitInr: 2000000,
    canWriteModules: ['AG06', 'AG11', 'AG14', 'AG16'],
    canApproveModules: ['AG11'],
    canDelete: false,
    isReadOnly: false,
    description: 'Manages customers, distributors, sales quotations, orders, credit checks, and dispatch.',
    demoEmployeeId: 'EMP-1008',
    demoName: 'Karanveer Malhotra',
  },
  'Finance Manager': {
    role: 'Finance Manager',
    department: 'Corporate Finance & Treasury',
    approvalLimitInr: 10000000,
    canWriteModules: ['AG13', 'AG05', 'AG11', 'AG16'],
    canApproveModules: ['AG13', 'AG05'],
    canDelete: false,
    isReadOnly: false,
    description: 'Manages GL accounts, AP/AR invoices, GST compliance, payments, expenses, and P&L.',
    demoEmployeeId: 'EMP-1009',
    demoName: 'CA Nidhi Agarwal',
  },
  'Logistics Manager': {
    role: 'Logistics Manager',
    department: 'Fleet & Cold-Chain Transport',
    approvalLimitInr: 750000,
    canWriteModules: ['AG12', 'AG08', 'AG11', 'AG16'],
    canApproveModules: ['AG12'],
    canDelete: false,
    isReadOnly: false,
    description: 'Plans fleet routes, e-way bills, delivery challans, POD verification, and freight billing.',
    demoEmployeeId: 'EMP-1010',
    demoName: 'Harshvardhan Patel',
  },
  'Farmer Relationship Officer': {
    role: 'Farmer Relationship Officer',
    department: 'Field Agronomy & FPO Extension',
    approvalLimitInr: 250000,
    canWriteModules: ['AG01', 'AG02', 'AG03', 'AG04', 'AG16'],
    canApproveModules: ['AG01', 'AG02'],
    canDelete: false,
    isReadOnly: false,
    description: 'Onboards farmers, verifies KYC, maps farms, plans Kharif/Rabi crops, and initiates farm sourcing.',
    demoEmployeeId: 'EMP-1011',
    demoName: 'Devendra Sahu',
  },
  'Management Viewer': {
    role: 'Management Viewer',
    department: 'Executive Board',
    approvalLimitInr: 0,
    canWriteModules: [],
    canApproveModules: [],
    canDelete: false,
    isReadOnly: true,
    description: 'Read-only executive visibility into dashboards, analytics, and downloadable reports.',
    demoEmployeeId: 'EMP-1012',
    demoName: 'Suresh Chandra Joshi',
  },
};

export const ALL_USER_ROLES: UserRole[] = Object.keys(ROLE_CAPABILITIES) as UserRole[];

export function canRoleWrite(role: UserRole, moduleCode: ModuleCode): boolean {
  const cap = ROLE_CAPABILITIES[role];
  if (!cap || cap.isReadOnly) return false;
  return cap.canWriteModules.includes(moduleCode);
}

export function canRoleApprove(role: UserRole, moduleCode: ModuleCode): boolean {
  const cap = ROLE_CAPABILITIES[role];
  if (!cap || cap.isReadOnly) return false;
  return cap.canApproveModules.includes(moduleCode);
}

export function canRoleDelete(role: UserRole): boolean {
  return Boolean(ROLE_CAPABILITIES[role]?.canDelete);
}
