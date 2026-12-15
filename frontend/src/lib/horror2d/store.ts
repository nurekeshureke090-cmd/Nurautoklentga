'use client';

// Tiny IndexedDB store for voice audio (too big for localStorage). Key = project id.

const DB = 'nurauto-horror';
const STORE = 'audio';

export interface StoredAudio { bytes: Uint8Array; mimeType: string }

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => { req.result.createObjectStore(STORE); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveAudio(id: string, audio: StoredAudio): Promise<void> {
  try {
    const db = await open();
    await new Promise<void>((res, rej) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put({ bytes: audio.bytes, mimeType: audio.mimeType }, id);
      tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error);
    });
    db.close();
  } catch { /* storage unavailable: audio stays in memory only */ }
}

export async function loadAudio(id: string): Promise<StoredAudio | null> {
  try {
    const db = await open();
    const v = await new Promise<StoredAudio | null>((res, rej) => {
      const r = db.transaction(STORE).objectStore(STORE).get(id);
      r.onsuccess = () => res((r.result as StoredAudio | undefined) ?? null);
      r.onerror = () => rej(r.error);
    });
    db.close();
    return v;
  } catch { return null; }
}
