export type UserRole =
  | 'System Administrator'
  | 'Agribusiness Manager'
  | 'Procurement Manager'
  | 'Warehouse Manager'
  | 'Inventory Manager'
  | 'Production Manager'
  | 'Quality Manager'
  | 'Sales Manager'
  | 'Finance Manager'
  | 'Logistics Manager'
  | 'Farmer Relationship Officer'
  | 'Management Viewer';

export type ErpStatus =
  | 'Pending'
  | 'Pending Approval'
  | 'Approved'
  | 'Rejected'
  | 'Completed'
  | 'Delayed'
  | 'Cancelled'
  | 'In Progress'
  | 'In Transit'
  | 'Active'
  | 'Inactive'
  | 'Open'
  | 'Paid'
  | 'Partially Paid'
  | 'Overdue'
  | 'Delivered';

export type UnitOfMeasure = 'KG' | 'QTL' | 'MT' | 'L' | 'PCS' | 'Acres' | 'Hectares';

export type ModuleCode =
  | 'AG00'
  | 'AG01'
  | 'AG02'
  | 'AG03'
  | 'AG04'
  | 'AG05'
  | 'AG06'
  | 'AG07'
  | 'AG08'
  | 'AG09'
  | 'AG10'
  | 'AG11'
  | 'AG12'
  | 'AG13'
  | 'AG14'
  | 'AG15'
  | 'AG16'
  | 'AG17';

export interface BaseEntity {
  id: string;
  tenantId: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserProfile {
  uid: string;
  employeeId: string;
  displayName: string;
  role: UserRole;
  department: string;
  active: boolean;
  approvalLimit: number;
  tenantId: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StaffRosterEntry extends BaseEntity {
  employeeId: string;
  displayName: string;
  role: UserRole;
  department: string;
  location: string;
  approvalLimit: number;
  active: boolean;
}

export interface RoleDefinition extends BaseEntity {
  name: UserRole;
  description: string;
  permissions: string[];
  approvalLimit: number;
}

export interface Farmer extends BaseEntity {
  farmerCode: string;
  fullName: string;
  phone: string;
  village: string;
  district: string;
  state: string;
  pinCode: string;
  ownedLandAcres: number;
  leasedLandAcres: number;
  totalLandAcres: number;
  soilType: string;
  irrigationType: string;
  currentCrop: string;
  cropHistory: string;
  seasonalPlan: string;
  kycStatus: 'Pending' | 'Approved' | 'Rejected';
  kycDocNumber: string;
  bankAccountNumber: string;
  bankIfsc: string;
  bankName: string;
  verified: boolean;
  performanceScore: number;
  status: 'Active' | 'Pending' | 'Inactive';
}

export interface Farm extends BaseEntity {
  farmCode: string;
  farmerId: string;
  farmerName: string;
  location: string;
  district: string;
  state: string;
  gpsCoordinates: string;
  areaAcres: number;
  areaHectares: number;
  soilHealthIndex: number;
  soilPh: number;
  irrigationMethod: string;
  currentCropCycle: string;
  nextHarvestDate: string;
  activityLog: string;
  status: 'Active' | 'Pending' | 'Inactive';
}

export interface Crop extends BaseEntity {
  cropCode: string;
  cropName: string;
  variety: string;
  season: 'Kharif' | 'Rabi' | 'Zaid';
  durationDays: number;
  seedRateKgPerHa: number;
  fertiliserKgPerHa: number;
  pesticideLPerHa: number;
  standardYieldQtlPerHa: number;
  mspPerQtl: number;
  status: 'Active' | 'Inactive';
}

export interface CropCycle extends BaseEntity {
  cycleCode: string;
  farmId: string;
  farmName: string;
  farmerId: string;
  cropId: string;
  cropName: string;
  variety: string;
  season: 'Kharif' | 'Rabi' | 'Zaid';
  sowingDate: string;
  expectedHarvestDate: string;
  cultivatedAreaHa: number;
  seedReqKg: number;
  fertiliserReqKg: number;
  pesticideReqL: number;
  plannedProductionQtl: number;
  actualProductionQtl: number;
  productionCostInr: number;
  revenueInr: number;
  status: 'Pending' | 'In Progress' | 'Completed' | 'Delayed' | 'Cancelled';
}

export interface Supplier extends BaseEntity {
  supplierCode: string;
  name: string;
  category: string;
  gstin: string;
  contactPerson: string;
  phone: string;
  email: string;
  city: string;
  state: string;
  kycVerified: boolean;
  leadTimeDays: number;
  qualityRating: number;
  deliveryScore: number;
  pricingScore: number;
  overallScore: number;
  riskLevel: 'Low' | 'Medium' | 'High';
  paymentTerms: string;
  status: 'Approved' | 'Pending' | 'Rejected' | 'Inactive';
}

export interface Customer extends BaseEntity {
  customerCode: string;
  name: string;
  customerType: 'Distributor' | 'Dealer' | 'Wholesaler' | 'Retail Chain' | 'Processor';
  gstin: string;
  contactPerson: string;
  phone: string;
  email: string;
  city: string;
  state: string;
  creditLimitInr: number;
  outstandingBalanceInr: number;
  paymentTerms: string;
  status: 'Active' | 'Pending' | 'Inactive';
}

export interface Commodity extends BaseEntity {
  commodityCode: string;
  name: string;
  category: string;
  grade: string;
  moistureSpecMax: number;
  foreignMatterMax: number;
  mspInrPerQtl: number;
  mandiPriceInrPerQtl: number;
  marketPriceInrPerQtl: number;
  priceSourceLabel: string;
  previousPriceInrPerQtl: number;
  unit: string;
  status: 'Active' | 'Inactive';
}

export interface CommodityContract extends BaseEntity {
  contractNo: string;
  contractType: 'Purchase Contract' | 'Sales Contract';
  commodityId: string;
  commodityName: string;
  counterpartyName: string;
  quantityQtl: number;
  contractPricePerQtl: number;
  marketPriceAtSign: number;
  expiryDate: string;
  marginInr: number;
  status: 'Active' | 'Pending' | 'Completed' | 'Delayed' | 'Cancelled';
}

export interface Material extends BaseEntity {
  materialCode: string;
  name: string;
  category: string;
  unit: UnitOfMeasure;
  standardPriceInr: number;
  gstPercent: number;
  safetyStock: number;
  reorderLevel: number;
  minStock: number;
  maxStock: number;
  perishable: boolean;
  tempSensitive: boolean;
  abcClass: 'A' | 'B' | 'C';
  fsnClass: 'F' | 'S' | 'N';
  status: 'Active' | 'Inactive';
}

export interface PurchaseRequisition extends BaseEntity {
  prNumber: string;
  requestedBy: string;
  department: string;
  category: string;
  materialId: string;
  materialName: string;
  quantity: number;
  unit: string;
  estimatedCostInr: number;
  requiredDate: string;
  priority: 'Standard' | 'Urgent' | 'Critical';
  status: 'Pending' | 'Approved' | 'Rejected' | 'Completed' | 'Cancelled';
  approvedBy: string;
  notes: string;
}

export interface Quotation extends BaseEntity {
  rfqNumber: string;
  prId: string;
  prNumber: string;
  materialId: string;
  materialName: string;
  quantity: number;
  unit: string;
  supplierId: string;
  supplierName: string;
  quotedUnitPriceInr: number;
  gstPercent: number;
  deliveryDays: number;
  qualityGrade: string;
  moisturePercent: number;
  totalQuoteInr: number;
  status: 'Pending' | 'Approved' | 'Rejected';
}

export interface PurchaseOrder extends BaseEntity {
  poNumber: string;
  prNumber: string;
  sourceType: 'Supplier' | 'Farmer';
  supplierId: string;
  supplierName: string;
  materialId: string;
  materialName: string;
  category: string;
  quantity: number;
  unit: string;
  unitPriceInr: number;
  qualityGrade: string;
  moisturePercent: number;
  gstPercent: number;
  gstAmountInr: number;
  totalAmountInr: number;
  orderDate: string;
  expectedDeliveryDate: string;
  warehouseId: string;
  requiresApproval: boolean;
  approvedBy: string;
  status: 'Pending' | 'Approved' | 'Rejected' | 'Completed' | 'Delayed' | 'Cancelled';
}

export interface GoodsReceipt extends BaseEntity {
  grnNumber: string;
  poId: string;
  poNumber: string;
  supplierName: string;
  materialId: string;
  materialName: string;
  warehouseId: string;
  warehouseName: string;
  binId: string;
  receivedQty: number;
  unit: string;
  batchNumber: string;
  expiryDate: string;
  moisturePercent: number;
  qualityStatus: 'Pending' | 'Approved' | 'Rejected';
  status: 'Pending' | 'Completed' | 'Rejected';
  receivedDate: string;
}

export interface QualityInspection extends BaseEntity {
  inspectionNo: string;
  sourceType: 'Goods Receipt' | 'Farmer Produce' | 'Production Output';
  referenceId: string;
  referenceNo: string;
  batchNumber: string;
  materialId: string;
  materialName: string;
  supplierOrFarmerName: string;
  sampleSizeKg: number;
  moisturePercent: number;
  foreignMatterPercent: number;
  weightVerified: boolean;
  gradeAssigned: 'Grade A' | 'Grade B' | 'Grade C' | 'Rejected';
  ncrRequired: boolean;
  capaNotes: string;
  certificateNo: string;
  inspectorName: string;
  inspectionDate: string;
  status: 'Pending' | 'Approved' | 'Rejected';
}

export interface InventoryBalance extends BaseEntity {
  materialId: string;
  materialCode: string;
  materialName: string;
  category: string;
  warehouseId: string;
  warehouseName: string;
  unit: string;
  openingStock: number;
  goodsReceived: number;
  transfersIn: number;
  goodsIssued: number;
  transfersOut: number;
  adjustmentQty: number;
  availableStock: number;
  unitCostInr: number;
  valuationInr: number;
  reorderLevel: number;
  safetyStock: number;
  abcClass: 'A' | 'B' | 'C';
  fsnClass: 'F' | 'S' | 'N';
  turnoverRatio: number;
  lastMovementDate: string;
}

export interface InventoryBatch extends BaseEntity {
  batchNumber: string;
  lotNumber: string;
  materialId: string;
  materialName: string;
  warehouseId: string;
  warehouseName: string;
  binCode: string;
  quantity: number;
  unit: string;
  receivedDate: string;
  expiryDate: string;
  temperatureC: number;
  moisturePercent: number;
  qualityGrade: string;
  qualityStatus: 'Pending' | 'Approved' | 'Rejected';
  status: 'Active' | 'Near Expiry' | 'Exhausted' | 'Quarantined';
}

export interface Warehouse extends BaseEntity {
  warehouseCode: string;
  name: string;
  storageType:
    | 'Grain Silos'
    | 'Cold Storage'
    | 'General Warehouse'
    | 'Fertiliser Warehouse'
    | 'Seed Warehouse'
    | 'Agrochemical Warehouse';
  location: string;
  city: string;
  state: string;
  totalCapacityMt: number;
  occupiedCapacityMt: number;
  temperatureC: number;
  humidityPercent: number;
  lastInspectionDate: string;
  damageWastageMt: number;
  status: 'Active' | 'Overloaded' | 'Maintenance';
}

export interface StorageBin extends BaseEntity {
  binCode: string;
  warehouseId: string;
  warehouseName: string;
  zone: string;
  capacityMt: number;
  occupiedMt: number;
  materialName: string;
  batchNumber: string;
  status: 'Available' | 'Occupied' | 'Full' | 'Quarantine';
}

export interface BillOfMaterials extends BaseEntity {
  bomCode: string;
  productName: string;
  finishedMaterialId: string;
  rawMaterialId: string;
  rawMaterialName: string;
  rawQtyPerUnit: number;
  outputUnit: string;
  byProductName: string;
  byProductRatio: number;
  processSteps: string;
  standardCostPerUnit: number;
  status: 'Active' | 'Inactive';
}

export interface ProductionOrder extends BaseEntity {
  orderNumber: string;
  bomId: string;
  bomCode: string;
  productName: string;
  finishedMaterialId: string;
  rawMaterialId: string;
  rawMaterialName: string;
  warehouseId: string;
  plannedQty: number;
  rawMaterialRequiredQty: number;
  rawMaterialConsumedQty: number;
  actualOutputQty: number;
  byProductQty: number;
  wastageQty: number;
  wastagePercent: number;
  efficiencyPercent: number;
  productionCostInr: number;
  currentStage: string;
  startDate: string;
  dueDate: string;
  materialsIssued: boolean;
  status: 'Pending' | 'In Progress' | 'Completed' | 'Delayed' | 'Cancelled';
}

export interface SalesOrder extends BaseEntity {
  soNumber: string;
  enquiryNo: string;
  quotationNo: string;
  customerId: string;
  customerName: string;
  materialId: string;
  materialName: string;
  warehouseId: string;
  quantity: number;
  unit: string;
  unitPriceInr: number;
  discountPercent: number;
  gstPercent: number;
  gstAmountInr: number;
  totalAmountInr: number;
  orderDate: string;
  deliveryDate: string;
  creditCheckPassed: boolean;
  stockDispatched: boolean;
  status: 'Pending' | 'Approved' | 'Completed' | 'Delayed' | 'Cancelled';
}

export interface Delivery extends BaseEntity {
  deliveryNo: string;
  soId: string;
  soNumber: string;
  customerId: string;
  customerName: string;
  materialId: string;
  materialName: string;
  warehouseId: string;
  dispatchedQty: number;
  unit: string;
  dispatchDate: string;
  batchNumber: string;
  status: 'Pending' | 'In Transit' | 'Completed';
}

export interface Vehicle extends BaseEntity {
  vehicleNo: string;
  transporterName: string;
  vehicleType: 'Bulk Grain Truck' | 'Reefer Cold-Chain' | 'Container Trailer' | 'Farm Pickup';
  capacityMt: number;
  driverName: string;
  driverPhone: string;
  coldChainEquipped: boolean;
  utilisationPercent: number;
  status: 'Available' | 'In Transit' | 'Maintenance';
}

export interface Shipment extends BaseEntity {
  shipmentNo: string;
  movementType:
    | 'Farm-to-Warehouse'
    | 'Warehouse-to-Plant'
    | 'Cold-Chain'
    | 'Perishable Movement'
    | 'Commodity Bulk';
  referenceNo: string;
  vehicleId: string;
  vehicleNo: string;
  transporterName: string;
  driverName: string;
  origin: string;
  destination: string;
  cargoMaterial: string;
  weightMt: number;
  distanceKm: number;
  freightCostInr: number;
  challanNo: string;
  ewayBillNo: string;
  podUploaded: boolean;
  dispatchDate: string;
  expectedArrival: string;
  freightPaid: boolean;
  status: 'Pending' | 'In Transit' | 'Completed' | 'Delayed' | 'Cancelled';
}

export interface Invoice extends BaseEntity {
  invoiceNo: string;
  invoiceType: 'Purchase Invoice' | 'Sales Invoice';
  referenceId: string;
  referenceNo: string;
  partyId: string;
  partyName: string;
  subtotalInr: number;
  gstAmountInr: number;
  totalAmountInr: number;
  paidAmountInr: number;
  dueDate: string;
  invoiceDate: string;
  status: 'Pending' | 'Approved' | 'Completed' | 'Delayed';
}

export interface Payment extends BaseEntity {
  paymentNo: string;
  paymentType: 'Supplier Payment' | 'Customer Receipt';
  invoiceId: string;
  invoiceNo: string;
  partyId: string;
  partyName: string;
  amountInr: number;
  paymentMethod: 'NEFT' | 'RTGS' | 'UPI' | 'Cheque';
  referenceUtr: string;
  paymentDate: string;
  status: 'Completed' | 'Pending';
}

export interface Expense extends BaseEntity {
  expenseNo: string;
  category: string;
  costCenter: string;
  description: string;
  amountInr: number;
  budgetLimitInr: number;
  expenseDate: string;
  approvedBy: string;
  status: 'Pending' | 'Approved' | 'Rejected';
}

export interface Account extends BaseEntity {
  accountCode: string;
  accountName: string;
  accountType: 'Asset' | 'Liability' | 'Equity' | 'Revenue' | 'Expense';
  costCenter: string;
  openingBalanceInr: number;
  debitInr: number;
  creditInr: number;
  closingBalanceInr: number;
  budgetInr: number;
}

export interface Forecast extends BaseEntity {
  forecastCode: string;
  materialId: string;
  materialName: string;
  method: 'Moving Average' | 'Weighted Moving Average' | 'Exponential Smoothing' | 'Seasonal Index';
  horizonMonths: number;
  alpha: number;
  historicalSeries: number[];
  forecastSeries: number[];
  eoq: number;
  reorderPoint: number;
  safetyStock: number;
  mapePercent: number;
  generatedDate: string;
}

export interface AuditLog extends BaseEntity {
  module: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  actorUid: string;
  actorName: string;
  actorRole: string;
  timestampIso: string;
}

export interface AppNotification extends BaseEntity {
  title: string;
  message: string;
  category: string;
  severity: 'Info' | 'Warning' | 'Critical';
  moduleCode: string;
  referenceId: string;
  read: boolean;
  timestampIso: string;
}
