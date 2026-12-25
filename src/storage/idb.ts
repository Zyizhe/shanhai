import type { SaveData } from '@/types/game';

const DB_NAME = 'shanhai_yilinglu_db';
const DB_VERSION = 1;
const STORE_NAME = 'saves';
const PRIMARY_KEY = 'primary';
const BACKUP_KEY = 'backup_prev';
const LS_FALLBACK_KEY = 'shanhai_yilinglu_fallback_v1';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

function idbGet<T>(db: IDBDatabase, key: string): Promise<T | null> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(key);
    req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
    req.onerror = () => reject(req.error ?? new Error(`Read failed: ${key}`));
  });
}

function idbPut<T>(db: IDBDatabase, key: string, value: T): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error(`Write failed: ${key}`));
  });
}

export function isValidSaveData(candidate: unknown): candidate is SaveData {
  if (!candidate || typeof candidate !== 'object') return false;
  const obj = candidate as Partial<SaveData>;
  return (
    obj.schemaVersion === 1 &&
    Boolean(obj.player) &&
    Boolean(obj.currencies) &&
    Boolean(obj.spirits) &&
    Boolean(obj.formation) &&
    Array.isArray(obj.formation?.slots) &&
    Boolean(obj.settings)
  );
}

export async function loadSave(): Promise<SaveData | null> {
  try {
    const db = await openDatabase();
    try {
      const primary = await idbGet<SaveData>(db, PRIMARY_KEY);
      if (isValidSaveData(primary)) return primary;

      const backup = await idbGet<SaveData>(db, BACKUP_KEY);
      if (isValidSaveData(backup)) return backup;
    } finally {
      db.close();
    }
  } catch {
    // 降级到 localStorage
  }

  try {
    const raw = localStorage.getItem(LS_FALLBACK_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return isValidSaveData(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function persistSave(data: SaveData): Promise<'idb' | 'localStorage'> {
  const stamped: SaveData = {
    ...data,
    player: { ...data.player, lastSavedAt: Date.now() },
  };

  try {
    const db = await openDatabase();
    try {
      const existing = await idbGet<SaveData>(db, PRIMARY_KEY);
      if (isValidSaveData(existing)) {
        await idbPut(db, BACKUP_KEY, existing);
      }
      await idbPut(db, PRIMARY_KEY, stamped);
      return 'idb';
    } finally {
      db.close();
    }
  } catch {
    localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(stamped));
    return 'localStorage';
  }
}

export async function requestPersistentStorage(): Promise<'granted' | 'denied' | 'unsupported'> {
  try {
    if (!navigator.storage?.persist) return 'unsupported';
    const already = await navigator.storage.persisted?.();
    if (already) return 'granted';
    const ok = await navigator.storage.persist();
    return ok ? 'granted' : 'denied';
  } catch {
    return 'unsupported';
  }
}
