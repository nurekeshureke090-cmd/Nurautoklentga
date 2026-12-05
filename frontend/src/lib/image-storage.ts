import type { ImageGenerationResponse, VoiceoverResponse } from '@/types';

// IndexedDB stores large Flow results without the tiny sessionStorage quota.
// The ID is per browser tab; clearing site data also deletes these files.
const DB = 'nurauto-flow-media';
const STORE = 'images';
const KEY = 'nurauto_image_storage_id';

export function imageStorageKey(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    let key = sessionStorage.getItem(KEY);
    if (!key) {
      key = typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
      sessionStorage.setItem(KEY, key);
    }
    return key;
  } catch { return null; }
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB ochilmadi'));
    request.onblocked = () => reject(new Error('IndexedDB band'));
  });
}

export async function loadImages(key: string): Promise<ImageGenerationResponse | null> {
  const db = await openDB();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(key);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => reject(req.error);
    });
  } finally { db.close(); }
}

export async function saveImages(key: string, data: ImageGenerationResponse | null): Promise<void> {
  const db = await openDB();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      if (data) tx.objectStore(STORE).put(data, key);
      else tx.objectStore(STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onabort = tx.onerror = () => reject(tx.error ?? new Error('Rasmlarni saqlab bo‘lmadi'));
    });
  } finally { db.close(); }
}

// Same IndexedDB and per-tab identity as image media; no schema upgrade required.
export async function loadVoiceover(key: string): Promise<VoiceoverResponse | null> {
  const db = await openDB();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(`${key}:voiceover`);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => reject(req.error);
    });
  } finally { db.close(); }
}

export async function saveVoiceover(key: string, data: VoiceoverResponse | null): Promise<void> {
  const db = await openDB();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      if (data) tx.objectStore(STORE).put(data, `${key}:voiceover`);
      else tx.objectStore(STORE).delete(`${key}:voiceover`);
      tx.oncomplete = () => resolve();
      tx.onabort = tx.onerror = () => reject(tx.error ?? new Error('Ovozni saqlab bo‘lmadi'));
    });
  } finally { db.close(); }
}
