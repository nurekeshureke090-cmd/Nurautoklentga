'use client';
import type { ReferenceProject } from './reference-workflow';

// A separate database: existing Horror/Studio work and audio are never migrated or cleared.
const DB = 'nurauto-horror-reference-v1';
function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => { request.result.createObjectStore('projects', { keyPath: 'id' }); request.result.createObjectStore('history'); request.result.createObjectStore('audio'); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Xotira ochilmadi.'));
  });
}

/** Atomic insert/update with immutable history and optional insert-only audio. */
export async function saveReferenceProject(project: ReferenceProject, expectedRevision: number | null, audio?: Blob): Promise<void> {
  const db = await open();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['projects', 'history', 'audio'], 'readwrite');
      const projects = tx.objectStore('projects'), request = projects.get(project.id);
      let conflict = false;
      request.onsuccess = () => {
        const previous = request.result as ReferenceProject | undefined;
        if (expectedRevision === null ? !!previous || project.revision !== 0 : !previous || previous.revision !== expectedRevision || project.revision !== expectedRevision + 1) { conflict = true; tx.abort(); return; }
        const isNewAudio = previous?.stage === 'audio' && project.stage === 'visual-pending';
        if (isNewAudio !== Boolean(audio) || (audio && (!project.audio || audio.size !== project.audio.size || audio.type !== project.audio.mime))) { conflict = true; tx.abort(); return; }
        if (audio && project.audio) tx.objectStore('audio').add(audio, project.audio.key);
        tx.objectStore('history').add(project, `${project.id}:${project.revision}`);
        projects.put(project);
      };
      tx.oncomplete = () => resolve();
      tx.onabort = tx.onerror = () => reject(new Error(conflict ? 'Ish boshqa oynada o‘zgargan yoki audio mos emas. Yangilab tekshiring; eski ma’lumotlar saqlangan.' : 'Ish saqlanmadi. Brauzer xotirasini tekshiring.'));
    });
  } finally { db.close(); }
}
export async function listReferenceProjects(): Promise<ReferenceProject[]> {
  const db = await open();
  try {
    const items = await new Promise<ReferenceProject[]>((resolve, reject) => {
      const req = db.transaction('projects', 'readonly').objectStore('projects').getAll();
      req.onsuccess = () => resolve(req.result as ReferenceProject[]); req.onerror = () => reject(req.error);
    });
    return items.sort((a, b) => b.updatedAt - a.updatedAt);
  } finally { db.close(); }
}
export async function loadReferenceAudio(key: string): Promise<Blob | null> {
  const db = await open();
  try { return await new Promise((resolve, reject) => { const req = db.transaction('audio', 'readonly').objectStore('audio').get(key); req.onsuccess = () => resolve((req.result as Blob | undefined) ?? null); req.onerror = () => reject(req.error); }); }
  finally { db.close(); }
}
