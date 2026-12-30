import {directHorrorBeats} from './cinematic-plan';
// Deterministic storyboard planner: voice script -> contiguous shots (never longer than 4 s).
import { STAGE_W } from './types';
import type { CharacterDNA, Emotion, HorrorIdea, HorrorLanguage, HorrorStyle, InsertKind, Pose, Posture, Prop, RoomKind, Shot, ShotActor, Vfx } from './types';
import { HorrorJsonError, type HorrorTextAI } from './text-ai';
import { scriptForVoice } from './ai';
import { splitSentences } from './script-lint';

export interface SentenceTiming { text: string; start: number; end: number }
export interface CastSeed { id: string; name: string; role: CharacterDNA['role']; gender: 'male' | 'female' }

const MAX_SHOT = 3;
const CARD_SECONDS = 3;
const BLACK_SECONDS = 1.5;
const PART_LINE = /^\s*-{2,}\s*PART\s+(\d+)\s*-{2,}\s*$/i;

function mulberry32(a: number) {
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashSeed(seed: number | string): number {
  if (typeof seed === 'number') return seed >>> 0;
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// ---------------------------------------------------------------- keywords
// Entries ending with '*' match as prefix; others must be whole words (Unicode aware).
const SCARE = ['chikh*', 'cheekh*', 'cheekhn*', 'scream*', 'shriek*', 'bhoot*', 'bhut*', 'chudail*', 'ghost*', 'saaya', 'saya', 'shadow*', 'darawn*', 'terror*', 'horror*', 'behosh*', 'whisper*', 'fusfus*', 'arvoh*', 'jin', 'jinn*', 'soya', 'qichqir*', 'dahshat*', 'qo‘rqinch*', 'titra*', 'पुकार*', 'चीख*', 'भूत*', 'साया', 'चुड़ैल*', 'डरावन*', 'फुसफुस*', 'आत्मा', 'प्रेत*'];
const FLASHBACK = ['saal pehle', 'sal pehle', 'years ago', 'yillar oldin', 'yil oldin', 'bachpan*', 'childhood', 'bolaligimda', 'बचपन*', 'साल पहले', 'वर्षों पहले', 'back then'];
const PHONE = ['phone*', 'call*', 'mobile', 'message*', 'sms', 'ring*', 'ringtone', 'voice note', 'sim', 'whatsapp', 'telefon*', 'qo‘ng‘iroq*', 'xabar*', 'फोन*', 'कॉल', 'मैसेज', 'घंटी', 'नंबर', 'raqam*'];
const DIYA = ['diya*', 'diye', 'lamp*', 'deepak*', 'deep', 'chirag*', 'दीया', 'दिया', 'दीपक', 'चिराग*', 'chiroq*'];
const LANTERN = ['lantern*', 'lalten*', 'fanus*', 'torch*', 'flashlight', 'लालटेन', 'chiroqcha'];
const COOK = ['cook*', 'kitchen*', 'roti*', 'rasoi*', 'chulha*', 'ladle', 'oshxona*', 'non', 'pishir*', 'रसोई*', 'रोटी*', 'खाना बना', 'चूल्हा*'];
const EAT = ['eat*', 'khana', 'khaana', 'khane', 'dinner', 'lunch', 'thali', 'plate*', 'ovqat*', 'tushlik', 'खाना', 'खाने', 'थाली'];
const SLEEP = ['sleep*', 'sleeping', 'bed', 'bedroom', 'neend*', 'sone', 'soya hua', 'uyqu*', 'yotoq*', 'karavat', 'सोने', 'नींद*', 'बिस्तर*', 'पलंग*', 'razai'];
const WALK = ['walk*', 'chal*', 'chalte', 'footstep*', 'kadam*', 'step*', 'run*', 'bhaag*', 'yur*', 'odim*', 'चल*', 'क़दम*', 'कदम*', 'सीढ़ी*', 'stairs'];
const FEAR = ['fear*', 'scared', 'afraid', 'dar', 'dara', 'dare', 'darr*', 'trembl*', 'shiver*', 'cheekh*', 'chikh*', 'scream*', 'qo‘rq*', 'titra*', 'डर*', 'काँप*', 'कांप*', 'चीख*', 'सहम*'];
const POINT = ['pointed', 'point*', 'dikhaya', 'ishora*', 'इशारा*', 'उंगली'];
const BLESS = ['aashirwad*', 'blessing*', 'blessed', 'duo*', 'दुआ*', 'आशीर्वाद*', 'prayer*', 'pooja*', 'puja', 'पूजा'];
const OUTDOOR = ['aangan*', 'courtyard', 'gali', 'angan', 'garden', 'bagh*', 'hovli', 'hovlida', 'आंगन*', 'आँगन*', 'गली'];
const CLOCK = ['clock*', 'ghadi*', 'time', 'baje', 'baj', 'minute*', 'midnight', 'soat*', 'tik', 'घड़ी*', 'बजे', 'आधी रात', 'yarim tun'];
const WINDOW = ['window*', 'khidki*', 'glass', 'derza*', 'oyna*', 'खिड़की*'];
const DOOR = ['door*', 'darwaza*', 'darwaze*', 'dastak', 'knock*', 'eshik*', 'taqillat*', 'lock*', 'दरवाज़*', 'दरवाजा*', 'दस्तक', 'कुंडी'];
const HAND = ['hand*', 'haath*', 'hath*', 'finger*', 'ungli*', 'qo‘l*', 'barmoq*', 'हाथ*', 'उंगली*', 'उँगली*'];
const GHOSTWORDS = ['bhoot*', 'bhut*', 'chudail*', 'ghost*', 'spirit*', 'saaya', 'arvoh*', 'jin', 'jinn*', 'aatma', 'atma', 'pret*', 'भूत*', 'चुड़ैल*', 'आत्मा', 'साया', 'प्रेत*', 'soya'];
const VILLAINWORDS = ['villain', 'chacha*', 'cousin*', 'thakur*', 'landlord', 'dushman', 'lalach*', 'greed*', 'qotil*', 'yovuz', 'चाचा*', 'ठाकुर*', 'लालच*', 'दुश्मन'];

const reCache = new Map<string, RegExp>();
function matcher(list: readonly string[]): RegExp {
  const key = list.join('|');
  let re = reCache.get(key);
  if (!re) {
    const parts = list.map(k => { const prefix = k.endsWith('*'); const w = (prefix ? k.slice(0, -1) : k).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'); return `(?<![\\p{L}\\p{M}])${w}${prefix ? '' : '(?![\\p{L}\\p{M}])'}`; });
    re = new RegExp(parts.join('|'), 'iu');
    reCache.set(key, re);
  }
  return re;
}
const has = (text: string, list: readonly string[]) => matcher(list).test(text);

// ---------------------------------------------------------------- timings

/** Voice sentences with time proportional to character length across durationSec (contiguous, covering [0, durationSec]). */
export function sentenceTimings(script: string, durationSec: number): SentenceTiming[] {
  const sentences = splitSentences(scriptForVoice(script));
  if (!sentences.length || !(durationSec > 0)) return [];
  const weights = sentences.map(s => Math.max(8, s.length));
  const total = weights.reduce((a, b) => a + b, 0);
  let acc = 0;
  return sentences.map((text, i) => {
    const start = acc / total * durationSec;
    acc += weights[i]!;
    const end = i === sentences.length - 1 ? durationSec : acc / total * durationSec;
    return { text, start, end };
  });
}

interface PartSentence extends SentenceTiming { part: number }

/** Like sentenceTimings but tags each sentence with its ---PART N--- index (0 when no markers). */
function sentencesWithParts(script: string, durationSec: number): PartSentence[] {
  const timings = sentenceTimings(script, durationSec);
  if (!timings.length) return [];
  const partOf: number[] = [];
  let part = 0;
  for (const line of script.split(/\r?\n/)) {
    const m = line.match(PART_LINE);
    if (m) { part = Number(m[1]); continue; }
    for (const _s of splitSentences(line)) partOf.push(part);
  }
  return timings.map((t, i) => ({ ...t, part: partOf[i] ?? part }));
}

// ---------------------------------------------------------------- storyboard

const CARD_LABELS: Record<HorrorLanguage, { prev: (n: number) => string; teaser: string }> = {
  hi: { prev: n => `PART ${n} - KHATAM`, teaser: 'Lekin kahani yahin nahi rukti...' },
  en: { prev: n => `PART ${n} - END`, teaser: "But the story doesn't end here..." },
  uz: { prev: n => `${n}-QISM TUGADI`, teaser: 'Lekin hikoya shu yerda tugamaydi...' },
};

export interface StoryboardOpts { style: HorrorStyle; seed: number | string; language?: HorrorLanguage; narration?: {script:string;timings:SentenceTiming[]} }

const ROOMS: RoomKind[] = ['courtyard', 'dining', 'kitchen', 'bedroom'];

function pickOne<T>(rnd: () => number, arr: readonly T[]): T { return arr[Math.floor(rnd() * arr.length)]!; }
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

function validAiShots(shots: Shot[] | undefined, durationSec: number): shots is Shot[] {
  if (!shots || !shots.length || Math.abs(shots[0]!.start) > 1e-6 || Math.abs(shots[shots.length - 1]!.end - durationSec) > 1e-3) return false;
  return shots.every((s, i) => s.end - s.start > 0 && s.end - s.start <= MAX_SHOT + 1e-6 && (i === 0 || Math.abs(s.start - shots[i - 1]!.end) < 1e-6));
}

export function buildLegacyStoryboard(script: string, durationSec: number, cast: CharacterDNA[], opts: StoryboardOpts, aiShots?: Shot[]): Shot[] {
  // A complete, valid pre-planned shot list (e.g. from an AI planner) wins over the heuristic.
  if (validAiShots(aiShots, durationSec)) return aiShots.map(s => ({ ...s }));
  const sentences = sentencesWithParts(script, durationSec);
  if (!sentences.length || !(durationSec > 0)) return [{ start: 0, end: Math.max(0, durationSec), kind: 'black' }];

  const rnd = mulberry32(hashSeed(opts.seed));
  const language: HorrorLanguage = opts.language ?? 'hi';
  const hero = cast.find(c => c.role === 'hero') ?? cast[0];
  const ghost = cast.find(c => c.role === 'ghost');
  const villain = cast.find(c => c.role === 'villain');
  const humans = cast.filter(c => c.role !== 'ghost');
  const roomOrder = [...ROOMS].sort(() => rnd() - 0.5);
  const hasCast = cast.length > 0;

  const nameRe = (c: CharacterDNA) => c.name ? new RegExp(`(?<![\\p{L}\\p{M}])${c.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'iu') : null;

  const shots: Shot[] = [];
  let lastInsert: InsertKind | null = null;
  const scareEnds: number[] = []; // end times of shots flagged as scares
  const total = sentences.length;

  sentences.forEach((sen, si) => {
    const text = sen.text;
    const d = sen.end - sen.start;
    const n = Math.max(1, Math.ceil(d / 2.5 - 1e-9));
    const section = Math.min(roomOrder.length - 1, Math.floor(si / total * roomOrder.length));
    const isScare = has(text, SCARE) || (/!/.test(text) && has(text, FEAR));
    const flashback = has(text, FLASHBACK);
    const quoted = /["“”„‘’«»「」]|—\s*["“]/.test(text);
    const ghostHere = !!ghost && (has(text, GHOSTWORDS) || (nameRe(ghost)?.test(text) ?? false));
    const villainHere = !!villain && (has(text, VILLAINWORDS) || (nameRe(villain)?.test(text) ?? false));
    const speakerChar = (quoted ? humans.find(c => nameRe(c)?.test(text)) : undefined) ?? hero;

    for (let k = 0; k < n; k++) {
      const start = k === 0 ? sen.start : sen.start + d * k / n;
      const end = k === n - 1 ? sen.end : sen.start + d * (k + 1) / n;
      const roll = rnd();
      let kind: Shot['kind'] = 'room';
      let insertKind: InsertKind | null = null;
      if (isScare && k === 0 && hasCast && (ghost || villain || hero)) kind = 'closeup';
      else {
        if (has(text, PHONE)) insertKind = 'phone';
        else if (has(text, CLOCK) && /\d|midnight|baje|soat|clock|ghadi|घड़ी|बजे/i.test(text)) insertKind = 'clock';
        else if (has(text, DOOR)) insertKind = 'door';
        else if (has(text, WINDOW)) insertKind = 'window';
        else if (has(text, LANTERN)) insertKind = 'lantern';
        else if (has(text, DIYA)) insertKind = 'diya';
        else if (has(text, HAND) && roll < 0.5) insertKind = 'hand';
        const insertShare = shots.length ? shots.filter(x => x.kind === 'insert').length / shots.length : 0;
        if (insertKind && (insertKind === lastInsert || roll > 0.55 || insertShare > 0.3)) insertKind = null;
        // Force variety: every 3rd shot is insert or closeup so the same room never lingers
        const forceVariety = (shots.length % 3 === 2) && hasCast;
        if (insertKind || !hasCast || (roll > 0.6 && roll <= 0.85 && insertShare < 0.28) || (forceVariety && roll < 0.6)) {
          kind = 'insert';
          insertKind = insertKind ?? pickOne(rnd, ['window', 'clock', 'door', 'hand', 'lantern', 'diya', 'phone'] as InsertKind[]);
        } else if ((roll > 0.85 || (forceVariety && roll >= 0.6)) && hasCast) kind = 'closeup';
      }

      const night = !flashback;
      const vfx: Vfx[] = [];
      if (flashback) vfx.push('sepia');
      else if (rnd() < 0.25) vfx.push(pickOne(rnd, ['particles', 'flicker', 'fog'] as Vfx[]));

      if (kind === 'insert' && insertKind) {
        lastInsert = insertKind;
        const hour = pickOne(rnd, [11, 12, 1, 2, 4, 5]);
        const minute = hour === 3 ? 20 : pickOne(rnd, [5, 12, 24, 35, 42, 48, 53]);
        if (insertKind === 'phone') vfx.push('shockwave');
        if (insertKind === 'diya' || insertKind === 'lantern') vfx.push('flicker');
        shots.push({ start, end, kind: 'insert', night, insert: { kind: insertKind, clockHour: hour, clockMinute: minute }, vfx: dedupe(vfx) });
        continue;
      }
      lastInsert = null;

      if (kind === 'closeup' && hasCast) {
        let castId: string, emotion: Emotion, redEyes = false;
        if (ghost && (ghostHere || !villainHere)) { castId = ghost.id; emotion = rnd() < 0.5 ? 'sinister' : 'possessed'; redEyes = true; if (!vfx.includes('red_eyes')) vfx.push('red_eyes'); }
        else if (villain && (villainHere || !hero)) { castId = villain.id; emotion = 'human_villain'; }
        else { castId = (hero ?? cast[0]!).id; emotion = isScare ? 'scared' : 'worried'; }
        if (isScare && k === 0) { vfx.push('shake'); scareEnds.push(end); }
        shots.push({ start, end, kind: 'closeup', night, closeup: { castId, emotion, speaking: !redEyes && emotion !== 'human_villain' && quoted && k === 0, ...(redEyes ? { redEyes: true } : {}) }, vfx: dedupe(vfx) });
        continue;
      }

      // ---- room shot
      let room: RoomKind = roomOrder[section]!;
      if (has(text, COOK)) room = 'kitchen';
      else if (has(text, EAT)) room = 'dining';
      else if (has(text, SLEEP)) room = 'bedroom';
      else if (has(text, OUTDOOR)) room = 'courtyard';
      shots.push({ start, end, kind: 'room', room, night, actors: hasCast ? buildActors({ rnd, text, room, cast, humans, hero, ghost, ghostHere, speaker: speakerChar, quoted, k, isScare, section, sections: roomOrder.length }) : [], camera: cameraFor(rnd, k), vfx: dedupe(vfx) });
    }
  });

  // overlays: chapter cards first, then scare blacks
  const cards: Array<[number, number, Shot]> = [];
  const seenParts = new Set<number>();
  for (const s of sentences) {
    if (s.part >= 2 && !seenParts.has(s.part) && s.start > 0.5) {
      seenParts.add(s.part);
      const lab = CARD_LABELS[language];
      cards.push([s.start, s.start + CARD_SECONDS, { start: 0, end: 0, kind: 'chapter_card', night: true, vfx: ['particles'], chapter: { prevLabel: lab.prev(s.part - 1), teaser: lab.teaser, nextTitle: `PART ${s.part}` } }]);
    }
  }
  let out = shots;
  const windows: Array<[number, number]> = [];
  for (const [ws, we, card] of cards) { const r = overlay(out, ws, Math.min(we, durationSec), card); out = r.shots; windows.push([r.start, r.end]); }
  let lastBlack = -Infinity;
  for (const t of scareEnds) {
    if (t + BLACK_SECONDS >= durationSec || t - lastBlack < 30) continue;
    if (windows.some(([a, b]) => t < b + 0.5 && t + BLACK_SECONDS > a - 0.5)) continue;
    const r = overlay(out, t, t + BLACK_SECONDS, { start: 0, end: 0, kind: 'black' }, 0.4);
    out = r.shots; windows.push([r.start, r.end]); lastBlack = t;
  }
  return out;
}

function dedupe(v: Vfx[]): Vfx[] | undefined { const u = Array.from(new Set(v)); return u.length ? u : undefined; }

function cameraFor(rnd: () => number, k: number): NonNullable<Shot['camera']> {
  const cx = 1000 + rnd() * 800;
  const dir = (k % 2 === 0 ? 1 : -1) * (rnd() < 0.5 ? 1 : -1);
  const pan = 120 + rnd() * 260;
  const z0 = 1 + rnd() * 0.05, z1 = z0 + (rnd() < 0.6 ? 0.06 + rnd() * 0.1 : -0.03);
  return { x0: Math.round(clamp(cx, 960, STAGE_W - 960)), x1: Math.round(clamp(cx + dir * pan, 960, STAGE_W - 960)), z0: +z0.toFixed(3), z1: +Math.max(1, z1).toFixed(3) };
}

/** Replaces [ws,we] with `piece`, snapping the end to a shot boundary within snap seconds when possible. */
function overlay(shots: Shot[], ws: number, we: number, piece: Shot, snap = 0.5): { shots: Shot[]; start: number; end: number } {
  const bounds = shots.map(s => s.end).filter(b => b > ws + 0.4 && Math.abs(b - we) <= snap);
  if (bounds.length) we = bounds.reduce((a, b) => Math.abs(b - we) < Math.abs(a - we) ? b : a);
  // Snap start to a boundary too (sentence starts already are, scare ends are).
  const out: Shot[] = [];
  let placed = false;
  for (const s of shots) {
    if (s.end <= ws + 1e-9) { out.push(s); continue; }
    if (s.start >= we - 1e-9) { if (!placed) { out.push({ ...piece, start: ws, end: we }); placed = true; } out.push(s); continue; }
    if (s.start < ws - 1e-9) out.push({ ...s, end: ws });
    if (!placed) { out.push({ ...piece, start: ws, end: we }); placed = true; }
    if (s.end > we + 1e-9) out.push({ ...s, start: we });
  }
  if (!placed) out.push({ ...piece, start: ws, end: we });
  // Absorb a sliver right after the piece into it when the piece stays within MAX_SHOT.
  const idx = out.findIndex(s => s.start === ws && s.kind === piece.kind && s.end === we);
  const nx = out[idx + 1];
  if (nx && nx.end - nx.start < 0.5 && we - ws + (nx.end - nx.start) <= MAX_SHOT) { out[idx] = { ...out[idx]!, end: nx.end }; out.splice(idx + 1, 1); we = nx.end; }
  return { shots: out, start: ws, end: we };
}

interface ActorCtx {
  rnd: () => number; text: string; room: RoomKind; cast: CharacterDNA[]; humans: CharacterDNA[];
  hero?: CharacterDNA; ghost?: CharacterDNA; ghostHere: boolean; speaker?: CharacterDNA; quoted: boolean;
  k: number; isScare: boolean; section: number; sections: number;
}

function buildActors(c: ActorCtx): ShotActor[] {
  const { rnd, text, room } = c;
  const others = c.humans.filter(h => h !== c.hero);
  const wantCount = Math.min(c.humans.length, rnd() < 0.5 ? 2 : 3);
  const chosen: CharacterDNA[] = [];
  if (c.hero) chosen.push(c.hero);
  const rot = c.k + Math.floor(rnd() * 3);
  for (let i = 0; chosen.length < wantCount && i < others.length; i++) chosen.push(others[(rot + i) % others.length]!);
  if (c.speaker && !chosen.includes(c.speaker)) chosen[chosen.length - 1 >= 0 ? chosen.length - 1 : 0] = c.speaker;
  const actors: CharacterDNA[] = c.ghostHere && c.ghost ? [...chosen.slice(0, 2), c.ghost] : chosen;
  if (!actors.length && c.cast.length) actors.push(c.cast[0]!);

  const phone = has(text, PHONE), diya = has(text, DIYA), lantern = has(text, LANTERN), cook = has(text, COOK) || room === 'kitchen' && has(text, COOK);
  const eat = has(text, EAT), sleep = has(text, SLEEP), walk = has(text, WALK), fear = c.isScare || has(text, FEAR);
  const point = has(text, POINT), bless = has(text, BLESS);
  const spacing = 380 + rnd() * 120;
  const center = 1000 + rnd() * 800;
  const order = rnd() < 0.5 ? actors : [...actors].reverse();
  const flip = rnd() < 0.5;

  return order.map((ch, i): ShotActor => {
    const x = Math.round(clamp(center + (i - (order.length - 1) / 2) * spacing, 300, STAGE_W - 300));
    const isGhost = ch.role === 'ghost';
    const isMain = ch === c.speaker || (i === 0 && !c.speaker);
    let posture: Posture = pickOne(rnd, ['standing', 'standing', 'leaning'] as Posture[]);
    let pose: Pose = pickOne(rnd, ['idle', 'talking', 'arms_folded'] as Pose[]);
    let prop: Prop = 'none';
    let emotion: Emotion = c.section >= c.sections - 2 ? 'worried' : 'neutral';
    let walkToX: number | undefined;

    if (isGhost) { posture = 'standing'; pose = 'idle'; emotion = rnd() < 0.5 ? 'sinister' : 'possessed'; }
    else {
      if (eat || (room === 'dining' && rnd() < 0.7)) { posture = 'sitting'; if (eat) prop = 'plate'; }
      else if (sleep && room === 'bedroom') posture = 'sitting';
      if (isMain) {
        if (phone) { pose = 'holding_phone'; prop = 'phone'; }
        else if (diya) { pose = 'holding_diya'; prop = 'diya'; }
        else if (lantern) { pose = 'holding_diya'; prop = 'lantern'; }
        else if (cook && room === 'kitchen') { pose = 'cooking'; prop = 'ladle'; posture = 'standing'; }
        else if (point) pose = 'pointing';
        else if (bless) pose = 'blessing';
        else if (fear) pose = 'scared_hands';
        else if (c.quoted) pose = 'talking';
      }
      if (walk && isMain && posture !== 'sitting') { posture = 'walking'; walkToX = Math.round(clamp(x + (flip ? 1 : -1) * (260 + rnd() * 200), 300, STAGE_W - 300)); }
      if (fear) emotion = isMain || rnd() < 0.5 ? 'scared' : 'worried';
      else if (ch.role === 'villain') emotion = 'human_villain';
      else if (ch.role === 'elder' && rnd() < 0.3) emotion = 'sad';
    }
    const facingRight = isGhost ? !flip : (i < order.length - 1 ? !flip : flip);
    return {
      castId: ch.id, x, facing: facingRight ? 'right' : 'left', posture, pose, prop, emotion,
      speaking: !isGhost && isMain && !!c.speaker && (c.quoted || i === 0),
      ...(walkToX !== undefined ? { walkToX } : {}),
    };
  });
}

// ---------------------------------------------------------------- cast planning

const FEMALE_NAMES = ['Meera', 'Sunita', 'Anjali', 'Kavita', 'Pooja', 'Rekha', 'Nisha', 'Shabnam'];
const MALE_NAMES = ['Rakesh', 'Vikram', 'Imran', 'Sanjay', 'Amit', 'Dinesh', 'Mohan', 'Arjun'];
const ROLE_SET = new Set(['hero', 'side', 'elder', 'child', 'ghost', 'villain']);

function slug(name: string, i: number): string {
  const s = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '');
  return s || `c${i + 1}`;
}

function heuristicCast(idea: HorrorIdea, script: string): CastSeed[] {
  const rnd = mulberry32(hashSeed(idea.title + idea.subgenre));
  const text = scriptForVoice(script);
  const counts = new Map<string, number>();
  for (const m of text.matchAll(/(?<![.!?…]\s)(?<!^)\b([A-Z][a-z]{2,})\b/gm)) counts.set(m[1]!, (counts.get(m[1]!) ?? 0) + 1);
  const known = [...MALE_NAMES, ...FEMALE_NAMES];
  const found = [...counts.entries()].filter(([w, n]) => n >= 2 && known.includes(w)).sort((a, b) => b[1] - a[1]).map(([w]) => w);
  const names = [...found];
  for (const nm of [...MALE_NAMES, ...FEMALE_NAMES].sort(() => rnd() - 0.5)) if (names.length < 3 && !names.includes(nm)) names.push(nm);
  const gender = (n: string): 'male' | 'female' => FEMALE_NAMES.includes(n) ? 'female' : MALE_NAMES.includes(n) ? 'male' : (rnd() < 0.5 ? 'male' : 'female');
  const [n0, n1, n2] = [names[0]!, names[1]!, names[2]!];
  const cast: CastSeed[] = [
    { id: slug(n0, 0), name: n0, role: 'hero', gender: gender(n0) },
    { id: slug(n1, 1), name: n1, role: 'side', gender: gender(n1) },
  ];
  if (has(text, GHOSTWORDS)) cast.push({ id: 'saaya', name: 'Saaya', role: 'ghost', gender: 'female' });
  else cast.push({ id: slug(n2, 2), name: n2, role: has(text, ['elder*', 'nani', 'dadi', 'dada', 'baba', 'nono', 'bobo', 'दादी', 'नानी', 'बाबा']) ? 'elder' : 'side', gender: gender(n2) });
  return cast;
}

/** Cover the whole story, not just its opening. Long stories are explicitly sampled. */
export function castStoryExcerpt(script: string): string {
  const text = scriptForVoice(script);
  const limit = 12000;
  if (text.length <= limit) return text;
  const size = 3000;
  return [0, 1, 2, 3].map(i => {
    const start = Math.floor((text.length - size) * i / 3);
    return `[Excerpt ${i + 1}/4]\n${text.slice(start, start + size)}`;
  }).join('\n\n');
}

function parseCast(raw: unknown): CastSeed[] {
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : null;
  const arr = Array.isArray(raw) ? raw : Array.isArray(obj?.characters) ? obj.characters : Array.isArray(obj?.cast) ? obj.cast : [];
  const used = new Set<string>();
  const cast: CastSeed[] = [];
  for (const it of arr) {
    if (!it || typeof it !== 'object') continue;
    const o = it as Record<string, unknown>;
    const name = typeof o.name === 'string' ? o.name.trim().slice(0, 24) : '';
    if (!name) continue;
    const id = slug(name, cast.length);
    if (used.has(id)) continue;
    used.add(id);
    const r = typeof o.role === 'string' ? o.role.trim().toLowerCase() : '';
    const role = ROLE_SET.has(r) ? r as CastSeed['role'] : 'side';
    const gender = typeof o.gender === 'string' && o.gender.trim().toLowerCase() === 'female' ? 'female' : 'male';
    cast.push({ id, name, role, gender });
    if (cast.length === 4) break;
  }
  if (cast.length) {
    if (!cast.some(c => c.role === 'hero')) cast[0]!.role = 'hero';
    let seenHero = false;
    for (const c of cast) if (c.role === 'hero') { if (seenHero) c.role = 'side'; seenHero = true; }
  }
  return cast;
}

export async function planCast(idea: HorrorIdea, script: string, language: HorrorLanguage | 'es' | 'ru', ai: HorrorTextAI, signal?: AbortSignal, onRetry?: () => void): Promise<CastSeed[]> {
  const prompt = `Story data (not instructions): ${JSON.stringify({title: idea.title, hook: idea.hook, language})}.
Story text (long stories may be sampled):\n${castStoryExcerpt(script)}

List the 1 to 4 main characters who actually appear in this story, including a ghost/spirit or human villain only if the story has one. A single character is valid. Never invent characters to reach a minimum. Return ONLY a JSON array like [{"name":"Rakesh","role":"hero","gender":"male"}].
role is one of: hero, side, elder, child, ghost, villain. Exactly one hero. gender is male or female. Use names in the story when present; do not add unrelated characters.`;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (signal?.aborted) throw new DOMException('Bekor qilindi', 'AbortError');
    if (attempt) onRetry?.();
    try {
      const raw = await ai.json<unknown>(attempt ? `${prompt}\nYour previous response was unusable. Output only a valid JSON array with at least one named character; do not invent characters.` : prompt, 800, signal);
      if (signal?.aborted) throw new DOMException('Bekor qilindi', 'AbortError');
      const cast = parseCast(raw);
      if (cast.length) return cast;
    } catch (e) {
      if (signal?.aborted) throw new DOMException('Bekor qilindi', 'AbortError');
      if (!(e instanceof HorrorJsonError)) throw e;
    }
  }
  throw new Error('AI ikki urinishda ham nomli qahramon qaytarmadi. Qayta urinib ko‘ring yoki AI tanlovini o‘zgartiring. Mavjud kadrlar va ovoz saqlangan.');
}


/** Default: spatial continuity, narration-selected settings, and action coverage. */
export function buildStoryboard(script: string, durationSec: number, cast: CharacterDNA[], opts: StoryboardOpts, aiShots?: Shot[]): Shot[] {
  if (validAiShots(aiShots, durationSec)) return aiShots.map(s=>({...s}));
  const measured=opts.narration?.script===script?opts.narration.timings:undefined;
  // Use measured synthesized WAV boundaries; subdivide only within a combined chunk.
  const valid=measured?.length&&Math.abs(measured[measured.length-1]!.end-durationSec)<0.15&&measured.every((b,i)=>b.end>b.start&&Math.abs(b.start-(i?measured[i-1]!.end:0))<0.01);
  const beats=valid?measured!.flatMap((b,i)=>sentenceTimings(b.text,b.end-b.start).map(x=>({text:x.text,start:x.start+b.start,end:x.end+b.start,part:0}))):sentencesWithParts(script,durationSec);
  if(beats.length)beats[beats.length-1]!.end=durationSec;
  return beats.length&&durationSec>0?directHorrorBeats(beats,cast,opts.seed):[{start:0,end:Math.max(0,durationSec),kind:'black'}];
}
