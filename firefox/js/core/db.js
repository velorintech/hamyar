// Hamyar: IndexedDB wrapper with an in-memory fallback.
// The fallback keeps unit tests and restricted environments working with the same API.

const DB_NAME = 'nexora';
const DB_VERSION = 2;
const STORE_NAMES = ['folders', 'bookmarks'];

const memory = new Map();
let dbPromise = null;

function hasIndexedDb() {
  return typeof indexedDB !== 'undefined' && indexedDB && typeof indexedDB.open === 'function';
}

function memoryStore(name) {
  if (!memory.has(name)) memory.set(name, new Map());
  return memory.get(name);
}

function ensureStores(db, tx) {
  for (const name of STORE_NAMES) {
    const store = db.objectStoreNames.contains(name)
      ? tx.objectStore(name)
      : db.createObjectStore(name, { keyPath: 'id' });
    // v2: records carry workspaceId so queries can filter by workspace
    if (!store.indexNames.contains('workspaceId')) store.createIndex('workspaceId', 'workspaceId');
  }
}

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      ensureStores(request.result, request.transaction);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('indexeddb open failed'));
  });
}

function realDb() {
  if (!hasIndexedDb()) return Promise.resolve(null);
  if (!dbPromise) {
    dbPromise = openDb().catch(() => {
      dbPromise = null;
      return null;
    });
  }
  return dbPromise;
}

function done(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('transaction failed'));
    tx.onabort = () => reject(tx.error || new Error('transaction aborted'));
  });
}

export async function dbGetAll(store) {
  const db = await realDb();
  if (!db) return [...memoryStore(store).values()].map((value) => structuredClone(value));
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readonly');
    const request = tx.objectStore(store).getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error || new Error('read failed'));
  });
}

export async function dbPut(store, value) {
  const db = await realDb();
  if (!db) {
    memoryStore(store).set(value.id, structuredClone(value));
    return;
  }
  const tx = db.transaction(store, 'readwrite');
  tx.objectStore(store).put(value);
  await done(tx);
}

export async function dbPutMany(store, values) {
  if (!values.length) return;
  const db = await realDb();
  if (!db) {
    const map = memoryStore(store);
    for (const value of values) map.set(value.id, structuredClone(value));
    return;
  }
  const tx = db.transaction(store, 'readwrite');
  const objectStore = tx.objectStore(store);
  for (const value of values) objectStore.put(value);
  await done(tx);
}

export async function dbDelete(store, key) {
  const db = await realDb();
  if (!db) {
    memoryStore(store).delete(key);
    return;
  }
  const tx = db.transaction(store, 'readwrite');
  tx.objectStore(store).delete(key);
  await done(tx);
}

export async function dbDeleteMany(store, keys) {
  if (!keys.length) return;
  const db = await realDb();
  if (!db) {
    const map = memoryStore(store);
    for (const key of keys) map.delete(key);
    return;
  }
  const tx = db.transaction(store, 'readwrite');
  const objectStore = tx.objectStore(store);
  for (const key of keys) objectStore.delete(key);
  await done(tx);
}

export async function dbClear(store) {
  const db = await realDb();
  if (!db) {
    memoryStore(store).clear();
    return;
  }
  const tx = db.transaction(store, 'readwrite');
  tx.objectStore(store).clear();
  await done(tx);
}
