export interface PendingChange {
  id: string;
  createdAt: string;
  endpoint: string;
  method: string;
  payload: unknown;
  status: 'pending' | 'failed';
  error?: string;
  ownerId?: string;
}

const DB_NAME = 'krek-offline';
const STORE = 'changes';
const DB_VERSION = 1;

function uid() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function withStore<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => void): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const store = tx.objectStore(STORE);
    fn(store);
    tx.oncomplete = () => resolve(undefined as T);
    tx.onerror = () => reject(tx.error);
  });
}

export async function queueOfflineChange(item: Omit<PendingChange, 'id' | 'createdAt' | 'status'> & { id?: string }) {
  const payload: PendingChange = {
    id: uid(),
    createdAt: new Date().toISOString(),
    status: 'pending',
    ...item,
  };

  await withStore('readwrite', (store) => {
    store.put(payload);
  });

  return payload;
}

// Employee actions retain their original version and confirmation. Reconnection
// never substitutes a newer version or another employee's session.
export async function queueYardChange(ownerId: string, endpoint: string, payload: { task_id: string; version: number; operation: string } & Record<string, unknown>) {
  return queueOfflineChange({ id: `yard:${ownerId}:${payload.task_id}:${payload.version}:${payload.operation}`,
    ownerId, endpoint, method: 'PATCH', payload });
}

let yardSync: Promise<void> | undefined;
export function syncYardChanges(ownerId: string, isCurrentOwner: () => boolean = () => true): Promise<void> {
  if (yardSync) return yardSync;
  yardSync = (async () => {
    const { api } = await import('./api');
    const changes = (await listOfflineChanges()).reverse();
    for (const item of changes) {
      if (!isCurrentOwner()) break;
      if (item.ownerId !== ownerId || !item.id.startsWith('yard:') || item.status !== 'pending') continue;
      try {
        await api(item.endpoint, { method: 'PATCH', body: item.payload, queueWhenOffline: false });
        await removeOfflineChange(item.id);
      } catch (error) {
        const status = (error as { status?: number }).status ?? 0;
        // Permission revocations and version conflicts require explicit review.
        // Network/server failures remain pending for a later reconnect.
        if (status >= 400 && status < 500) {
          const { getApiErrorMessage } = await import('./api-error');
          await markOfflineFailed(item.id, getApiErrorMessage(error));
        } else break;
      }
    }
  })().finally(() => { yardSync = undefined; });
  return yardSync;
}

export async function listOfflineChanges(): Promise<PendingChange[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const store = tx.objectStore(STORE);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as PendingChange[]).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    req.onerror = () => reject(req.error);
  });
}

export async function removeOfflineChange(id: string) {
  await withStore('readwrite', (store) => {
    store.delete(id);
  });
}

export async function markOfflineFailed(id: string, error: string) {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    const getReq = store.get(id);
    getReq.onsuccess = () => {
      const value = getReq.result as PendingChange | undefined;
      if (!value) {
        resolve();
        return;
      }
      value.status = 'failed';
      value.error = error;
      store.put(value);
    };
    getReq.onerror = () => reject(getReq.error);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearOfflineChanges() {
  await withStore('readwrite', (store) => {
    store.clear();
  });
}
