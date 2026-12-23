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

/** Archive the previous recording and replace it atomically; errors never discard it. */
export async function replaceAudioPreservingPrevious(id: string, audio: StoredAudio, inMemoryPrevious: StoredAudio | null): Promise<void> {
  const db = await open();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      const request = store.get(id);
      request.onsuccess = () => {
        const saved = request.result as StoredAudio | undefined;
        if (saved) store.add(saved, `history:${id}:${Date.now()}:${Math.random().toString(36).slice(2)}`);
        // A recent memory-only recording can differ from storage: preserve both.
        const same = saved && inMemoryPrevious && saved.mimeType === inMemoryPrevious.mimeType && saved.bytes.length === inMemoryPrevious.bytes.length && saved.bytes.every((byte, i) => byte === inMemoryPrevious.bytes[i]);
        if (inMemoryPrevious && !same) store.add(inMemoryPrevious, `history:${id}:${Date.now()}:${Math.random().toString(36).slice(2)}`);
        store.put(audio, id);
      };
      tx.oncomplete = () => resolve();
      tx.onerror = tx.onabort = () => reject(tx.error ?? new Error('Avvalgi ovozni saqlab bo‘lmadi.'));
    });
  } finally { db.close(); }
}
export async function loadArchivedAudio(id: string): Promise<StoredAudio[]> {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const records: StoredAudio[] = [];
      const request = db.transaction(STORE).objectStore(STORE).openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) { resolve(records); return; }
        if (typeof cursor.key === 'string' && cursor.key.startsWith(`history:${id}:`)) records.push(cursor.value as StoredAudio);
        cursor.continue();
      };
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
}
