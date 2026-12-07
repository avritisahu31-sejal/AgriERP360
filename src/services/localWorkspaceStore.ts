import { TENANT_ID } from './firebase';

const STORAGE_KEY = 'agrierp_360_workspace_v1';

type DocRecord = Record<string, unknown> & { id: string; tenantId?: string };
type CollectionMap = Record<string, Record<string, DocRecord>>;
type Listener = (items: DocRecord[]) => void;

let store: CollectionMap | null = null;
const listeners = new Map<string, Set<Listener>>();

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function sanitizeValue(val: unknown): unknown {
  if (val === undefined) return undefined;
  if (val === null || typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
    return val;
  }
  if (Array.isArray(val)) {
    return val.map((item) => sanitizeValue(item));
  }
  if (isPlainObject(val)) {
    // Convert Firestore FieldValue sentinels (e.g. serverTimestamp) to ISO timestamp strings
    if ('_methodName' in val) {
      return new Date().toISOString();
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val)) {
      const cleaned = sanitizeValue(v);
      if (cleaned !== undefined) {
        out[k] = cleaned;
      }
    }
    return out;
  }
  return String(val);
}

function loadStore(): CollectionMap {
  if (store) return store;
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage.getItem(STORAGE_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw) as CollectionMap;
      if (isPlainObject(parsed)) {
        store = parsed;
        return store;
      }
    }
  } catch {
    // Fallback to fresh in-memory store if storage is unavailable or corrupted
  }
  store = {};
  return store;
}

function persistStore(): void {
  if (!store || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Keep in-memory state working even if localStorage quota is exceeded
  }
}

function getTenantItems(collectionName: string): DocRecord[] {
  const current = loadStore();
  const col = current[collectionName] || {};
  return Object.values(col).filter((doc) => doc.tenantId === TENANT_ID);
}

function emitCollection(collectionName: string): void {
  const set = listeners.get(collectionName);
  if (!set || set.size === 0) return;
  const items = getTenantItems(collectionName);
  set.forEach((cb) => cb(items));
}

export function isLocalWorkspaceSeeded(): boolean {
  const current = loadStore();
  return Boolean(current.config?.agrosphere_seed?.seeded);
}

export function subscribeLocalCollection<T extends { id: string }>(
  collectionName: string,
  onData: (items: T[]) => void
): () => void {
  const wrapped: Listener = (items) => {
    onData(items as unknown as T[]);
  };
  let set = listeners.get(collectionName);
  if (!set) {
    set = new Set<Listener>();
    listeners.set(collectionName, set);
  }
  set.add(wrapped);
  wrapped(getTenantItems(collectionName));

  return () => {
    const existingSet = listeners.get(collectionName);
    if (existingSet) {
      existingSet.delete(wrapped);
    }
  };
}

export function localCreateEntity(
  collectionName: string,
  id: string,
  data: Record<string, unknown>
): void {
  const current = loadStore();
  if (!current[collectionName]) {
    current[collectionName] = {};
  }
  const clean = sanitizeValue({ ...data, id }) as DocRecord;
  current[collectionName][id] = clean;
  persistStore();
  emitCollection(collectionName);
}

export function localUpdateEntity(
  collectionName: string,
  id: string,
  updates: Record<string, unknown>
): void {
  const current = loadStore();
  const existing = current[collectionName]?.[id];
  if (!existing) {
    throw new Error(`Record ${collectionName}/${id} not found.`);
  }
  const cleanUpdates = sanitizeValue(updates) as Record<string, unknown>;
  current[collectionName][id] = {
    ...existing,
    ...cleanUpdates,
    id: existing.id,
  };
  persistStore();
  emitCollection(collectionName);
}

export function localDeleteEntity(collectionName: string, id: string): void {
  const current = loadStore();
  if (current[collectionName]?.[id]) {
    delete current[collectionName][id];
    persistStore();
    emitCollection(collectionName);
  }
}

export function localRunWriteBatch(
  operations: Array<{ collection: string; id: string; data: Record<string, unknown> }>
): void {
  const current = loadStore();
  const touched = new Set<string>();
  for (const op of operations) {
    if (!current[op.collection]) {
      current[op.collection] = {};
    }
    const clean = sanitizeValue({
      ...op.data,
      id: op.id,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }) as DocRecord;
    current[op.collection][op.id] = clean;
    touched.add(op.collection);
  }
  persistStore();
  touched.forEach((colName) => emitCollection(colName));
}
