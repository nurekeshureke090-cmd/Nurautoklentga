'use client';
import type { VoiceoverPart } from '@/types';

// Separate from existing projects/audio: each exact narration keeps its own resumable chunks.
const DB = 'nurauto-horror-piper-v1';
// A separate database prevents the paced version from reusing or overwriting normal chunks.
const PACED_DB = 'nurauto-horror-piper-paced-v1';
export type PiperPacing = 'normal' | 'suspense';
const STORE = 'chunks';
function open(pacing: PiperPacing): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(pacing === 'suspense' ? PACED_DB : DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}
export async function loadPiperChunks(projectId: string, text: string, pacing: PiperPacing = 'normal'): Promise<VoiceoverPart[]> {
  const db = await open(pacing);
  try {
    return await new Promise((resolve, reject) => {
      const range = IDBKeyRange.bound([projectId, text, 0], [projectId, text, Number.MAX_SAFE_INTEGER]);
      const request = db.transaction(STORE).objectStore(STORE).getAll(range);
      request.onsuccess = () => resolve(request.result as VoiceoverPart[]);
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
}
export async function savePiperChunk(projectId: string, text: string, part: VoiceoverPart, pacing: PiperPacing = 'normal'): Promise<void> {
  const db = await open(pacing);
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(part, [projectId, text, part.part]);
      tx.oncomplete = () => resolve();
      tx.onabort = tx.onerror = () => reject(tx.error ?? new Error('Piper bo‘lagini saqlab bo‘lmadi.'));
    });
  } finally { db.close(); }
}
