import { doc, getDocFromServer } from 'firebase/firestore';
import { ALL_USER_ROLES, ROLE_CAPABILITIES } from '../config/roles';
import { auth, db, TENANT_ID, COMPANY_NAME } from './firebase';
import { calculateAvailableStock, runWriteBatchOperations } from './erpService';
import { isLocalWorkspaceSeeded } from './localWorkspaceStore';

export async function isDatabaseSeeded(): Promise<boolean> {
  if (!auth.currentUser) {
    return isLocalWorkspaceSeeded();
  }
  try {
    const snap = await getDocFromServer(doc(db, 'config', 'agrosphere_seed'));
    return snap.exists() && Boolean(snap.data()?.seeded);
  } catch {
    return false;
  }
}

export async function seedDemoDatabase(actorUid: string, actorName: string): Promise<void> {
  const ops: Array<{ collection: string; id: string; data: Record<string, unknown> }> = [];
  const base = { tenantId: TENANT_ID, createdBy: actorUid };

  // Helper date offsets
  const dateOffset = (days: number) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
  const isoOffset = (hours: number) => new Date(Date.now() + hours * 3600000).toISOString();

  // 1. Roles & Staff Roster (12 Roles)
  ALL_USER_ROLES.forEach((roleName, idx) => {
    const cap = ROLE_CAPABILITIES[roleName];
    const id = `ROLE-${String(idx + 1).padStart(2, '0')}`;
    ops.push({
      collection: 'roles',
      id,
      data: {
        ...base,
        id,
        name: cap.role,
        description: cap.description,
        permissions: cap.canWriteModules,
        approvalLimit: cap.approvalLimitInr,
      },
    });
    const rosterId = `STAFF-${String(idx + 1).padStart(2, '0')}`;
    ops.push({
      collection: 'staff_roster',
      id: rosterId,
      data: {
        ...base,
        id: rosterId,
        employeeId: cap.demoEmployeeId,
        displayName: cap.demoName,
        role: cap.role,
        department: cap.department,
        location: ['Raipur', 'Nagpur', 'Indore', 'Durg', 'Pune', 'Dehradun'][idx % 6],
        approvalLimit: cap.approvalLimitInr,
        active: true,
      },
    });
  });

  // 2. 20 Farmers (Raipur, Durg, Bhilai, Nagpur, Indore, Dehradun, Pune)
  const locations = [
    { village: 'Abhanpur', district: 'Raipur', state: 'Chhattisgarh', pin: '493661' },
    { village: 'Patan', district: 'Durg', state: 'Chhattisgarh', pin: '491111' },
    { village: 'Dhamdha', district: 'Bhilai', state: 'Chhattisgarh', pin: '491331' },
    { village: 'Hingna', district: 'Nagpur', state: 'Maharashtra', pin: '441110' },
    { village: 'Sanwer', district: 'Indore', state: 'Madhya Pradesh', pin: '453551' },
    { village: 'Doiwala', district: 'Dehradun', state: 'Uttarakhand', pin: '248140' },
    { village: 'Baramati', district: 'Pune', state: 'Maharashtra', pin: '413102' },
    { village: 'Tilda', district: 'Raipur', state: 'Chhattisgarh', pin: '493114' },
    { village: 'Gunderdehi', district: 'Durg', state: 'Chhattisgarh', pin: '491223' },
    { village: 'Mhow', district: 'Indore', state: 'Madhya Pradesh', pin: '453441' },
  ];

  const farmerNames = [
    'Rameshwar Prasad Verma', 'Harishchandra Sahu', 'Bhupendra Chandrakar', 'Mahesh Deshmukh',
    'Suresh Patel', 'Kailash Rawat', 'Tukaram Pawar', 'Dhanraj Dewangan',
    'Narayan Kurmi', 'Balram Patidar', 'Bhimsen Bisht', 'Shivaji Shinde',
    'Gajendra Kosariya', 'Prakash Gawande', 'Govind Chouhan', 'Yashwant Negi',
    'Santosh Bhosale', 'Chhabilal Sinha', 'Deendayal Yadav', 'Ashok Mandloi',
  ];

  const soilTypes = ['Alluvial Clay', 'Black Cotton', 'Loamy Silt', 'Sandy Loam', 'Red Laterite'];
  const irrigationTypes = ['Canal + Drip', 'Tube Well', 'Drip Irrigation', 'Sprinkler', 'Rainfed + Borewell'];
  const currentCrops = ['Paddy (Swarna)', 'Wheat (Sharbati)', 'Soybean (JS-9560)', 'Basmati Rice', 'Maize (HQPM-1)', 'Tur Dal', 'Mustard', 'Sugarcane'];

  farmerNames.forEach((fullName, idx) => {
    const loc = locations[idx % locations.length];
    const owned = Number((4 + (idx % 9) * 1.5).toFixed(1));
    const leased = Number(((idx % 4) * 1.2).toFixed(1));
    const id = `FRM-${String(idx + 1).padStart(3, '0')}`;
    const kycOk = idx !== 17 && idx !== 19;
    ops.push({
      collection: 'farmers',
      id,
      data: {
        ...base,
        id,
        farmerCode: `AGF-${1001 + idx}`,
        fullName,
        phone: `+91 9826${String(100000 + idx * 4321).slice(0, 6)}`,
        village: loc.village,
        district: loc.district,
        state: loc.state,
        pinCode: loc.pin,
        ownedLandAcres: owned,
        leasedLandAcres: leased,
        totalLandAcres: Number((owned + leased).toFixed(1)),
        soilType: soilTypes[idx % soilTypes.length],
        irrigationType: irrigationTypes[idx % irrigationTypes.length],
        currentCrop: currentCrops[idx % currentCrops.length],
        cropHistory: 'Kharif 2025: Paddy · Rabi 2025-26: Wheat / Chickpea',
        seasonalPlan: idx % 2 === 0 ? 'Rabi Wheat + Summer Moong' : 'Kharif Paddy + Mustard',
        kycStatus: kycOk ? 'Approved' : 'Pending',
        kycDocNumber: `AADHAR-XXXX-${4410 + idx}`,
        bankAccountNumber: `3091000${45200 + idx}`,
        bankIfsc: idx % 2 === 0 ? 'SBIN0004128' : 'HDFC0001924',
        bankName: idx % 2 === 0 ? 'State Bank of India' : 'HDFC Bank',
        verified: kycOk,
        performanceScore: 78 + (idx % 20),
        status: kycOk ? 'Active' : 'Pending',
      },
    });
  });

  // 3. 12 Farms
  for (let i = 0; i < 12; i++) {
    const loc = locations[i % locations.length];
    const acres = Number((5.5 + (i % 7) * 2.2).toFixed(2));
    const id = `FARM-${String(i + 1).padStart(3, '0')}`;
    ops.push({
      collection: 'farms',
      id,
      data: {
        ...base,
        id,
        farmCode: `PLT-${201 + i}`,
        farmerId: `FRM-${String(i + 1).padStart(3, '0')}`,
        farmerName: farmerNames[i],
        location: `${loc.village} Block-${(i % 3) + 1}`,
        district: loc.district,
        state: loc.state,
        gpsCoordinates: `${(21.1 + i * 0.14).toFixed(4)}° N, ${(79.0 + i * 0.21).toFixed(4)}° E`,
        areaAcres: acres,
        areaHectares: Number((acres * 0.404686).toFixed(2)),
        soilHealthIndex: 74 + (i % 22),
        soilPh: Number((6.4 + (i % 5) * 0.2).toFixed(1)),
        irrigationMethod: irrigationTypes[i % irrigationTypes.length],
        currentCropCycle: currentCrops[i % currentCrops.length],
        nextHarvestDate: dateOffset(25 + i * 6),
        activityLog: 'Basal DAP applied; laser land leveling & drip check completed.',
        status: 'Active',
      },
    });
  }

  // 4. 8 Crops & 10 Crop Cycles
  const cropTemplates = [
    { id: 'CRP-001', code: 'CRP-PAD', name: 'Paddy', variety: 'Swarna MTU-7029', season: 'Kharif', days: 135, seed: 45, fert: 180, pest: 2.5, yieldHa: 54, msp: 2320 },
    { id: 'CRP-002', code: 'CRP-WHT', name: 'Wheat', variety: 'Sharbati MP-306', season: 'Rabi', days: 120, seed: 100, fert: 150, pest: 1.8, yieldHa: 46, msp: 2425 },
    { id: 'CRP-003', code: 'CRP-BAS', name: 'Basmati Rice', variety: 'Pusa-1121', season: 'Kharif', days: 140, seed: 25, fert: 160, pest: 2.2, yieldHa: 42, msp: 3850 },
    { id: 'CRP-004', code: 'CRP-SOY', name: 'Soybean', variety: 'JS-9560', season: 'Kharif', days: 95, seed: 75, fert: 110, pest: 2.0, yieldHa: 24, msp: 4892 },
    { id: 'CRP-005', code: 'CRP-MAZ', name: 'Maize', variety: 'HQPM-1', season: 'Kharif', days: 105, seed: 20, fert: 140, pest: 1.5, yieldHa: 52, msp: 2225 },
    { id: 'CRP-006', code: 'CRP-MUS', name: 'Mustard', variety: 'Pusa Bold', season: 'Rabi', days: 115, seed: 5, fert: 120, pest: 1.2, yieldHa: 21, msp: 5950 },
    { id: 'CRP-007', code: 'CRP-TUR', name: 'Tur Dal (Pigeon Pea)', variety: 'BSMR-736', season: 'Kharif', days: 165, seed: 15, fert: 90, pest: 2.4, yieldHa: 18, msp: 7550 },
    { id: 'CRP-008', code: 'CRP-MNG', name: 'Summer Moong', variety: 'Virat IPM-205', season: 'Zaid', days: 68, seed: 18, fert: 65, pest: 1.0, yieldHa: 14, msp: 8682 },
  ];

  cropTemplates.forEach((c) => {
    ops.push({
      collection: 'crops',
      id: c.id,
      data: {
        ...base,
        id: c.id,
        cropCode: c.code,
        cropName: c.name,
        variety: c.variety,
        season: c.season,
        durationDays: c.days,
        seedRateKgPerHa: c.seed,
        fertiliserKgPerHa: c.fert,
        pesticideLPerHa: c.pest,
        standardYieldQtlPerHa: c.yieldHa,
        mspPerQtl: c.msp,
        status: 'Active',
      },
    });
  });

  for (let i = 0; i < 10; i++) {
    const c = cropTemplates[i % cropTemplates.length];
    const ha = Number((2.5 + (i % 5) * 1.4).toFixed(2));
    const planned = Number((ha * c.yieldHa).toFixed(1));
    const completed = i < 4;
    const actual = completed ? Number((planned * (i % 2 === 0 ? 1.04 : 0.95)).toFixed(1)) : 0;
    const cost = Math.round(ha * 34500);
    const rev = completed ? Math.round(actual * (c.msp + 180)) : 0;
    const id = `CYC-${String(i + 1).padStart(3, '0')}`;
    ops.push({
      collection: 'crop_cycles',
      id,
      data: {
        ...base,
        id,
        cycleCode: `CC-2026-${101 + i}`,
        farmId: `FARM-${String((i % 12) + 1).padStart(3, '0')}`,
        farmName: `${locations[i % locations.length].village} Block-${(i % 3) + 1}`,
        farmerId: `FRM-${String((i % 12) + 1).padStart(3, '0')}`,
        cropId: c.id,
        cropName: c.name,
        variety: c.variety,
        season: c.season,
        sowingDate: dateOffset(-95 + i * 7),
        expectedHarvestDate: dateOffset(20 + i * 8),
        cultivatedAreaHa: ha,
        seedReqKg: Number((ha * c.seed).toFixed(1)),
        fertiliserReqKg: Number((ha * c.fert).toFixed(1)),
        pesticideReqL: Number((ha * c.pest).toFixed(1)),
        plannedProductionQtl: planned,
        actualProductionQtl: actual,
        productionCostInr: cost,
        revenueInr: rev,
        status: completed ? 'Completed' : i === 7 ? 'Delayed' : 'In Progress',
      },
    });
  }

  // 5. 10 Suppliers
  const supplierSeeds = [
    { name: 'Chhattisgarh Krishi Sahakari Sangh', cat: 'Paddy & Grains', city: 'Raipur', state: 'Chhattisgarh', lead: 4, q: 94, d: 92, p: 90 },
    { name: 'Malwa Agro Commodities Pvt. Ltd.', cat: 'Soybean & Wheat', city: 'Indore', state: 'Madhya Pradesh', lead: 5, q: 91, d: 88, p: 89 },
    { name: 'Vidarbha Pulse & Oilseed Co-op', cat: 'Pulses & Cotton', city: 'Nagpur', state: 'Maharashtra', lead: 6, q: 89, d: 85, p: 87 },
    { name: 'Doon Valley Basmati Growers FPO', cat: 'Basmati & Seeds', city: 'Dehradun', state: 'Uttarakhand', lead: 7, q: 96, d: 91, p: 84 },
    { name: 'Coromandel Agri-Inputs Ltd.', cat: 'Fertilisers & Nutrients', city: 'Pune', state: 'Maharashtra', lead: 3, q: 95, d: 96, p: 86 },
    { name: 'Bharat Crop Science & Pesticides', cat: 'Pesticides & Crop Care', city: 'Indore', state: 'Madhya Pradesh', lead: 4, q: 92, d: 90, p: 88 },
    { name: 'Durg Jute & HDPE Packaging Works', cat: 'Packaging Materials', city: 'Durg', state: 'Chhattisgarh', lead: 3, q: 88, d: 93, p: 94 },
    { name: 'Narmada Hybrid Seeds Corporation', cat: 'Certified Seeds', city: 'Indore', state: 'Madhya Pradesh', lead: 5, q: 93, d: 89, p: 87 },
    { name: 'Bhilai Agro Engineering & Mill Spares', cat: 'Agricultural Machinery', city: 'Bhilai', state: 'Chhattisgarh', lead: 8, q: 87, d: 82, p: 85 },
    { name: 'Sahyadri Cold-Produce Aggregators', cat: 'Fruits & Vegetables', city: 'Pune', state: 'Maharashtra', lead: 2, q: 90, d: 94, p: 83 },
  ];

  supplierSeeds.forEach((s, idx) => {
    const id = `SUP-${String(idx + 1).padStart(3, '0')}`;
    const overall = Number(((s.q * 0.4 + s.d * 0.35 + s.p * 0.25)).toFixed(1));
    ops.push({
      collection: 'suppliers',
      id,
      data: {
        ...base,
        id,
        supplierCode: `VND-${2001 + idx}`,
        name: s.name,
        category: s.cat,
        gstin: `22AABCA${1000 + idx}F1Z5`,
        contactPerson: ['Anil Agrawal', 'Ritu Jain', 'Manoj Deshpande', 'Harish Bisht', 'Sandeep Kulkarni', 'Vikram Rathore', 'Neeraj Soni', 'Kiran Dubey', 'Rakesh Verma', 'Amol Joshi'][idx],
        phone: `+91 9425${String(110000 + idx * 3197).slice(0, 6)}`,
        email: `procurement.desk${idx + 1}@vendor-demo.in`,
        city: s.city,
        state: s.state,
        kycVerified: idx !== 8,
        leadTimeDays: s.lead,
        qualityRating: s.q,
        deliveryScore: s.d,
        pricingScore: s.p,
        overallScore: overall,
        riskLevel: overall >= 90 ? 'Low' : overall >= 85 ? 'Medium' : 'High',
        paymentTerms: idx % 2 === 0 ? 'Net 30 Days' : 'Net 15 Days',
        status: idx === 8 ? 'Pending' : 'Approved',
      },
    });
  });

  // 6. 10 Customers
  const customerSeeds = [
    { name: 'Reliance Fresh Agri Supply Hub', type: 'Retail Chain', city: 'Pune', state: 'Maharashtra', limit: 4500000, out: 1240000 },
    { name: 'Central India Grain Distributors', type: 'Distributor', city: 'Raipur', state: 'Chhattisgarh', limit: 3500000, out: 980000 },
    { name: 'Deccan Food & Flour Mills Ltd.', type: 'Processor', city: 'Nagpur', state: 'Maharashtra', limit: 5000000, out: 1620000 },
    { name: 'Indore Mandi Wholesale Mart', type: 'Wholesaler', city: 'Indore', state: 'Madhya Pradesh', limit: 2800000, out: 640000 },
    { name: 'Uttarakhand Organic Foods Co.', type: 'Retail Chain', city: 'Dehradun', state: 'Uttarakhand', limit: 2200000, out: 415000 },
    { name: 'Durg-Bhilai Grain Dealers Assoc.', type: 'Dealer', city: 'Bhilai', state: 'Chhattisgarh', limit: 2000000, out: 520000 },
    { name: 'Sahyadri Agro Exports Pvt. Ltd.', type: 'Wholesaler', city: 'Pune', state: 'Maharashtra', limit: 6000000, out: 2150000 },
    { name: 'Mahakoshal Dal & Oil Traders', type: 'Distributor', city: 'Nagpur', state: 'Maharashtra', limit: 3000000, out: 790000 },
    { name: 'Narmada Supermart Retail Network', type: 'Retail Chain', city: 'Indore', state: 'Madhya Pradesh', limit: 2500000, out: 310000 },
    { name: 'Chhattisgarh Civil Supplies Corp.', type: 'Wholesaler', city: 'Raipur', state: 'Chhattisgarh', limit: 7500000, out: 1450000 },
  ];

  customerSeeds.forEach((c, idx) => {
    const id = `CUS-${String(idx + 1).padStart(3, '0')}`;
    ops.push({
      collection: 'customers',
      id,
      data: {
        ...base,
        id,
        customerCode: `CST-${3001 + idx}`,
        name: c.name,
        customerType: c.type,
        gstin: `27AAACC${2100 + idx}H1Z2`,
        contactPerson: ['Rohan Mehta', 'Saurabh Gupta', 'Nikhil Patwardhan', 'Deepak Jain', 'Kavita Rawat', 'Pankaj Sharma', 'Aarti Gokhale', 'Vivek Tiwari', 'Shruti Joshi', 'Alok Shrivastava'][idx],
        phone: `+91 9893${String(200000 + idx * 5123).slice(0, 6)}`,
        email: `orders${idx + 1}@customer-demo.in`,
        city: c.city,
        state: c.state,
        creditLimitInr: c.limit,
        outstandingBalanceInr: c.out,
        paymentTerms: 'Net 21 Days',
        status: 'Active',
      },
    });
  });

  // 7. 8 Commodities & 6 Commodity Contracts
  const commoditySeeds = [
    { id: 'CMD-001', code: 'CMD-WHT', name: 'Sharbati Wheat', cat: 'Cereals', grade: 'FAQ Grade A', moist: 12.0, fm: 1.0, msp: 2425, mandi: 2680, mkt: 2740, prev: 2690 },
    { id: 'CMD-002', code: 'CMD-BAS', name: 'Basmati Rice (1121)', cat: 'Rice & Paddy', grade: 'Export Grade A', moist: 12.5, fm: 0.5, msp: 3850, mandi: 6420, mkt: 6680, prev: 6510 },
    { id: 'CMD-003', code: 'CMD-MAZ', name: 'Yellow Maize', cat: 'Cereals', grade: 'Feed/Starch A', moist: 13.5, fm: 1.5, msp: 2225, mandi: 2340, mkt: 2410, prev: 2380 },
    { id: 'CMD-004', code: 'CMD-SOY', name: 'Soybean Seed', cat: 'Oilseeds', grade: 'Oil-Rich Grade A', moist: 10.5, fm: 1.5, msp: 4892, mandi: 4720, mkt: 4840, prev: 4790 },
    { id: 'CMD-005', code: 'CMD-MUS', name: 'Mustard Seed', cat: 'Oilseeds', grade: '42% Oil Spec', moist: 8.5, fm: 1.0, msp: 5950, mandi: 6120, mkt: 6250, prev: 6180 },
    { id: 'CMD-006', code: 'CMD-COT', name: 'Raw Cotton (Kapas)', cat: 'Fibre Crops', grade: 'Long Staple 29mm', moist: 9.0, fm: 1.2, msp: 7121, mandi: 7350, mkt: 7490, prev: 7410 },
    { id: 'CMD-007', code: 'CMD-SUG', name: 'Sugarcane (FRP Ref)', cat: 'Cash Crops', grade: '10.25% Recovery', moist: 70.0, fm: 2.0, msp: 340, mandi: 365, mkt: 380, prev: 375 },
    { id: 'CMD-008', code: 'CMD-TUR', name: 'Tur Dal (Arhar)', cat: 'Pulses', grade: 'Bold Grade A', moist: 11.0, fm: 0.8, msp: 7550, mandi: 9420, mkt: 9680, prev: 9540 },
  ];

  commoditySeeds.forEach((c) => {
    ops.push({
      collection: 'commodities',
      id: c.id,
      data: {
        ...base,
        id: c.id,
        commodityCode: c.code,
        name: c.name,
        category: c.cat,
        grade: c.grade,
        moistureSpecMax: c.moist,
        foreignMatterMax: c.fm,
        mspInrPerQtl: c.msp,
        mandiPriceInrPerQtl: c.mandi,
        marketPriceInrPerQtl: c.mkt,
        priceSourceLabel: 'Manual / Simulated Demo Reference',
        previousPriceInrPerQtl: c.prev,
        unit: 'QTL',
        status: 'Active',
      },
    });
  });

  for (let i = 0; i < 6; i++) {
    const cmd = commoditySeeds[i];
    const isPurchase = i % 2 === 0;
    const qty = 250 + i * 80;
    const cPrice = isPurchase ? cmd.mkt - 110 : cmd.mkt + 180;
    const margin = isPurchase ? (cmd.mkt - cPrice) * qty : (cPrice - cmd.mkt) * qty;
    const id = `CNT-${String(i + 1).padStart(3, '0')}`;
    ops.push({
      collection: 'commodity_contracts',
      id,
      data: {
        ...base,
        id,
        contractNo: `CTR-2026-${501 + i}`,
        contractType: isPurchase ? 'Purchase Contract' : 'Sales Contract',
        commodityId: cmd.id,
        commodityName: cmd.name,
        counterpartyName: isPurchase ? supplierSeeds[i].name : customerSeeds[i].name,
        quantityQtl: qty,
        contractPricePerQtl: cPrice,
        marketPriceAtSign: cmd.mkt,
        expiryDate: dateOffset(i === 1 ? 6 : 25 + i * 12),
        marginInr: Math.round(margin),
        status: i === 5 ? 'Completed' : 'Active',
      },
    });
  }

  // 8. 5 Warehouses & 15 Storage Bins
  const warehouseSeeds = [
    { id: 'WH-001', code: 'WH-RPR-SILO', name: 'Raipur Central Grain Silos', type: 'Grain Silos', loc: 'Urla Industrial Area', city: 'Raipur', state: 'Chhattisgarh', cap: 5000, occ: 3420, temp: 22.5, hum: 46, dmg: 3.2 },
    { id: 'WH-002', code: 'WH-NGP-COLD', name: 'Nagpur MIHAN Cold Storage', type: 'Cold Storage', loc: 'MIHAN SEZ Sector-4', city: 'Nagpur', state: 'Maharashtra', cap: 1800, occ: 1380, temp: 3.8, hum: 82, dmg: 1.1 },
    { id: 'WH-003', code: 'WH-IND-GEN', name: 'Indore Dewas Road Logistics Hub', type: 'General Warehouse', loc: 'Dewas Naka Logistics Park', city: 'Indore', state: 'Madhya Pradesh', cap: 3500, occ: 2450, temp: 24.0, hum: 50, dmg: 2.4 },
    { id: 'WH-004', code: 'WH-DRG-FERT', name: 'Durg Fertiliser & Input Depot', type: 'Fertiliser Warehouse', loc: 'Borai Growth Centre', city: 'Durg', state: 'Chhattisgarh', cap: 2200, occ: 1290, temp: 26.5, hum: 42, dmg: 0.8 },
    { id: 'WH-005', code: 'WH-PUN-SEED', name: 'Pune Baramati Seed & Agrochem Vault', type: 'Seed Warehouse', loc: 'Baramati MIDC Plot-18', city: 'Pune', state: 'Maharashtra', cap: 1500, occ: 980, temp: 16.0, hum: 40, dmg: 0.5 },
  ];

  warehouseSeeds.forEach((w) => {
    ops.push({
      collection: 'warehouses',
      id: w.id,
      data: {
        ...base,
        id: w.id,
        warehouseCode: w.code,
        name: w.name,
        storageType: w.type,
        location: w.loc,
        city: w.city,
        state: w.state,
        totalCapacityMt: w.cap,
        occupiedCapacityMt: w.occ,
        temperatureC: w.temp,
        humidityPercent: w.hum,
        lastInspectionDate: dateOffset(-5),
        damageWastageMt: w.dmg,
        status: w.occ / w.cap > 0.9 ? 'Overloaded' : 'Active',
      },
    });

    for (let b = 1; b <= 3; b++) {
      const binId = `${w.id}-B${b}`;
      const binCap = Math.round(w.cap / 6);
      const binOcc = Math.round(w.occ / 6);
      ops.push({
        collection: 'storage_bins',
        id: binId,
        data: {
          ...base,
          id: binId,
          binCode: `${w.code.slice(3, 6)}-Z${b}`,
          warehouseId: w.id,
          warehouseName: w.name,
          zone: `Zone ${String.fromCharCode(64 + b)}`,
          capacityMt: binCap,
          occupiedMt: binOcc,
          materialName: b === 1 ? 'Raw Paddy (Swarna)' : b === 2 ? 'Sharbati Wheat' : 'Urea / Certified Seeds',
          batchNumber: `BAT-2026-${w.id.slice(-1)}${b}`,
          status: binOcc >= binCap ? 'Full' : 'Occupied',
        },
      });
    }
  });

  // 9. 20 Inventory Materials, 20 Inventory Balances, 20 Inventory Batches
  const materialSeeds = [
    { id: 'MAT-001', code: 'RM-PAD-01', name: 'Raw Paddy (Swarna MTU-7029)', cat: 'Paddy', unit: 'QTL', price: 2320, gst: 0, safe: 150, reord: 300, min: 120, max: 3000, perish: false, temp: false, abc: 'A', fsn: 'F', whIdx: 0, open: 850, rec: 600, iss: 240 },
    { id: 'MAT-002', code: 'FG-RIC-01', name: 'Silky Sortex Swarna Rice', cat: 'Rice', unit: 'QTL', price: 4150, gst: 5, safe: 100, reord: 220, min: 80, max: 2000, perish: false, temp: false, abc: 'A', fsn: 'F', whIdx: 0, open: 420, rec: 380, iss: 210 },
    { id: 'MAT-003', code: 'RM-WHT-01', name: 'Sharbati Milling Wheat', cat: 'Wheat', unit: 'QTL', price: 2680, gst: 0, safe: 120, reord: 250, min: 100, max: 2500, perish: false, temp: false, abc: 'A', fsn: 'F', whIdx: 2, open: 640, rec: 400, iss: 190 },
    { id: 'MAT-004', code: 'FG-ATA-01', name: 'Chakki Fresh Sharbati Atta', cat: 'Wheat', unit: 'QTL', price: 3650, gst: 5, safe: 90, reord: 180, min: 70, max: 1500, perish: true, temp: false, abc: 'A', fsn: 'F', whIdx: 2, open: 310, rec: 250, iss: 140 },
    { id: 'MAT-005', code: 'RM-BAS-01', name: 'Pusa-1121 Raw Basmati Paddy', cat: 'Paddy', unit: 'QTL', price: 3850, gst: 0, safe: 100, reord: 200, min: 80, max: 1800, perish: false, temp: false, abc: 'A', fsn: 'F', whIdx: 0, open: 500, rec: 320, iss: 150 },
    { id: 'MAT-006', code: 'FG-BAS-01', name: 'Aged 1121 Basmati Rice (25kg)', cat: 'Rice', unit: 'QTL', price: 7850, gst: 5, safe: 80, reord: 150, min: 60, max: 1200, perish: false, temp: false, abc: 'A', fsn: 'F', whIdx: 0, open: 280, rec: 190, iss: 110 },
    { id: 'MAT-007', code: 'RM-SOY-01', name: 'Soybean Seed (JS-9560)', cat: 'Oilseeds', unit: 'QTL', price: 4840, gst: 5, safe: 100, reord: 200, min: 80, max: 1600, perish: false, temp: false, abc: 'A', fsn: 'F', whIdx: 2, open: 450, rec: 280, iss: 170 },
    { id: 'MAT-008', code: 'RM-MAZ-01', name: 'Yellow Maize Grain (HQPM-1)', cat: 'Maize', unit: 'QTL', price: 2410, gst: 0, safe: 120, reord: 240, min: 100, max: 2000, perish: false, temp: false, abc: 'B', fsn: 'F', whIdx: 2, open: 390, rec: 210, iss: 130 },
    { id: 'MAT-009', code: 'RM-TUR-01', name: 'Whole Tur (Arhar) Pulse', cat: 'Pulses', unit: 'QTL', price: 9420, gst: 0, safe: 60, reord: 120, min: 40, max: 800, perish: false, temp: false, abc: 'A', fsn: 'F', whIdx: 0, open: 190, rec: 110, iss: 85 },
    { id: 'MAT-010', code: 'FG-TUR-01', name: 'Unpolished Tur Dal Split', cat: 'Pulses', unit: 'QTL', price: 11800, gst: 5, safe: 50, reord: 100, min: 40, max: 700, perish: false, temp: false, abc: 'A', fsn: 'F', whIdx: 0, open: 140, rec: 95, iss: 70 },
    { id: 'MAT-011', code: 'RM-MUS-01', name: 'Mustard Oilseed (42% Oil)', cat: 'Oilseeds', unit: 'QTL', price: 6250, gst: 5, safe: 80, reord: 160, min: 60, max: 1000, perish: false, temp: false, abc: 'B', fsn: 'F', whIdx: 2, open: 260, rec: 140, iss: 90 },
    { id: 'MAT-012', code: 'FRT-TOM-01', name: 'Fresh Cold-Chain Tomatoes', cat: 'Vegetables', unit: 'KG', price: 32, gst: 0, safe: 2000, reord: 4500, min: 1500, max: 25000, perish: true, temp: true, abc: 'B', fsn: 'F', whIdx: 1, open: 6000, rec: 4500, iss: 6200 },
    { id: 'MAT-013', code: 'FRT-POM-01', name: 'Bhagwa Pomegranate Export', cat: 'Fruits', unit: 'KG', price: 115, gst: 0, safe: 1500, reord: 3000, min: 1000, max: 18000, perish: true, temp: true, abc: 'B', fsn: 'F', whIdx: 1, open: 4800, rec: 3200, iss: 2900 },
    { id: 'MAT-014', code: 'INP-SED-01', name: 'Certified Paddy Seed (Swarna)', cat: 'Seeds', unit: 'KG', price: 68, gst: 0, safe: 2000, reord: 5000, min: 1500, max: 30000, perish: true, temp: true, abc: 'B', fsn: 'S', whIdx: 4, open: 9500, rec: 4000, iss: 3200 },
    { id: 'MAT-015', code: 'INP-URE-01', name: 'Neem-Coated Urea (45kg Bag)', cat: 'Fertilisers', unit: 'PCS', price: 267, gst: 5, safe: 400, reord: 900, min: 300, max: 6000, perish: false, temp: false, abc: 'B', fsn: 'F', whIdx: 3, open: 1800, rec: 1200, iss: 950 },
    { id: 'MAT-016', code: 'INP-DAP-01', name: 'DAP 18-46-0 Fertiliser (50kg)', cat: 'Fertilisers', unit: 'PCS', price: 1350, gst: 5, safe: 300, reord: 700, min: 250, max: 4500, perish: false, temp: false, abc: 'A', fsn: 'F', whIdx: 3, open: 950, rec: 600, iss: 890 },
    { id: 'MAT-017', code: 'INP-PST-01', name: 'Bio-Azadirachtin Crop Care', cat: 'Pesticides', unit: 'L', price: 640, gst: 18, safe: 150, reord: 350, min: 100, max: 2500, perish: true, temp: false, abc: 'C', fsn: 'S', whIdx: 4, open: 720, rec: 300, iss: 210 },
    { id: 'MAT-018', code: 'PKG-BOPP-01', name: 'BOPP Printed Rice Bags (25kg)', cat: 'Packaging materials', unit: 'PCS', price: 28, gst: 18, safe: 3000, reord: 7000, min: 2000, max: 50000, perish: false, temp: false, abc: 'C', fsn: 'F', whIdx: 2, open: 14000, rec: 10000, iss: 8500 },
    { id: 'MAT-019', code: 'MCH-MOI-01', name: 'Digital Grain Moisture Meter', cat: 'Agricultural machinery', unit: 'PCS', price: 8900, gst: 18, safe: 10, reord: 20, min: 5, max: 100, perish: false, temp: false, abc: 'C', fsn: 'N', whIdx: 2, open: 32, rec: 10, iss: 6 },
    { id: 'MAT-020', code: 'BP-BRN-01', name: 'De-oiled Rice Bran By-Product', cat: 'Rice', unit: 'QTL', price: 1480, gst: 5, safe: 80, reord: 150, min: 50, max: 1200, perish: false, temp: false, abc: 'C', fsn: 'S', whIdx: 0, open: 210, rec: 180, iss: 110 },
  ];

  materialSeeds.forEach((m, idx) => {
    const wh = warehouseSeeds[m.whIdx];
    const avail = calculateAvailableStock({
      openingStock: m.open,
      goodsReceived: m.rec,
      transfersIn: 0,
      goodsIssued: m.iss,
      transfersOut: 0,
      adjustmentQty: 0,
    });
    ops.push({
      collection: 'materials',
      id: m.id,
      data: {
        ...base,
        id: m.id,
        materialCode: m.code,
        name: m.name,
        category: m.cat,
        unit: m.unit,
        standardPriceInr: m.price,
        gstPercent: m.gst,
        safetyStock: m.safe,
        reorderLevel: m.reord,
        minStock: m.min,
        maxStock: m.max,
        perishable: m.perish,
        tempSensitive: m.temp,
        abcClass: m.abc,
        fsnClass: m.fsn,
        status: 'Active',
      },
    });

    const invId = `INV-${String(idx + 1).padStart(3, '0')}`;
    ops.push({
      collection: 'inventory',
      id: invId,
      data: {
        ...base,
        id: invId,
        materialId: m.id,
        materialCode: m.code,
        materialName: m.name,
        category: m.cat,
        warehouseId: wh.id,
        warehouseName: wh.name,
        unit: m.unit,
        openingStock: m.open,
        goodsReceived: m.rec,
        transfersIn: 0,
        goodsIssued: m.iss,
        transfersOut: 0,
        adjustmentQty: 0,
        availableStock: avail,
        unitCostInr: m.price,
        valuationInr: Number((avail * m.price).toFixed(2)),
        reorderLevel: m.reord,
        safetyStock: m.safe,
        abcClass: m.abc,
        fsnClass: m.fsn,
        turnoverRatio: m.fsn === 'F' ? 5.8 : m.fsn === 'S' ? 2.4 : 0.7,
        lastMovementDate: dateOffset(-(idx % 14)),
      },
    });

    const nearExpiry = m.perish && idx % 3 === 0;
    const batId = `BAT-${String(idx + 1).padStart(3, '0')}`;
    ops.push({
      collection: 'inventory_batches',
      id: batId,
      data: {
        ...base,
        id: batId,
        batchNumber: `B26-${m.code.slice(0, 6)}-${10 + idx}`,
        lotNumber: `LOT-2026-${100 + idx}`,
        materialId: m.id,
        materialName: m.name,
        warehouseId: wh.id,
        warehouseName: wh.name,
        binCode: `${wh.code.slice(3, 6)}-Z${(idx % 3) + 1}`,
        quantity: avail,
        unit: m.unit,
        receivedDate: dateOffset(-30 - idx * 2),
        expiryDate: nearExpiry ? dateOffset(9) : dateOffset(m.perish ? 45 : 240),
        temperatureC: wh.temp,
        moisturePercent: m.cat === 'Paddy' || m.cat === 'Wheat' ? 11.8 : 9.5,
        qualityGrade: 'Grade A',
        qualityStatus: 'Approved',
        status: nearExpiry ? 'Near Expiry' : 'Active',
      },
    });
  });

  // 10. 6 Purchase Requisitions, 6 Quotations, 15 Purchase Orders, 10 Goods Receipts
  for (let i = 0; i < 6; i++) {
    const mat = materialSeeds[i * 2];
    const prId = `PR-${String(i + 1).padStart(3, '0')}`;
    const qty = 150 + i * 50;
    ops.push({
      collection: 'purchase_requisitions',
      id: prId,
      data: {
        ...base,
        id: prId,
        prNumber: `PR-2026-${401 + i}`,
        requestedBy: i % 2 === 0 ? 'Vikramjit Singh' : 'Meenakshi Nair',
        department: i % 2 === 0 ? 'Processing Mill' : 'Central Inventory',
        category: mat.cat,
        materialId: mat.id,
        materialName: mat.name,
        quantity: qty,
        unit: mat.unit,
        estimatedCostInr: qty * mat.price,
        requiredDate: dateOffset(7 + i * 3),
        priority: i === 1 ? 'Urgent' : 'Standard',
        status: i < 2 ? 'Pending' : i < 4 ? 'Approved' : 'Completed',
        approvedBy: i >= 2 ? 'Siddharth Verma' : '',
        notes: `Seasonal replenishment for ${mat.name}`,
      },
    });

    const sup = supplierSeeds[i];
    const supId = `SUP-${String(i + 1).padStart(3, '0')}`;
    const quotePrice = Math.round(mat.price * 0.98);
    const rfqId = `RFQ-${String(i + 1).padStart(3, '0')}`;
    ops.push({
      collection: 'quotations',
      id: rfqId,
      data: {
        ...base,
        id: rfqId,
        rfqNumber: `RFQ-2026-${701 + i}`,
        prId,
        prNumber: `PR-2026-${401 + i}`,
        materialId: mat.id,
        materialName: mat.name,
        quantity: qty,
        unit: mat.unit,
        supplierId: supId,
        supplierName: sup.name,
        quotedUnitPriceInr: quotePrice,
        gstPercent: mat.gst,
        deliveryDays: sup.lead,
        qualityGrade: 'Grade A',
        moisturePercent: 11.4,
        totalQuoteInr: Number((qty * quotePrice * (1 + mat.gst / 100)).toFixed(2)),
        status: i < 3 ? 'Pending' : 'Approved',
      },
    });
  }

  const poStatuses: Array<'Completed' | 'Approved' | 'Pending' | 'Delayed'> = [
    'Completed', 'Completed', 'Completed', 'Completed', 'Completed',
    'Completed', 'Completed', 'Completed', 'Approved', 'Approved',
    'Pending', 'Pending', 'Pending', 'Delayed', 'Approved',
  ];

  for (let i = 0; i < 15; i++) {
    const mat = materialSeeds[i % 15];
    const sup = supplierSeeds[i % supplierSeeds.length];
    const supId = `SUP-${String((i % supplierSeeds.length) + 1).padStart(3, '0')}`;
    const qty = 120 + (i % 5) * 65;
    const unitPrice = mat.price;
    const sub = qty * unitPrice;
    const gstAmt = Number(((sub * mat.gst) / 100).toFixed(2));
    const total = Number((sub + gstAmt).toFixed(2));
    const status = poStatuses[i];
    const poId = `PO-${String(i + 1).padStart(3, '0')}`;
    const wh = warehouseSeeds[mat.whIdx];
    ops.push({
      collection: 'purchase_orders',
      id: poId,
      data: {
        ...base,
        id: poId,
        poNumber: `PO-2026-${8001 + i}`,
        prNumber: `PR-2026-${401 + (i % 6)}`,
        sourceType: i % 4 === 0 ? 'Farmer' : 'Supplier',
        supplierId: i % 4 === 0 ? `FRM-${String((i % 10) + 1).padStart(3, '0')}` : supId,
        supplierName: i % 4 === 0 ? farmerNames[i % 10] : sup.name,
        materialId: mat.id,
        materialName: mat.name,
        category: mat.cat,
        quantity: qty,
        unit: mat.unit,
        unitPriceInr: unitPrice,
        qualityGrade: 'Grade A',
        moisturePercent: 11.5,
        gstPercent: mat.gst,
        gstAmountInr: gstAmt,
        totalAmountInr: total,
        orderDate: dateOffset(-25 + i),
        expectedDeliveryDate: status === 'Delayed' ? dateOffset(-3) : dateOffset(4 + i),
        warehouseId: wh.id,
        requiresApproval: total > 500000,
        approvedBy: status === 'Pending' ? '' : 'Siddharth Verma',
        status,
      },
    });
  }

  // 10 Goods Receipts & 10 Quality Inspections
  for (let i = 0; i < 10; i++) {
    const mat = materialSeeds[i];
    const wh = warehouseSeeds[mat.whIdx];
    const grnId = `GRN-${String(i + 1).padStart(3, '0')}`;
    const qiId = `QI-${String(i + 1).padStart(3, '0')}`;
    const qiStatus = i < 7 ? 'Approved' : i === 7 ? 'Rejected' : 'Pending';
    const qty = 120 + (i % 5) * 65;
    const batNo = `B26-IN-${901 + i}`;

    ops.push({
      collection: 'goods_receipts',
      id: grnId,
      data: {
        ...base,
        id: grnId,
        grnNumber: `GRN-2026-${301 + i}`,
        poId: `PO-${String(i + 1).padStart(3, '0')}`,
        poNumber: `PO-2026-${8001 + i}`,
        supplierName: i % 4 === 0 ? farmerNames[i % 10] : supplierSeeds[i % 10].name,
        materialId: mat.id,
        materialName: mat.name,
        warehouseId: wh.id,
        warehouseName: wh.name,
        binId: `${wh.id}-B1`,
        receivedQty: qty,
        unit: mat.unit,
        batchNumber: batNo,
        expiryDate: dateOffset(180),
        moisturePercent: qiStatus === 'Rejected' ? 16.8 : 11.4,
        qualityStatus: qiStatus,
        status: qiStatus === 'Approved' ? 'Completed' : qiStatus === 'Rejected' ? 'Rejected' : 'Pending',
        receivedDate: dateOffset(-12 + i),
      },
    });

    ops.push({
      collection: 'quality_inspections',
      id: qiId,
      data: {
        ...base,
        id: qiId,
        inspectionNo: `QI-2026-${601 + i}`,
        sourceType: i % 3 === 0 ? 'Farmer Produce' : 'Goods Receipt',
        referenceId: grnId,
        referenceNo: `GRN-2026-${301 + i}`,
        batchNumber: batNo,
        materialId: mat.id,
        materialName: mat.name,
        supplierOrFarmerName: i % 4 === 0 ? farmerNames[i % 10] : supplierSeeds[i % 10].name,
        sampleSizeKg: Number((qty * 0.03).toFixed(1)),
        moisturePercent: qiStatus === 'Rejected' ? 16.8 : 11.4,
        foreignMatterPercent: qiStatus === 'Rejected' ? 3.2 : 0.4,
        weightVerified: true,
        gradeAssigned: qiStatus === 'Rejected' ? 'Rejected' : i % 2 === 0 ? 'Grade A' : 'Grade B',
        ncrRequired: qiStatus === 'Rejected',
        capaNotes:
          qiStatus === 'Rejected'
            ? 'Excessive moisture (16.8%) and foreign matter (3.2%). Lot quarantined & vendor notified.'
            : 'Meets AgroSphere FSSAI & AGMARK intake standards.',
        certificateNo: `COA-2026-${601 + i}`,
        inspectorName: 'Dr. Ananya Sharma',
        inspectionDate: dateOffset(-11 + i),
        status: qiStatus,
      },
    });
  }

  // 11. 4 Bills of Materials & 5 Production Orders
  const bomSeeds = [
    {
      id: 'BOM-001',
      code: 'BOM-SWARNA-RICE',
      prod: 'Silky Sortex Swarna Rice',
      finId: 'MAT-002',
      rawId: 'MAT-001',
      rawName: 'Raw Paddy (Swarna MTU-7029)',
      ratio: 1.48,
      unit: 'QTL',
      byProd: 'De-oiled Rice Bran By-Product',
      byRatio: 0.14,
      steps: 'Cleaning -> Dehusking -> Milling -> Polishing -> Grading -> Packaging',
      cost: 3450,
    },
    {
      id: 'BOM-002',
      code: 'BOM-BASMATI-1121',
      prod: 'Aged 1121 Basmati Rice (25kg)',
      finId: 'MAT-006',
      rawId: 'MAT-005',
      rawName: 'Pusa-1121 Raw Basmati Paddy',
      ratio: 1.55,
      unit: 'QTL',
      byProd: 'Basmati Broken & Bran',
      byRatio: 0.16,
      steps: 'Pre-Cleaning -> Parboiling/Steaming -> Husking -> Silky Polish -> Color Sortex -> 25kg Bagging',
      cost: 6200,
    },
    {
      id: 'BOM-003',
      code: 'BOM-SHARBATI-ATTA',
      prod: 'Chakki Fresh Sharbati Atta',
      finId: 'MAT-004',
      rawId: 'MAT-003',
      rawName: 'Sharbati Milling Wheat',
      ratio: 1.08,
      unit: 'QTL',
      byProd: 'Wheat Chokar Bran',
      byRatio: 0.06,
      steps: 'Destoning -> Conditioning -> Stone Chakki Grinding -> Sifting -> Packaging',
      cost: 3050,
    },
    {
      id: 'BOM-004',
      code: 'BOM-TUR-DAL',
      prod: 'Unpolished Tur Dal Split',
      finId: 'MAT-010',
      rawId: 'MAT-009',
      rawName: 'Whole Tur (Arhar) Pulse',
      ratio: 1.32,
      unit: 'QTL',
      byProd: 'Pulse Husk & Chuni',
      byRatio: 0.22,
      steps: 'Grading -> Conditioning -> Dehulling -> Splitting -> Packaging',
      cost: 10200,
    },
  ];

  bomSeeds.forEach((b) => {
    ops.push({
      collection: 'bills_of_materials',
      id: b.id,
      data: {
        ...base,
        id: b.id,
        bomCode: b.code,
        productName: b.prod,
        finishedMaterialId: b.finId,
        rawMaterialId: b.rawId,
        rawMaterialName: b.rawName,
        rawQtyPerUnit: b.ratio,
        outputUnit: b.unit,
        byProductName: b.byProd,
        byProductRatio: b.byRatio,
        processSteps: b.steps,
        standardCostPerUnit: b.cost,
        status: 'Active',
      },
    });
  });

  for (let i = 0; i < 5; i++) {
    const bom = bomSeeds[i % bomSeeds.length];
    const planned = 100 + i * 25;
    const reqRaw = Number((planned * bom.ratio).toFixed(1));
    const completed = i < 2;
    const inProg = i === 2 || i === 3;
    const actualOut = completed ? Number((planned * 0.97).toFixed(1)) : 0;
    const wastage = completed ? Number((planned * 0.03).toFixed(1)) : 0;
    const id = `PROD-${String(i + 1).padStart(3, '0')}`;
    ops.push({
      collection: 'production_orders',
      id,
      data: {
        ...base,
        id,
        orderNumber: `PO-MFG-${201 + i}`,
        bomId: bom.id,
        bomCode: bom.code,
        productName: bom.prod,
        finishedMaterialId: bom.finId,
        rawMaterialId: bom.rawId,
        rawMaterialName: bom.rawName,
        warehouseId: i === 2 ? 'WH-003' : 'WH-001',
        plannedQty: planned,
        rawMaterialRequiredQty: reqRaw,
        rawMaterialConsumedQty: completed || inProg ? reqRaw : 0,
        actualOutputQty: actualOut,
        byProductQty: completed ? Number((actualOut * bom.byRatio).toFixed(1)) : 0,
        wastageQty: wastage,
        wastagePercent: completed ? 3.0 : 0,
        efficiencyPercent: completed ? 97.0 : 0,
        productionCostInr: planned * bom.cost,
        currentStage: completed ? 'Packaging & Finished Goods Putaway' : inProg ? 'Milling & Polishing' : 'Planned Queue',
        startDate: dateOffset(-10 + i * 3),
        dueDate: dateOffset(2 + i * 3),
        materialsIssued: completed || inProg,
        status: completed ? 'Completed' : i === 3 ? 'Delayed' : inProg ? 'In Progress' : 'Pending',
      },
    });
  }

  // 12. 10 Sales Orders & 8 Deliveries
  for (let i = 0; i < 10; i++) {
    const cus = customerSeeds[i];
    const cusId = `CUS-${String(i + 1).padStart(3, '0')}`;
    const mat = [materialSeeds[1], materialSeeds[3], materialSeeds[5], materialSeeds[9], materialSeeds[12]][i % 5];
    const qty = 60 + i * 15;
    const unitPrice = Math.round(mat.price * 1.15);
    const disc = i % 3 === 0 ? 2 : 0;
    const sub = qty * unitPrice * (1 - disc / 100);
    const gst = Number(((sub * mat.gst) / 100).toFixed(2));
    const total = Number((sub + gst).toFixed(2));
    const soId = `SO-${String(i + 1).padStart(3, '0')}`;
    const dispatched = i < 7;
    ops.push({
      collection: 'sales_orders',
      id: soId,
      data: {
        ...base,
        id: soId,
        soNumber: `SO-2026-${9001 + i}`,
        enquiryNo: `ENQ-${401 + i}`,
        quotationNo: `SQT-${401 + i}`,
        customerId: cusId,
        customerName: cus.name,
        materialId: mat.id,
        materialName: mat.name,
        warehouseId: warehouseSeeds[mat.whIdx].id,
        quantity: qty,
        unit: mat.unit,
        unitPriceInr: unitPrice,
        discountPercent: disc,
        gstPercent: mat.gst,
        gstAmountInr: gst,
        totalAmountInr: total,
        orderDate: dateOffset(-18 + i),
        deliveryDate: dateOffset(-2 + i * 2),
        creditCheckPassed: true,
        stockDispatched: dispatched,
        status: dispatched ? 'Completed' : i === 7 ? 'Approved' : 'Pending',
      },
    });

    if (i < 8) {
      const delId = `DEL-${String(i + 1).padStart(3, '0')}`;
      ops.push({
        collection: 'deliveries',
        id: delId,
        data: {
          ...base,
          id: delId,
          deliveryNo: `DEL-2026-${501 + i}`,
          soId,
          soNumber: `SO-2026-${9001 + i}`,
          customerId: cusId,
          customerName: cus.name,
          materialId: mat.id,
          materialName: mat.name,
          warehouseId: warehouseSeeds[mat.whIdx].id,
          dispatchedQty: qty,
          unit: mat.unit,
          dispatchDate: dateOffset(-14 + i),
          batchNumber: `B26-${mat.code.slice(0, 6)}-10`,
          status: i < 7 ? 'Completed' : 'In Transit',
        },
      });
    }
  }

  // 13. 8 Vehicles & 10 Shipments
  const vehicleSeeds = [
    { id: 'VEH-001', no: 'CG-04-JB-4821', trans: 'Chhattisgarh Bulk Carriers', type: 'Bulk Grain Truck', cap: 25, drv: 'Raju Yadav', phone: '9826112233', cold: false, util: 88, st: 'In Transit' },
    { id: 'VEH-002', no: 'MH-31-CA-9012', trans: 'Vidarbha Reefer Logistics', type: 'Reefer Cold-Chain', cap: 15, drv: 'Sanjay Meshram', phone: '9823445566', cold: true, util: 92, st: 'In Transit' },
    { id: 'VEH-003', no: 'MP-09-GH-7734', trans: 'Malwa Express Freight', type: 'Container Trailer', cap: 30, drv: 'Kamlesh Tomar', phone: '9827334455', cold: false, util: 79, st: 'Available' },
    { id: 'VEH-004', no: 'CG-07-AK-2190', trans: 'Durg Mandi Fleet Services', type: 'Farm Pickup', cap: 8, drv: 'Mahendra Sahu', phone: '9425223344', cold: false, util: 84, st: 'Available' },
    { id: 'VEH-005', no: 'MH-12-TR-5581', trans: 'Sahyadri Cold-Chain Pvt Ltd', type: 'Reefer Cold-Chain', cap: 18, drv: 'Pravin Pawar', phone: '9822667788', cold: true, util: 90, st: 'In Transit' },
    { id: 'VEH-006', no: 'UK-07-CB-1104', trans: 'Himalayan Grain Movers', type: 'Bulk Grain Truck', cap: 22, drv: 'Suresh Bisht', phone: '9412119988', cold: false, util: 74, st: 'Available' },
    { id: 'VEH-007', no: 'CG-04-MN-6320', trans: 'Chhattisgarh Bulk Carriers', type: 'Container Trailer', cap: 28, drv: 'Dinesh Verma', phone: '9826778899', cold: false, util: 82, st: 'Available' },
    { id: 'VEH-008', no: 'MP-09-KL-3411', trans: 'Malwa Express Freight', type: 'Farm Pickup', cap: 10, drv: 'Arjun Patidar', phone: '9827990011', cold: false, util: 65, st: 'Maintenance' },
  ];

  vehicleSeeds.forEach((v) => {
    ops.push({
      collection: 'vehicles',
      id: v.id,
      data: {
        ...base,
        id: v.id,
        vehicleNo: v.no,
        transporterName: v.trans,
        vehicleType: v.type,
        capacityMt: v.cap,
        driverName: v.drv,
        driverPhone: v.phone,
        coldChainEquipped: v.cold,
        utilisationPercent: v.util,
        status: v.st,
      },
    });
  });

  const movTypes: Array<'Farm-to-Warehouse' | 'Warehouse-to-Plant' | 'Cold-Chain' | 'Perishable Movement' | 'Commodity Bulk'> = [
    'Commodity Bulk', 'Cold-Chain', 'Farm-to-Warehouse', 'Warehouse-to-Plant', 'Perishable Movement',
  ];
  const shipRoutes = [
    ['Raipur Silo Hub', 'Nagpur MIHAN'], ['Abhanpur Farms', 'Raipur Silo Hub'],
    ['Nagpur Cold Storage', 'Pune Retail Hub'], ['Indore Dewas Hub', 'Bhilai Depot'],
    ['Dehradun Valley', 'Indore Dewas Hub'], ['Patan Farms', 'Durg Depot'],
  ];

  for (let i = 0; i < 10; i++) {
    const veh = vehicleSeeds[i % vehicleSeeds.length];
    const route = shipRoutes[i % shipRoutes.length];
    const weight = 12 + (i % 4) * 4;
    const dist = 180 + i * 65;
    const freight = Math.round(dist * 48 + weight * 220);
    const shStatus = i < 6 ? 'Completed' : i === 6 ? 'Delayed' : i < 9 ? 'In Transit' : 'Pending';
    const shipId = `SHP-${String(i + 1).padStart(3, '0')}`;
    ops.push({
      collection: 'shipments',
      id: shipId,
      data: {
        ...base,
        id: shipId,
        shipmentNo: `SHP-2026-${701 + i}`,
        movementType: movTypes[i % movTypes.length],
        referenceNo: i % 2 === 0 ? `SO-2026-${9001 + i}` : `PO-2026-${8001 + i}`,
        vehicleId: veh.id,
        vehicleNo: veh.no,
        transporterName: veh.trans,
        driverName: veh.drv,
        origin: route[0],
        destination: route[1],
        cargoMaterial: materialSeeds[i % 12].name,
        weightMt: weight,
        distanceKm: dist,
        freightCostInr: freight,
        challanNo: `DC-2026-${410 + i}`,
        ewayBillNo: `EWB-381092${4410 + i}`,
        podUploaded: shStatus === 'Completed',
        dispatchDate: dateOffset(-10 + i),
        expectedArrival: shStatus === 'Delayed' ? dateOffset(-1) : dateOffset(2 + (i % 3)),
        freightPaid: shStatus === 'Completed',
        status: shStatus,
      },
    });
  }

  // 14. 12 Invoices, 8 Payments, 8 Expenses, 12 GL Accounts
  for (let i = 0; i < 12; i++) {
    const isSales = i < 6;
    const sub = isSales ? 320000 + i * 85000 : 210000 + i * 65000;
    const gst = Math.round(sub * 0.05);
    const total = sub + gst;
    const paid = i < 4 || (i >= 6 && i < 10) ? total : i === 4 ? Math.round(total * 0.5) : 0;
    const invId = `FINV-${String(i + 1).padStart(3, '0')}`;
    ops.push({
      collection: 'invoices',
      id: invId,
      data: {
        ...base,
        id: invId,
        invoiceNo: isSales ? `SINV-2026-${101 + i}` : `PINV-2026-${201 + i}`,
        invoiceType: isSales ? 'Sales Invoice' : 'Purchase Invoice',
        referenceId: isSales ? `SO-${String(i + 1).padStart(3, '0')}` : `PO-${String(i - 5).padStart(3, '0')}`,
        referenceNo: isSales ? `SO-2026-${9001 + i}` : `PO-2026-${8001 + (i - 6)}`,
        partyId: isSales ? `CUS-${String(i + 1).padStart(3, '0')}` : `SUP-${String(i - 5).padStart(3, '0')}`,
        partyName: isSales ? customerSeeds[i].name : supplierSeeds[i - 6].name,
        subtotalInr: sub,
        gstAmountInr: gst,
        totalAmountInr: total,
        paidAmountInr: paid,
        dueDate: i === 5 || i === 11 ? dateOffset(-4) : dateOffset(15 + i * 2),
        invoiceDate: dateOffset(-20 + i),
        status: paid >= total ? 'Completed' : i === 5 || i === 11 ? 'Delayed' : paid > 0 ? 'Approved' : 'Pending',
      },
    });

    if (i < 8 && paid > 0) {
      const payId = `PAY-${String(i + 1).padStart(3, '0')}`;
      ops.push({
        collection: 'payments',
        id: payId,
        data: {
          ...base,
          id: payId,
          paymentNo: `PAY-2026-${301 + i}`,
          paymentType: isSales ? 'Customer Receipt' : 'Supplier Payment',
          invoiceId: invId,
          invoiceNo: isSales ? `SINV-2026-${101 + i}` : `PINV-2026-${201 + i}`,
          partyId: isSales ? `CUS-${String(i + 1).padStart(3, '0')}` : `SUP-${String(i - 5).padStart(3, '0')}`,
          partyName: isSales ? customerSeeds[i].name : supplierSeeds[Math.max(0, i - 6)].name,
          amountInr: paid,
          paymentMethod: i % 2 === 0 ? 'RTGS' : 'NEFT',
          referenceUtr: `UTR902817${500 + i}`,
          paymentDate: dateOffset(-12 + i),
          status: 'Completed',
        },
      });
    }
  }

  const expenseSeeds = [
    { cat: 'Cold Storage Power & Refrigeration', cc: 'CC-WH-NGP', desc: 'MIHAN Cold Storage 3-Phase Electricity Tariff', amt: 184000, bud: 220000, st: 'Approved' },
    { cat: 'Mandi Cess & Brokerage', cc: 'CC-PROC-RPR', desc: 'Raipur & Indore APMC Mandi Statutory Fee', amt: 92500, bud: 120000, st: 'Approved' },
    { cat: 'Fleet Diesel & Toll', cc: 'CC-LOG-IND', desc: 'Inter-state grain haulage diesel & FASTag batch', amt: 146000, bud: 175000, st: 'Approved' },
    { cat: 'Milling Plant Maintenance', cc: 'CC-MFG-RPR', desc: 'Sortex optical sensor calibration & rubber rolls', amt: 68000, bud: 85000, st: 'Approved' },
    { cat: 'Agronomy Extension Camps', cc: 'CC-FARM-CG', desc: 'Farmer soil-testing & Kharif advisory camps', amt: 45000, bud: 60000, st: 'Pending' },
    { cat: 'QMS Lab Reagents', cc: 'CC-QMS-LAB', desc: 'Aflatoxin & moisture analyzer calibration kits', amt: 38500, bud: 50000, st: 'Approved' },
    { cat: 'Packaging & Fumigation', cc: 'CC-WH-RPR', desc: 'Phosphine silo fumigation & moisture barriers', amt: 54000, bud: 70000, st: 'Approved' },
    { cat: 'GST & Audit Consultancy', cc: 'CC-FIN-CORP', desc: 'Quarterly statutory e-invoicing compliance', amt: 62000, bud: 75000, st: 'Pending' },
  ];

  expenseSeeds.forEach((e, idx) => {
    const id = `EXP-${String(idx + 1).padStart(3, '0')}`;
    ops.push({
      collection: 'expenses',
      id,
      data: {
        ...base,
        id,
        expenseNo: `EXP-2026-${101 + idx}`,
        category: e.cat,
        costCenter: e.cc,
        description: e.desc,
        amountInr: e.amt,
        budgetLimitInr: e.bud,
        expenseDate: dateOffset(-15 + idx * 2),
        approvedBy: e.st === 'Approved' ? 'CA Nidhi Agarwal' : '',
        status: e.st,
      },
    });
  });

  const glAccounts = [
    { code: '1010', name: 'HDFC Corporate Cash & Bank', type: 'Asset', cc: 'CORP', open: 12500000, dr: 4850000, cr: 3120000, bud: 15000000 },
    { code: '1120', name: 'Accounts Receivable (Trade Debtors)', type: 'Asset', cc: 'SALES', open: 6400000, dr: 5200000, cr: 3900000, bud: 8000000 },
    { code: '1210', name: 'Agricultural Inventory Asset', type: 'Asset', cc: 'INV', open: 18400000, dr: 9100000, cr: 6200000, bud: 25000000 },
    { code: '1410', name: 'Silos, Cold Storage & Milling Plant', type: 'Asset', cc: 'CAPEX', open: 42000000, dr: 0, cr: 0, bud: 45000000 },
    { code: '2010', name: 'Accounts Payable (Vendors & Farmers)', type: 'Liability', cc: 'PROC', open: 4200000, dr: 3100000, cr: 4600000, bud: 6000000 },
    { code: '2150', name: 'GST Output & Input Net Liability', type: 'Liability', cc: 'TAX', open: 480000, dr: 320000, cr: 510000, bud: 750000 },
    { code: '3010', name: 'Share Capital & Retained Earnings', type: 'Equity', cc: 'CORP', open: 62000000, dr: 0, cr: 0, bud: 62000000 },
    { code: '4010', name: 'Domestic Grain & Processed Food Sales', type: 'Revenue', cc: 'SALES', open: 0, dr: 0, cr: 19450000, bud: 28000000 },
    { code: '4020', name: 'Commodity Trading Margin Revenue', type: 'Revenue', cc: 'TRADING', open: 0, dr: 0, cr: 2840000, bud: 4000000 },
    { code: '5010', name: 'Cost of Goods Sold (Agri Procurement)', type: 'Expense', cc: 'PROC', open: 0, dr: 13250000, cr: 0, bud: 18500000 },
    { code: '5120', name: 'Cold-Chain & Freight Logistics Cost', type: 'Expense', cc: 'LOG', open: 0, dr: 1640000, cr: 0, bud: 2200000 },
    { code: '5210', name: 'Milling, Power & Warehouse OpEx', type: 'Expense', cc: 'OPS', open: 0, dr: 1180000, cr: 0, bud: 1500000 },
  ];

  glAccounts.forEach((a, idx) => {
    const id = `ACC-${a.code}`;
    const closing =
      a.type === 'Asset' || a.type === 'Expense'
        ? a.open + a.dr - a.cr
        : a.open + a.cr - a.dr;
    ops.push({
      collection: 'accounts',
      id,
      data: {
        ...base,
        id,
        accountCode: a.code,
        accountName: a.name,
        accountType: a.type,
        costCenter: a.cc,
        openingBalanceInr: a.open,
        debitInr: a.dr,
        creditInr: a.cr,
        closingBalanceInr: closing,
        budgetInr: a.bud,
      },
    });
  });

  // 15. 4 Forecasts
  const forecastSeeds = [
    { id: 'FC-001', matId: 'MAT-002', name: 'Silky Sortex Swarna Rice', method: 'Exponential Smoothing', hist: [190, 210, 205, 225, 240, 260, 255, 275, 290, 310, 305, 325], fc: [318, 326, 334, 342], eoq: 215, rop: 160, ss: 45, mape: 5.4 },
    { id: 'FC-002', matId: 'MAT-004', name: 'Chakki Fresh Sharbati Atta', method: 'Weighted Moving Average', hist: [130, 142, 138, 150, 162, 155, 168, 174, 180, 192, 188, 204], fc: [198, 204, 211, 218], eoq: 180, rop: 125, ss: 38, mape: 4.8 },
    { id: 'FC-003', matId: 'MAT-006', name: 'Aged 1121 Basmati Rice (25kg)', method: 'Seasonal Index', hist: [95, 105, 115, 128, 120, 102, 98, 110, 132, 148, 142, 124], fc: [118, 125, 138, 145], eoq: 140, rop: 95, ss: 30, mape: 6.2 },
    { id: 'FC-004', matId: 'MAT-016', name: 'DAP 18-46-0 Fertiliser (50kg)', method: 'Moving Average', hist: [620, 680, 740, 810, 890, 950, 820, 760, 840, 920, 980, 910], fc: [936, 936, 936, 936], eoq: 480, rop: 650, ss: 180, mape: 7.1 },
  ];

  forecastSeeds.forEach((f) => {
    ops.push({
      collection: 'forecasts',
      id: f.id,
      data: {
        ...base,
        id: f.id,
        forecastCode: f.id,
        materialId: f.matId,
        materialName: f.name,
        method: f.method,
        horizonMonths: 4,
        alpha: 0.35,
        historicalSeries: f.hist,
        forecastSeries: f.fc,
        eoq: f.eoq,
        reorderPoint: f.rop,
        safetyStock: f.ss,
        mapePercent: f.mape,
        generatedDate: dateOffset(-1),
      },
    });
  });

  // 16. Notifications (Realistic operational alerts)
  const notifSeeds = [
    { id: 'NTF-001', title: 'Near-Expiry Batch: Fresh Cold-Chain Tomatoes', message: 'Batch B26-FRT-TO-21 at Nagpur MIHAN Cold Storage expires in 9 days. Prioritise FEFO dispatch.', cat: 'Near-Expiry', sev: 'Critical', mod: 'AG07', ref: 'BAT-012' },
    { id: 'NTF-002', title: 'Low Inventory Alert: DAP 18-46-0 Fertiliser', message: 'Available stock (660 PCS) at Durg Depot fell below reorder threshold (700 PCS).', cat: 'Low Inventory', sev: 'Warning', mod: 'AG07', ref: 'INV-016' },
    { id: 'NTF-003', title: 'Pending PO Approval: PO-2026-8011', message: 'High-value purchase order exceeding ₹5,00,000 awaits Procurement/Finance approval.', cat: 'Pending Approval', sev: 'Warning', mod: 'AG05', ref: 'PO-011' },
    { id: 'NTF-004', title: 'Quality Rejection NCR: GRN-2026-308', message: 'Incoming lot quarantined in QMS due to 16.8% moisture & 3.2% foreign matter.', cat: 'Quality Rejection', sev: 'Critical', mod: 'AG09', ref: 'QI-008' },
    { id: 'NTF-005', title: 'Delayed Shipment: SHP-2026-707', message: 'Shipment from Raipur Silo Hub to Nagpur MIHAN is 1 day overdue.', cat: 'Delayed Shipment', sev: 'Warning', mod: 'AG12', ref: 'SHP-007' },
    { id: 'NTF-006', title: 'Contract Expiry Approaching: CTR-2026-502', message: 'Commodity sales contract for Basmati Rice expires in 6 days.', cat: 'Contract Expiry', sev: 'Info', mod: 'AG06', ref: 'CNT-002' },
    { id: 'NTF-007', title: 'Overdue Customer Payment: SINV-2026-106', message: 'Durg-Bhilai Grain Dealers Assoc. invoice is 4 days past due date.', cat: 'Payment Due', sev: 'Warning', mod: 'AG13', ref: 'FINV-006' },
  ];

  notifSeeds.forEach((n, idx) => {
    ops.push({
      collection: 'notifications',
      id: n.id,
      data: {
        ...base,
        id: n.id,
        title: n.title,
        message: n.message,
        category: n.cat,
        severity: n.sev,
        moduleCode: n.mod,
        referenceId: n.ref,
        read: idx > 4,
        timestampIso: isoOffset(-idx * 4),
      },
    });
  });

  // 17. Initial Audit Logs
  ops.push({
    collection: 'audit_logs',
    id: 'AUD-INIT-001',
    data: {
      ...base,
      id: 'AUD-INIT-001',
      module: 'System Governance',
      action: 'INITIALIZE_DEMO_DATA',
      entityType: 'TenantConfig',
      entityId: 'agrosphere_seed',
      summary: `Provisioned AgroSphere Industries Pvt. Ltd. demonstration dataset (20 farmers, 10 suppliers, 15 POs, 10 SOs, 5 warehouses).`,
      actorUid,
      actorName,
      actorRole: 'System Administrator',
      timestampIso: isoOffset(0),
    },
  });

  // 18. Seed Marker
  ops.push({
    collection: 'config',
    id: 'agrosphere_seed',
    data: {
      ...base,
      id: 'agrosphere_seed',
      seeded: true,
      companyName: COMPANY_NAME,
      seededAtIso: isoOffset(0),
    },
  });

  await runWriteBatchOperations(ops);
}
