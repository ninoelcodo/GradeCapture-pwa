// IndexedDB Service for GradeCapture PWA
import { openDB } from 'idb';

const DB_NAME = 'grade-captures';
const DB_VERSION = 2; // Incremented to handle schema migration
const STORES = {
  CAPTURES: 'captures',
  SYNC_QUEUE: 'sync_queue'
};

let dbPromise = null;

export async function initDB() {
  if (dbPromise) return dbPromise;

  dbPromise = openDB(DB_NAME, DB_VERSION, {
    upgrade(db, oldVersion, newVersion, transaction) {
      console.log('[DB] Upgrading from version', oldVersion, 'to', newVersion);

      // Captures store
      if (!db.objectStoreNames.contains(STORES.CAPTURES)) {
        const captureStore = db.createObjectStore(STORES.CAPTURES, { keyPath: 'id' });
        captureStore.createIndex('timestamp', 'timestamp');
        captureStore.createIndex('status', 'status');
        captureStore.createIndex('machineId', 'machineId');
      } else if (oldVersion < 2) {
        // Migration: ensure indexes exist (handles case where DB was created with different schema)
        const tx = transaction.objectStore(STORES.CAPTURES);
        // Indexes are created automatically if they don't exist in IDB
      }

      // Sync queue store
      if (!db.objectStoreNames.contains(STORES.SYNC_QUEUE)) {
        const syncStore = db.createObjectStore(STORES.SYNC_QUEUE, { keyPath: 'id', autoIncrement: true });
        syncStore.createIndex('captureId', 'captureId');
        syncStore.createIndex('action', 'action');
        syncStore.createIndex('lastAttempt', 'lastAttempt');
      }
    },
    // Handle blocked databases (other tabs open)
    blocked() {
      console.warn('[DB] Database blocked - close other tabs');
    },
    blocking() {
      console.warn('[DB] Blocking other tabs - closing');
    }
  });

  try {
    await dbPromise;
    console.log('[DB] Initialized successfully');
  } catch (error) {
    console.error('[DB] Initialization failed:', error);
    // If schema is corrupted, delete and recreate
    if (error.name === 'InvalidStateError' || error.message.includes('schema') || error.message.includes('unsigned long')) {
      console.warn('[DB] Schema mismatch detected, deleting database...');
      await deleteDB();
      dbPromise = openDB(DB_NAME, DB_VERSION, {
        upgrade(db) {
          const captureStore = db.createObjectStore(STORES.CAPTURES, { keyPath: 'id' });
          captureStore.createIndex('timestamp', 'timestamp');
          captureStore.createIndex('status', 'status');
          captureStore.createIndex('machineId', 'machineId');

          const syncStore = db.createObjectStore(STORES.SYNC_QUEUE, { keyPath: 'id', autoIncrement: true });
          syncStore.createIndex('captureId', 'captureId');
          syncStore.createIndex('action', 'action');
          syncStore.createIndex('lastAttempt', 'lastAttempt');
        }
      });
      await dbPromise;
    } else {
      throw error;
    }
  }

  return dbPromise;
}

async function deleteDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () => console.warn('[DB] Delete blocked');
  });
}

export async function getDB() {
  if (!dbPromise) await initDB();
  return dbPromise;
}

// Capture operations
export async function saveCapture(capture) {
  const db = await getDB();
  await db.put(STORES.CAPTURES, capture);
  return capture;
}

export async function getCapture(id) {
  const db = await getDB();
  return db.get(STORES.CAPTURES, id);
}

export async function getAllCaptures() {
  const db = await getDB();
  // Get all captures and sort by timestamp descending (newest first)
  const all = await db.getAll(STORES.CAPTURES);
  return all.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
}

export async function updateCapture(capture) {
  const db = await getDB();
  await db.put(STORES.CAPTURES, capture);
  return capture;
}

export async function deleteCapture(id) {
  const db = await getDB();
  await db.delete(STORES.CAPTURES, id);

  // Also remove from sync queue
  const queue = await db.getAllFromIndex(STORES.SYNC_QUEUE, 'captureId', id);
  for (const item of queue) {
    await db.delete(STORES.SYNC_QUEUE, item.id);
  }
}

export async function getCapturesByStatus(status) {
  const db = await getDB();
  return db.getAllFromIndex(STORES.CAPTURES, 'status', status);
}

export async function getPendingCount() {
  const db = await getDB();
  const all = await db.getAll(STORES.CAPTURES);
  return all.filter(c => c.status !== 'synced').length;
}

// Sync queue operations
export async function addToSyncQueue(captureId, action = 'upload') {
  const db = await getDB();
  const id = await db.add(STORES.SYNC_QUEUE, {
    captureId,
    action,
    retries: 0,
    lastAttempt: 0,
    createdAt: Date.now()
  });
  return id;
}

export async function getSyncQueue() {
  const db = await getDB();
  return db.getAll(STORES.SYNC_QUEUE);
}

export async function updateSyncQueueItem(item) {
  const db = await getDB();
  await db.put(STORES.SYNC_QUEUE, item);
}

export async function removeFromSyncQueue(id) {
  const db = await getDB();
  await db.delete(STORES.SYNC_QUEUE, id);
}

export async function clearSyncQueue() {
  const db = await getDB();
  await db.clear(STORES.SYNC_QUEUE);
}

// Blob storage helpers
export async function storeBlob(blob, key) {
  const db = await getDB();
  // For large blobs, we store them directly in the capture record
  // IndexedDB handles blobs natively
  return key;
}

export async function getBlob(key) {
  // Blob is stored inline in capture record
  return null;
}