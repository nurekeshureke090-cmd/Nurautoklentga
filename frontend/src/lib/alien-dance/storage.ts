/**
 * Keeps the Alien Dance work (settings, cut-out pose PNGs, backgrounds, uploaded music)
 * in IndexedDB so a page refresh does not lose a long Flow run.
 */
const DB = 'nurauto-alien-dance';
const STORE = 'assets';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB ochilmadi'));
  });
}

async function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await open();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const t = db.transaction(STORE, mode);
      const req = run(t.objectStore(STORE));
      t.oncomplete = () => resolve(req ? req.result : undefined);
      t.onerror = () => reject(t.error);
    });
  } finally { db.close(); }
}

export const alienStore = {
  get: <T>(key: string) => tx<T>('readonly', (s) => s.get(key) as IDBRequest<T>),
  put: (key: string, value: unknown) => tx('readwrite', (s) => { s.put(value, key); }),
  del: (key: string) => tx('readwrite', (s) => { s.delete(key); }),
  keys: () => tx<IDBValidKey[]>('readonly', (s) => s.getAllKeys()).then((k) => (k ?? []).map(String)),
  clear: () => tx('readwrite', (s) => { s.clear(); }),
};
