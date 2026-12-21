import type { FlowItem } from './flow-extension';
import type { Script } from '@/types';

/** User-supplied references only; links are not fetched or verified by the app. */
export function vaultSourceUrls(text: string): string[] {
  const lines = text.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  if (lines.length > 8) throw new Error('Ko‘pi bilan 8 ta manba havolasi kiriting.');
  return [...new Set(lines.map(line=>{
    try {
      const url=new URL(line);
      if (url.protocol !== 'https:' || url.username || url.password || line.length > 1000) throw new Error();
      return url.href;
    } catch { throw new Error('Har bir manba alohida qatorda to‘liq https havola bo‘lishi kerak.'); }
  }))];
}

/** User-provided notes are not fetched or verified; require enough material for a factual draft. */
export function vaultSourceMaterial(urlText: string, noteText: string): { sources: string[]; evidence: string } {
  const sources = vaultSourceUrls(urlText);
  const evidence = noteText.trim();
  if (!sources.length || evidence.length < 60) throw new Error('Tanlangan mavzu bo‘yicha kamida bitta manba havolasi va kamida 60 belgilik fakt qaydini kiriting. Havolaning o‘zi o‘qilmaydi.');
  if (evidence.length > 6000) throw new Error('Fakt qaydlari 6000 belgidan oshmasligi kerak.');
  return { sources, evidence };
}

/** Split narration in order without dropping words; no pretend word timestamps. */
export function vaultBeats(narration: string): string[] {
  const words=narration.trim().split(/\s+/).filter(Boolean);
  const beats: string[]=[];
  let current: string[]=[]; let sentences=0;
  for (const word of words) {
    current.push(word);
    if (/[.!?]["'”’)]*$/.test(word)) sentences++;
    if ((current.length >= 15 && sentences > 0) || sentences >= 2 || current.length >= 20) {
      beats.push(current.join(' ')); current=[]; sentences=0;
    }
  }
  if (current.length) {
    if (current.length < 5 && beats.length && beats[beats.length-1]!.split(/\s+/).length + current.length <= 24) beats[beats.length-1] += ` ${current.join(' ')}`;
    else beats.push(current.join(' '));
  }
  return beats;
}

/** Each Flow prompt contains its own narration beat. Timing remains estimated. */
export function vaultFlowItems(script: Script): FlowItem[] {
  const items: FlowItem[]=[];
  for (const part of script.structure) {
    const beats=vaultBeats(part.audio || part.content);
    for (let i=0;i<beats.length;i++) {
      const beat=beats[i]!;
      items.push({id:`${part.part}-${i}`,mode:'image',beatText:beat,prompt:`#${String(items.length+1).padStart(2,'0')} Illustrate one clear historical subject or action from this narration, with historically plausible setting: ${beat}. No readable text, letters, logo, graphic violence or copyrighted characters.`});
    }
  }
  if (!items.length || items.length > 200) throw new Error('2D Animation kadr rejasi bo‘sh yoki 200 dan ko‘p. Ssenariyni qisqartiring.');
  return items;
}
