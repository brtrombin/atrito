const DATABASE = 'atrito-reader';
const STORE = 'documents';
const EDITION_KEY = 'latest-edition';
const METRICS_KEY = 'dashboard-metrics';
const SAVED_PREFIX = 'saved:';

type StoredDocument<T> = { key: string; value: T; updatedAt: string };

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'key' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function read<T>(key: string): Promise<T | null> {
  try {
    const db = await openDatabase();
    return await new Promise((resolve, reject) => {
      const request = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
      request.onsuccess = () => resolve((request.result as StoredDocument<T> | undefined)?.value ?? null);
      request.onerror = () => reject(request.error);
    });
  } catch { return null; }
}

async function write<T>(key: string, value: T): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE, 'readwrite');
      transaction.objectStore(STORE).put({ key, value, updatedAt: new Date().toISOString() });
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  } catch { /* Private browsing or quota limits should not break online reading. */ }
}

async function remove(key: string): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE, 'readwrite');
      transaction.objectStore(STORE).delete(key);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  } catch { /* Keep the UI usable if local storage is unavailable. */ }
}

async function listSaved<T>(): Promise<T[]> {
  try {
    const db = await openDatabase();
    return await new Promise((resolve, reject) => {
      const request = db.transaction(STORE, 'readonly').objectStore(STORE).getAll();
      request.onsuccess = () => resolve((request.result as Array<StoredDocument<T>>)
        .filter(item => item.key.startsWith(SAVED_PREFIX))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .map(item => item.value));
      request.onerror = () => reject(request.error);
    });
  } catch { return []; }
}

export const offlineLibrary = {
  getEdition: <T>() => read<T>(EDITION_KEY),
  saveEdition: <T>(edition: T) => write(EDITION_KEY, edition),
  getMetrics: <T>() => read<T>(METRICS_KEY),
  saveMetrics: <T>(metrics: T) => write(METRICS_KEY, metrics),
  getSaved: listSaved,
  saveArticle: <T extends { id: string }>(article: T) => write(SAVED_PREFIX + article.id, article),
  removeArticle: (id: string) => remove(SAVED_PREFIX + id),
};
