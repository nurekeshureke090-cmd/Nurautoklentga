import type { Script } from '@/types';
export interface UploadMetadata { title: string; description: string; tags: string[] }
export function metadataFromScript(script: Script): UploadMetadata {
  const title = script.title.trim().slice(0, 100);
  const summary = [script.hook, ...script.structure.map(part => (part.audio || part.content || '').split(/(?<=[.!?])\s/)[0])]
    .filter((s): s is string => typeof s === 'string' && !!s.trim()).map(s => s.trim());
  return { title, description: [...new Set(summary)].slice(0, 5).join('\n\n').slice(0, 5000), tags: titleTags(title) };
}
export function titleTags(title: string): string[] {
  const words = title.toLocaleLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? [];
  return [...new Set(words)].slice(0, 8);
}
export function metadataFromFilename(filename: string): UploadMetadata {
  const title = filename.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim().slice(0, 100);
  return { title, description: '', tags: titleTags(title) };
}
