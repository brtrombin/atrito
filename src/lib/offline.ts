const DB_NAME = "atrito-reader-v2";
const STORE = "editions";

type OfflineEdition = {
  issue_date: string;
  intro: string;
  section_editorials: Record<string, string>;
  articles: Array<{
    id: string; title: string; canonical_url: string; source_name: string;
    published_at: string; kind: string; section_key: string; summary: string; why_relevant: string;
  }>;
  cached_at: string;
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) {
        request.result.createObjectStore(STORE, { keyPath: "issue_date" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function cacheEdition(edition: Omit<OfflineEdition, "cached_at">) {
  try {
    if (!edition?.issue_date || !edition.articles?.length) return;
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      const store = tx.objectStore(STORE);
      store.put({ ...edition, cached_at: new Date().toISOString() });
      const all = store.getAll();
      all.onsuccess = () => {
        const rows = (all.result as OfflineEdition[]).sort((a, b) => b.issue_date.localeCompare(a.issue_date));
        rows.slice(20).forEach(row => store.delete(row.issue_date));
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Private browsing, quota errors or disabled IndexedDB should not break reading.
  }
}

export async function getOfflineEditions(): Promise<OfflineEdition[]> {
  try {
    const db = await openDb();
    const result = await new Promise<OfflineEdition[]>((resolve, reject) => {
      const request = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
      request.onsuccess = () => resolve((request.result as OfflineEdition[]).sort((a, b) => b.issue_date.localeCompare(a.issue_date)));
      request.onerror = () => reject(request.error);
    });
    db.close();
    return result;
  } catch {
    return [];
  }
}

export async function clearOfflineEditions() {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore storage errors during logout.
  }
}
