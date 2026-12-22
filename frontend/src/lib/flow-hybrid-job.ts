import type { FlowMedia } from './flow-extension';

type HybridMode = 'video' | 'image';
interface HybridSubmission { id: string; mode: HybridMode }

/** Pure planning state only: no persistence, Flow access, or automatic submissions. */
export interface FlowHybridJob {
  version: 3;
  workId: string;
  /** Frozen narration order and deterministic split for this run. */
  itemIds: string[];
  videoCount: number;
  completedIds: string[];
  /** Persist before attempting a send. If its outcome is unknown, pause and review. */
  inFlight: null | HybridSubmission;
  /** Requests confirmed accepted by Flow; their generation may still be running. */
  accepted: HybridSubmission[];
  settings: { videoModel: 'Veo 3.1 - Lite'; aspectRatio: '16:9'; outputs: 1 };
}

export type HybridNext =
  | { action: 'pause'; reason: string; job: FlowHybridJob }
  | { action: 'waiting'; job: FlowHybridJob }
  | { action: 'complete'; job: FlowHybridJob }
  | { action: 'prepare'; mode: HybridMode; id: string; job: FlowHybridJob };

/** The first ceil(3N/4) frames are video; the rest are images. */
export function createFlowHybridJob(workId: string, itemIds: readonly string[]): FlowHybridJob {
  if (!workId || itemIds.length === 0 || itemIds.length > 200 || itemIds.some(id => typeof id !== 'string' || !id.trim()) || new Set(itemIds).size !== itemIds.length) throw new Error('Ish yoki kadr raqamlari noto‘g‘ri.');
  return { version: 3, workId, itemIds: [...itemIds], videoCount: Math.ceil(itemIds.length * 3 / 4), completedIds: [], inFlight: null, accepted: [], settings: { videoModel: 'Veo 3.1 - Lite', aspectRatio: '16:9', outputs: 1 } };
}

/**
 * Persist the prepared state before sending, then wait only for unambiguous
 * acceptance, not generation completion. Uncertain sends must not be retried.
 * The caller must pause for Flow errors, rejection, rate limits, or insufficient
 * credits; this planner does not read balances or silently switch modes.
 */
export function prepareHybridNext(job: FlowHybridJob, workId: string): HybridNext {
  if (job.version !== 3 || job.workId !== workId) return { action: 'pause', reason: 'work-or-version-changed', job };
  if (job.inFlight) return { action: 'pause', reason: 'submission-needs-review', job };
  if (job.videoCount !== Math.ceil(job.itemIds.length * 3 / 4)) return { action: 'pause', reason: 'invalid-split', job };
  const index = job.itemIds.findIndex(candidate => !job.completedIds.includes(candidate) && !job.accepted.some(item => item.id === candidate));
  if (index === -1) return job.accepted.length ? { action: 'waiting', job } : { action: 'complete', job };
  const id = job.itemIds[index]!;
  const mode: HybridMode = index < job.videoCount ? 'video' : 'image';
  const next: FlowHybridJob = { ...job, inFlight: { id, mode } };
  return { action: 'prepare', id, mode, job: next };
}

/** Only call after unambiguously verifying Flow accepted this specific send. */
export function confirmHybridSubmission(job: FlowHybridJob, workId: string, id: string): FlowHybridJob {
  const submitted = job.inFlight;
  if (job.version !== 3 || job.workId !== workId || !submitted || submitted.id !== id || job.accepted.some(item => item.id === id) || job.completedIds.includes(id)) throw new Error('Yuborish tasdiqlanmadi; boshqa so‘rov yuborilmadi.');
  return { ...job, inFlight: null, accepted: [...job.accepted, submitted] };
}

/** Attach only a result uniquely matched to an accepted request; never replace media. */
export function appendHybridResult(job: FlowHybridJob, workId: string, media: readonly FlowMedia[], result: FlowMedia): { job: FlowHybridJob; media: FlowMedia[] } {
  const matches = job.accepted.filter(item => item.id === result.id);
  if (job.version !== 3 || job.workId !== workId || matches.length !== 1 || job.completedIds.includes(result.id) || media.some(item => item.id === result.id)) throw new Error('Kadr yoki loyiha o‘zgargan; mavjud media almashtirilmadi.');
  const expectedVideo = matches[0]!.mode === 'video';
  const mimeOk = expectedVideo ? /^video\/(mp4|webm)$/i.test(result.mimeType) : /^image\/(png|jpeg|webp|gif)$/i.test(result.mimeType);
  if (!result.base64 || result.isVideo !== expectedVideo || !mimeOk) throw new Error('Flow media turi kutilgan natijaga mos emas. Yangi so‘rov yuborilmadi.');
  return { job: { ...job, completedIds: [...job.completedIds, result.id], accepted: job.accepted.filter(item => item.id !== result.id) }, media: [...media, { ...result }] };
}
