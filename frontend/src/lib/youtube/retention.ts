import type { RetentionReport } from './marketing-mcp';

export type RetentionPoint = { ratio:number; seconds:number; watchRatio:number };
export type RetentionDrop = { from:number; to:number; lossPoints:number; excerpt:string | null };
export type TranscriptLine = { startSec:number; text:string };

/** audienceWatchRatio may exceed 1 because segments can be replayed. */
export function retentionCurve(report: RetentionReport): RetentionPoint[] {
  if (!report || !Number.isFinite(report.durationSeconds) || report.durationSeconds <= 0 || !Array.isArray(report.columnHeaders) || !Array.isArray(report.rows)) throw new Error('Retention javobi noto‘liq.');
  const ri=report.columnHeaders.findIndex(c=>c.name==='elapsedVideoTimeRatio'), wi=report.columnHeaders.findIndex(c=>c.name==='audienceWatchRatio');
  if (ri < 0 || wi < 0) throw new Error('YouTube retention ma’lumotini qaytarmadi.');
  const points=report.rows.flatMap(row=>{
    if (!Array.isArray(row) || row[ri] == null || row[wi] == null || row[ri] === '' || row[wi] === '') return [];
    const ratio=Number(row[ri]), watchRatio=Number(row[wi]);
    if (!Number.isFinite(ratio) || ratio < 0 || ratio > 1 || !Number.isFinite(watchRatio) || watchRatio < 0) return [];
    return [{ratio,seconds:ratio*report.durationSeconds,watchRatio}];
  }).sort((a,b)=>a.ratio-b.ratio);
  if (points.length < 3 || new Set(points.map(p=>p.ratio)).size !== points.length || points.length > 500) throw new Error('Bu video uchun retention nuqtalari yetarli emas.');
  return points;
}

/** Consecutive larger-than-average declines; heuristic, not proof of viewers' reasons. */
export function findRetentionDrops(curve: RetentionPoint[], lines: TranscriptLine[] = []): RetentionDrop[] {
  if (curve.length < 3) return [];
  const typical = Math.max(0,curve[0]!.watchRatio - curve[curve.length-1]!.watchRatio)/(curve.length-1);
  const threshold=Math.max(0.005,typical*1.6);
  const runs:Array<{from:number;to:number;loss:number}>=[];
  let run:{from:number;to:number;loss:number}|null=null;
  for(let i=1;i<curve.length;i++) {
    const a=curve[i-1]!, b=curve[i]!; const loss=a.watchRatio-b.watchRatio;
    if (loss>threshold) { if(run) {run.to=b.seconds;run.loss+=loss;} else run={from:a.seconds,to:b.seconds,loss}; }
    else if(run) {runs.push(run);run=null;}
  }
  if(run) runs.push(run);
  return runs.sort((a,b)=>b.loss-a.loss).slice(0,5).sort((a,b)=>a.from-b.from).map(r=>{
    const excerpts=lines.filter(l=>Number.isFinite(l.startSec) && l.startSec>=r.from-5 && l.startSec<=r.to+5 && typeof l.text==='string').map(l=>l.text.trim()).filter(Boolean);
    return {from:r.from,to:r.to,lossPoints:Math.round(r.loss*1000)/10,excerpt:excerpts.length ? excerpts.join(' ').slice(0,400) : null};
  });
}
export function retentionTime(value:number):string {
  const n=Math.max(0,Math.round(value)), h=Math.floor(n/3600), m=Math.floor(n%3600/60), s=n%60;
  return h ? `${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}` : `${m}:${String(s).padStart(2,'0')}`;
}

/** Parse user-provided timestamped SRT/WebVTT locally; no automatic transcript fetch. */
export function parseTimestampedTranscript(text:string): TranscriptLine[] {
  if (text.length > 200_000) throw new Error('Transkript juda katta (200 000 belgidan oshmasin).');
  const lines:TranscriptLine[]=[];
  for (const block of text.replace(/\r/g,'').split(/\n\s*\n/)) {
    const parts=block.split('\n');
    const i=parts.findIndex(s=>/^\s*(?:\d{1,3}:)?\d{2}:\d{2}[.,]\d{3}\s+-->/.test(s));
    if (i<0) continue;
    const stamp=parts[i]!.trim().split(/\s+/)[0]!.replace(',','.').split(':').map(Number);
    if (stamp.some(n=>!Number.isFinite(n)) || stamp.length < 2 || stamp.length > 3) continue;
    const startSec=stamp.length === 3 ? stamp[0]!*3600+stamp[1]!*60+stamp[2]! : stamp[0]!*60+stamp[1]!;
    const content=parts.slice(i+1).join(' ').replace(/<[^>]*>/g,'').trim().slice(0,500);
    if(content && Number.isFinite(startSec)) lines.push({startSec,text:content});
    if(lines.length >= 5000) break;
  }
  return lines.sort((a,b)=>a.startSec-b.startSec);
}
