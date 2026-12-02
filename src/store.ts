/** Keeps the inserted disc (as a packed .pdisc blob) in this browser's IndexedDB. Nothing leaves the device. */

const DB_NAME = 'pocket-disc';
const STORE = 'kv';
const KEY = 'current';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export const saveCurrent = (blob: Blob) => run('readwrite', (s) => s.put(blob, KEY)).then(() => undefined);
export const loadCurrent = () => run<Blob | undefined>('readonly', (s) => s.get(KEY));
export const clearCurrent = () => run('readwrite', (s) => s.delete(KEY)).then(() => undefined);
