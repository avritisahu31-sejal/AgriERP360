import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { ROLE_CAPABILITIES } from '../config/roles';
import {
  auth,
  BOOTSTRAP_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  TENANT_ID,
} from '../services/firebase';
import { ActorContext, subscribeTenantCollection } from '../services/erpService';
import { isDatabaseSeeded, seedDemoDatabase } from '../services/seedData';
import {
  Account,
  AppNotification,
  AuditLog,
  BillOfMaterials,
  Commodity,
  CommodityContract,
  Crop,
  CropCycle,
  Customer,
  Delivery,
  Expense,
  Farm,
  Farmer,
  Forecast,
  GoodsReceipt,
  InventoryBalance,
  InventoryBatch,
  Invoice,
  Material,
  ModuleCode,
  Payment,
  ProductionOrder,
  PurchaseOrder,
  PurchaseRequisition,
  QualityInspection,
  Quotation,
  RoleDefinition,
  SalesOrder,
  Shipment,
  StaffRosterEntry,
  StorageBin,
  Supplier,
  UserProfile,
  UserRole,
  Vehicle,
  Warehouse,
} from '../types/erp';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface ErpDataState {
  farmers: Farmer[];
  farms: Farm[];
  crops: Crop[];
  cropCycles: CropCycle[];
  suppliers: Supplier[];
  customers: Customer[];
  commodities: Commodity[];
  commodityContracts: CommodityContract[];
  materials: Material[];
  purchaseRequisitions: PurchaseRequisition[];
  quotations: Quotation[];
  purchaseOrders: PurchaseOrder[];
  goodsReceipts: GoodsReceipt[];
  qualityInspections: QualityInspection[];
  inventory: InventoryBalance[];
  inventoryBatches: InventoryBatch[];
  warehouses: Warehouse[];
  storageBins: StorageBin[];
  boms: BillOfMaterials[];
  productionOrders: ProductionOrder[];
  salesOrders: SalesOrder[];
  deliveries: Delivery[];
  vehicles: Vehicle[];
  shipments: Shipment[];
  invoices: Invoice[];
  payments: Payment[];
  expenses: Expense[];
  accounts: Account[];
  forecasts: Forecast[];
  auditLogs: AuditLog[];
  notifications: AppNotification[];
  roles: RoleDefinition[];
  staffRoster: StaffRosterEntry[];
}

const EMPTY_DATA: ErpDataState = {
  farmers: [],
  farms: [],
  crops: [],
  cropCycles: [],
  suppliers: [],
  customers: [],
  commodities: [],
  commodityContracts: [],
  materials: [],
  purchaseRequisitions: [],
  quotations: [],
  purchaseOrders: [],
  goodsReceipts: [],
  qualityInspections: [],
  inventory: [],
  inventoryBatches: [],
  warehouses: [],
  storageBins: [],
  boms: [],
  productionOrders: [],
  salesOrders: [],
  deliveries: [],
  vehicles: [],
  shipments: [],
  invoices: [],
  payments: [],
  expenses: [],
  accounts: [],
  forecasts: [],
  auditLogs: [],
  notifications: [],
  roles: [],
  staffRoster: [],
};

interface ErpContextValue {
  user: User | null;
  userProfile: UserProfile | null;
  activeRole: UserRole;
  setActiveRole: (role: UserRole) => void;
  authReady: boolean;
  dataLoading: boolean;
  seeding: boolean;
  authError: string | null;
  darkMode: boolean;
  toggleDarkMode: () => void;
  activeModule: ModuleCode;
  navigateTo: (code: ModuleCode) => void;
  data: ErpDataState;
  actor: ActorContext;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  reseedDemoData: () => Promise<void>;
  toasts: ToastMessage[];
  notify: (type: ToastMessage['type'], text: string) => void;
  dismissToast: (id: string) => void;
}

const ErpContext = createContext<ErpContextValue | null>(null);

const DEFAULT_DIRECT_PROFILE: UserProfile = {
  uid: 'local-admin',
  employeeId: 'EMP-1001',
  displayName: 'Arjun Deshmukh',
  role: 'System Administrator',
  department: 'Corporate IT & Governance',
  active: true,
  approvalLimit: ROLE_CAPABILITIES['System Administrator'].approvalLimitInr,
  tenantId: TENANT_ID,
  createdBy: 'local-admin',
};

export const ErpProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(DEFAULT_DIRECT_PROFILE);
  const [activeRole, setActiveRole] = useState<UserRole>('System Administrator');
  const [authReady, setAuthReady] = useState(false);
  const [profileReady, setProfileReady] = useState(false);
  const [dataLoading, setDataLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [darkMode, setDarkMode] = useState(false);
  const [activeModule, setActiveModule] = useState<ModuleCode>('AG00');
  const [data, setData] = useState<ErpDataState>(EMPTY_DATA);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (type: ToastMessage['type'], text: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  const toggleDarkMode = useCallback(() => {
    setDarkMode((prev) => !prev);
  }, []);

  const navigateTo = useCallback((code: ModuleCode) => {
    setActiveModule(code);
  }, []);

  // Ensure user profile + private PII doc + initial demo seed
  const bootstrapUserAndSeed = useCallback(
    async (firebaseUser: User) => {
      setProfileReady(false);
      setDataLoading(true);
      try {
        const userRef = doc(db, 'users', firebaseUser.uid);
        let snap;
        try {
          snap = await getDoc(userRef);
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `users/${firebaseUser.uid}`);
        }

        const isBootstrap =
          firebaseUser.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();
        const assignedRole: UserRole = isBootstrap
          ? 'System Administrator'
          : 'Agribusiness Manager';

        let profile: UserProfile;
        if (!snap.exists()) {
          const cap = ROLE_CAPABILITIES[assignedRole];
          profile = {
            uid: firebaseUser.uid,
            employeeId: isBootstrap ? 'EMP-1001' : `EMP-${firebaseUser.uid.slice(0, 5).toUpperCase()}`,
            displayName: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Enterprise User',
            role: assignedRole,
            department: cap.department,
            active: true,
            approvalLimit: cap.approvalLimitInr,
            tenantId: TENANT_ID,
            createdBy: firebaseUser.uid,
          };
          try {
            await setDoc(userRef, {
              ...profile,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            await setDoc(doc(db, 'users', firebaseUser.uid, 'private', 'contact'), {
              uid: firebaseUser.uid,
              email: firebaseUser.email || 'user@agrosphere.in',
              phone: '+91 98260 00000',
              address: 'AgroSphere Corporate Hub, Raipur, Chhattisgarh',
              tenantId: TENANT_ID,
              createdBy: firebaseUser.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch (err) {
            handleFirestoreError(err, OperationType.CREATE, `users/${firebaseUser.uid}`);
          }
        } else {
          profile = snap.data() as UserProfile;
        }

        setUserProfile(profile);
        setActiveRole(profile.role);
        setProfileReady(true);

        // Seed demo dataset if not yet present
        const alreadySeeded = await isDatabaseSeeded();
        if (!alreadySeeded) {
          setSeeding(true);
          await seedDemoDatabase(firebaseUser.uid, profile.displayName);
          setSeeding(false);
          notify('success', 'Loaded AgroSphere Industries demonstration dataset.');
        }
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Failed to initialize user workspace.');
      } finally {
        setDataLoading(false);
      }
    },
    [notify]
  );

  const bootstrapDirectWorkspace = useCallback(async () => {
    setProfileReady(false);
    setDataLoading(true);
    try {
      setUserProfile(DEFAULT_DIRECT_PROFILE);
      setActiveRole('System Administrator');
      const alreadySeeded = await isDatabaseSeeded();
      if (!alreadySeeded) {
        setSeeding(true);
        await seedDemoDatabase(DEFAULT_DIRECT_PROFILE.uid, DEFAULT_DIRECT_PROFILE.displayName);
        setSeeding(false);
      }
      setProfileReady(true);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Failed to initialize workspace.');
    } finally {
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        setAuthError(null);
        void bootstrapUserAndSeed(firebaseUser);
      } else {
        setAuthError(null);
        setData(EMPTY_DATA);
        void bootstrapDirectWorkspace();
      }
    });
    return () => unsub();
  }, [bootstrapUserAndSeed, bootstrapDirectWorkspace]);

  // Attach real-time subscriptions once workspace mode & profile are ready
  useEffect(() => {
    if (!authReady || !profileReady) return;

    const updateSlice = <K extends keyof ErpDataState>(key: K) => (items: ErpDataState[K]) => {
      setData((prev) => ({ ...prev, [key]: items }));
    };

    const unsubs = [
      subscribeTenantCollection<Farmer>('farmers', updateSlice('farmers')),
      subscribeTenantCollection<Farm>('farms', updateSlice('farms')),
      subscribeTenantCollection<Crop>('crops', updateSlice('crops')),
      subscribeTenantCollection<CropCycle>('crop_cycles', updateSlice('cropCycles')),
      subscribeTenantCollection<Supplier>('suppliers', updateSlice('suppliers')),
      subscribeTenantCollection<Customer>('customers', updateSlice('customers')),
      subscribeTenantCollection<Commodity>('commodities', updateSlice('commodities')),
      subscribeTenantCollection<CommodityContract>('commodity_contracts', updateSlice('commodityContracts')),
      subscribeTenantCollection<Material>('materials', updateSlice('materials')),
      subscribeTenantCollection<PurchaseRequisition>('purchase_requisitions', updateSlice('purchaseRequisitions')),
      subscribeTenantCollection<Quotation>('quotations', updateSlice('quotations')),
      subscribeTenantCollection<PurchaseOrder>('purchase_orders', updateSlice('purchaseOrders')),
      subscribeTenantCollection<GoodsReceipt>('goods_receipts', updateSlice('goodsReceipts')),
      subscribeTenantCollection<QualityInspection>('quality_inspections', updateSlice('qualityInspections')),
      subscribeTenantCollection<InventoryBalance>('inventory', updateSlice('inventory')),
      subscribeTenantCollection<InventoryBatch>('inventory_batches', updateSlice('inventoryBatches')),
      subscribeTenantCollection<Warehouse>('warehouses', updateSlice('warehouses')),
      subscribeTenantCollection<StorageBin>('storage_bins', updateSlice('storageBins')),
      subscribeTenantCollection<BillOfMaterials>('bills_of_materials', updateSlice('boms')),
      subscribeTenantCollection<ProductionOrder>('production_orders', updateSlice('productionOrders')),
      subscribeTenantCollection<SalesOrder>('sales_orders', updateSlice('salesOrders')),
      subscribeTenantCollection<Delivery>('deliveries', updateSlice('deliveries')),
      subscribeTenantCollection<Vehicle>('vehicles', updateSlice('vehicles')),
      subscribeTenantCollection<Shipment>('shipments', updateSlice('shipments')),
      subscribeTenantCollection<Invoice>('invoices', updateSlice('invoices')),
      subscribeTenantCollection<Payment>('payments', updateSlice('payments')),
      subscribeTenantCollection<Expense>('expenses', updateSlice('expenses')),
      subscribeTenantCollection<Account>('accounts', updateSlice('accounts')),
      subscribeTenantCollection<Forecast>('forecasts', updateSlice('forecasts')),
      subscribeTenantCollection<AuditLog>('audit_logs', updateSlice('auditLogs')),
      subscribeTenantCollection<AppNotification>('notifications', updateSlice('notifications')),
      subscribeTenantCollection<RoleDefinition>('roles', updateSlice('roles')),
      subscribeTenantCollection<StaffRosterEntry>('staff_roster', updateSlice('staffRoster')),
    ];

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, user?.uid, profileReady]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
      setAuthError(msg);
      notify('error', msg);
    }
  }, [notify]);

  const logout = useCallback(async () => {
    await signOut(auth);
    setActiveModule('AG00');
  }, []);

  const reseedDemoData = useCallback(async () => {
    const actorUid = user?.uid || DEFAULT_DIRECT_PROFILE.uid;
    const actorName = userProfile?.displayName || DEFAULT_DIRECT_PROFILE.displayName;
    setSeeding(true);
    try {
      await seedDemoDatabase(actorUid, actorName);
      notify(
        'success',
        user
          ? 'Demonstration records refreshed in Firestore.'
          : 'Demonstration records refreshed in workspace.'
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to refresh demo data.');
    } finally {
      setSeeding(false);
    }
  }, [user, userProfile, notify]);

  const actor: ActorContext = useMemo(
    () => ({
      uid: user?.uid || DEFAULT_DIRECT_PROFILE.uid,
      displayName: userProfile?.displayName || user?.displayName || DEFAULT_DIRECT_PROFILE.displayName,
      role: activeRole,
    }),
    [user, userProfile, activeRole]
  );

  const value: ErpContextValue = {
    user,
    userProfile,
    activeRole,
    setActiveRole,
    authReady,
    dataLoading,
    seeding,
    authError,
    darkMode,
    toggleDarkMode,
    activeModule,
    navigateTo,
    data,
    actor,
    signInWithGoogle,
    logout,
    reseedDemoData,
    toasts,
    notify,
    dismissToast,
  };

  return <ErpContext.Provider value={value}>{children}</ErpContext.Provider>;
};

export function useErp(): ErpContextValue {
  const ctx = useContext(ErpContext);
  if (!ctx) throw new Error('useErp must be used inside ErpProvider');
  return ctx;
}
