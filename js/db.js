// Kleine Hülle um IndexedDB. Alle Daten bleiben lokal im Browser.
const NAME = 'rdapp';
const VERSION = 1;
export const STORES = ['dokumente', 'medikamente', 'massnahmen', 'pakete', 'logbuch', 'settings'];

let dbPromise;
function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const s of STORES) {
        if (!db.objectStoreNames.contains(s)) {
          db.createObjectStore(s, { keyPath: s === 'settings' ? 'key' : 'id' });
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function tx(store, mode, fn) {
  return open().then((db) => new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    let result;
    Promise.resolve(fn(s)).then((r) => { result = r; });
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  }));
}
const req2p = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

export const all = (store) => tx(store, 'readonly', (s) => req2p(s.getAll()));
export const get = (store, id) => tx(store, 'readonly', (s) => req2p(s.get(id)));
export const put = (store, obj) => tx(store, 'readwrite', (s) => { s.put(obj); return obj; });
export const del = (store, id) => tx(store, 'readwrite', (s) => { s.delete(id); });
export const clear = (store) => tx(store, 'readwrite', (s) => { s.clear(); });
export const putMany = (store, list) => tx(store, 'readwrite', (s) => { for (const o of list) s.put(o); });

export async function getSetting(key, fallback = null) {
  const r = await get('settings', key);
  return r ? r.value : fallback;
}
export const setSetting = (key, value) => put('settings', { key, value });

// Bittet den Browser, die Daten nicht automatisch zu löschen (wichtig auf iOS).
export async function requestPersist() {
  try {
    if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist();
  } catch (_) { /* egal */ }
  return false;
}
