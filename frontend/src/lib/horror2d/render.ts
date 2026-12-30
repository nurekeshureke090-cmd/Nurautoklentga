import { renderDirected } from './cinematic-render';
// Frame renderer: one pure function that paints the whole film at time t onto a canvas context.

import type { CaptionWord, HorrorProject, RoomKind, Shot, ShotActor, Vfx } from './types';
import { FPS, OUT_H, OUT_W, STAGE_H, STAGE_W } from './types';
import {
  GROUND_Y, clamp, drawArticulatedHand, drawChapterCard, drawCharacterBust, drawFlickeringDiya, drawFloatingParticles,
  drawFullBodyPuppet34, drawIndianBedroom, drawIndianCourtyard, drawIndianDiningRoom, drawIndianKitchenRoom,
  drawNightWindow, drawPendulumClock, drawRadialSpotlight, drawSepiaFlashback, drawShockwaveRings, drawSwingingLantern,
  drawVignette, easeInOut, hashString, hexRgba, isBlinking, jumpscareShake, lerp,
  type Ctx,
} from './draw';
import { mouthAt } from './lipsync';

export interface RenderOpts { width?: number; height?: number }
type RenderProject = Pick<HorrorProject, 'shots' | 'cast' | 'style'>;

// ───────────────────────── camera ─────────────────────────

export interface Camera { x: number; y: number; zoom: number }

/** Keeps the visible window inside the stage so no black edges ever show. */
export function clampCamera(c: Camera, viewW = OUT_W, viewH = OUT_H, stageW = STAGE_W, stageH = STAGE_H): Camera {
  const zoom = Math.max(c.zoom, viewW / stageW, viewH / stageH, 0.5);
  const halfW = viewW / 2 / zoom, halfH = viewH / 2 / zoom;
  return {
    zoom,
    x: Math.max(halfW, Math.min(stageW - halfW, c.x)),
    y: Math.max(halfH, Math.min(stageH - halfH, c.y)),
  };
}

export function findShot(shots: Shot[], t: number): Shot | null {
  if (!shots.length) return null;
  let lo=0,hi=shots.length-1;while(lo<=hi){const mid=(lo+hi)>>>1,s=shots[mid]!;if(t<s.start)hi=mid-1;else if(t>=s.end)lo=mid+1;else return s;}
  return t < shots[0]!.start ? shots[0]! : shots[shots.length - 1]!;
}

export function actorXAt(a: ShotActor, shot: Shot, t: number): number {
  if (a.walkToX === undefined) return a.x;
  const p = clamp((t - shot.start) / Math.max(0.001, shot.end - shot.start), 0, 1);
  return lerp(a.x, a.walkToX, p);
}

export function cameraAt(shot: Shot, t: number, view = { w: OUT_W, h: OUT_H }): Camera {
  const p = easeInOut((t - shot.start) / Math.max(0.001, shot.end - shot.start));
  const xs = (shot.actors ?? []).map((a) => actorXAt(a, shot, t));
  if (xs.length) {
    // Frame the actors: fit their spread, keep the floor in view so feet are never cut.
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const fit = Math.min(1.6, Math.max(1.05, view.w / (maxX - minX + 1000)));
    const zoom = fit * (shot.camera ? lerp(shot.camera.z0, shot.camera.z1, p) : lerp(1, 1.06, p));
    const drift = shot.camera ? (shot.camera.x1 - shot.camera.x0) * (p - 0.5) * 0.35 : 0;
    const halfH = view.h / 2 / zoom;
    return clampCamera({ x: (minX + maxX) / 2 + drift, y: 1035 - halfH, zoom }, view.w, view.h);
  }
  const cam = shot.camera
    ? { x: lerp(shot.camera.x0, shot.camera.x1, p), y: STAGE_H / 2, zoom: lerp(shot.camera.z0, shot.camera.z1, p) }
    : { x: STAGE_W / 2, y: STAGE_H / 2, zoom: lerp(1.0, 1.08, p) };
  return clampCamera(cam, view.w, view.h);
}

// ───────────────────────── captions ─────────────────────────

const QUOTES = /["“”«»„]/g;
const normWord = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

export function buildCaptionWords(text: string, start: number, end: number, dangerWords: string[]): CaptionWord[] {
  const raw = text.split(/\s+/).filter(Boolean);
  if (!raw.length || end <= start) return [];
  const danger = new Set(dangerWords.map(normWord).filter(Boolean));
  let inQuote = false;
  const items = raw.map((tok) => {
    // A straight quote opens at the start of a word and closes at its end.
    const opens = /^[(\[]*["“«„]/.test(tok);
    const closes = /["”»][)\].,!?…;:]*$/.test(tok) && !(opens && tok.replace(/[^"“”«»„]/g, '').length < 2);
    if (opens && !closes) inQuote = true;
    const dialogue = inQuote || opens || closes;
    if (closes && !opens) inQuote = false;
    if (opens && closes) inQuote = false;
    const clean = tok.replace(QUOTES, '');
    const weight = clean.length + 1 + (/[,;:]$/.test(clean) ? 1.5 : 0) + (/[.!?…]$/.test(clean) ? 3 : 0);
    return { clean, dialogue, weight };
  }).filter((i) => i.clean.length > 0);
  const total = items.reduce((s, i) => s + i.weight, 0);
  const dur = end - start;
  let acc = 0;
  return items.map((it) => {
    const s = start + (acc / total) * dur;
    acc += it.weight;
    const e = start + (acc / total) * dur;
    const tone: CaptionWord['tone'] = danger.has(normWord(it.clean)) ? 'danger' : it.dialogue ? 'dialogue' : 'narrator';
    return { text: it.clean, start: s, end: e, tone };
  });
}

/** Groups consecutive words: max 5 per group, break at gaps > 0.45 s or after sentence end. */
export function groupCaptions(words: CaptionWord[], maxWords = 5, maxGap = 0.45): CaptionWord[][] {
  const groups: CaptionWord[][] = [];
  let cur: CaptionWord[] = [];
  words.forEach((w, i) => {
    const prev = words[i - 1];
    if (cur.length && (cur.length >= maxWords || (prev && w.start - prev.end > maxGap) || /[.!?…]$/.test(prev?.text ?? ''))) {
      groups.push(cur); cur = [];
    }
    cur.push(w);
  });
  if (cur.length) groups.push(cur);
  return groups;
}

const groupCache = new WeakMap<CaptionWord[], CaptionWord[][]>();

function drawCaptions(ctx: Ctx, words: CaptionWord[], t: number, style: RenderProject['style'], w: number, h: number) {
  let groups = groupCache.get(words);
  if (!groups) { groups = groupCaptions(words); groupCache.set(words, groups); }
  const g = groups.find((grp, i) => {
    const next = groups![i + 1];
    const until = Math.min(grp[grp.length - 1]!.end + 0.12, next ? next[0]!.start : Infinity);
    return t >= grp[0]!.start && t < until;
  });
  if (!g) return;
  const ink = style === 'cutout_ink';
  const colors = ink
    ? { narrator: '#FFD54A', dialogue: '#FFFFFF', danger: '#E63946' }
    : { narrator: '#FFFFFF', dialogue: '#F5A623', danger: '#E63946' };
  let size = ink ? 80 : 72;
  const fam = ink ? '"Noto Serif", Georgia, "Times New Roman", serif' : '"Noto Sans", "Segoe UI", Arial, sans-serif';
  const setFont = () => { ctx.font = `bold ${size}px ${fam}`; };
  setFont();
  const space = () => ctx.measureText(' ').width;
  let total = g.reduce((s, x) => s + ctx.measureText(x.text).width, 0) + space() * (g.length - 1);
  const maxW = w * 0.9;
  if (total > maxW) { size = Math.floor(size * (maxW / total)); setFont(); total = g.reduce((s, x) => s + ctx.measureText(x.text).width, 0) + space() * (g.length - 1); }
  const y = h * 0.86;
  let x = w / 2 - total / 2;
  ctx.save();
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  if (!ink) {
    const padX = 34, padY = 20;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath();
    ctx.roundRect(x - padX, y - size / 2 - padY, total + padX * 2, size + padY * 2, 26);
    ctx.fill();
  }
  const pop = clamp((t - g[0]!.start) / 0.12, 0, 1);
  ctx.globalAlpha = 0.4 + 0.6 * pop;
  for (const word of g) {
    const ww = ctx.measureText(word.text).width;
    if (ink) {
      ctx.lineJoin = 'round'; ctx.lineWidth = 8; ctx.strokeStyle = '#000';
      ctx.strokeText(word.text, x, y);
    }
    ctx.fillStyle = colors[word.tone];
    ctx.fillText(word.text, x, y);
    x += ww + space();
  }
  ctx.restore();
}

// ───────────────────────── scene pieces ─────────────────────────

function drawRoom(ctx: Ctx, room: RoomKind, t: number, night: boolean, layer: 'bg' | 'fg' | 'all' = 'all') {
  switch (room) {
    case 'kitchen': drawIndianKitchenRoom(ctx, STAGE_W, STAGE_H, t, night); break;
    case 'courtyard': drawIndianCourtyard(ctx, STAGE_W, STAGE_H, t, night); break;
    case 'bedroom': drawIndianBedroom(ctx, STAGE_W, STAGE_H, t, night); break;
    default: drawIndianDiningRoom(ctx, STAGE_W, STAGE_H, t, night, layer);
  }
}

function blinkOffset(id: string) { return (hashString(id) % 1000) / 1000 * 3.2; }

function speakingMouth(mouth: Float32Array | null, t: number, speaking: boolean): number {
  if (!speaking) return 0;
  if (mouth) return mouthAt(mouth, t * FPS);
  return Math.max(0, Math.sin(t * 13)) * 0.7; // silent preview: fake flapping
}

function drawRoomShot(ctx: Ctx, project: RenderProject, shot: Shot, t: number, mouth: Float32Array | null, W: number, H: number) {
  const local = t - shot.start;
  const shake = shot.vfx?.includes('shake') ? jumpscareShake(local) : { dx: 0, dy: 0, sc: 1 };
  const cam = cameraAt(shot, t, { w: W, h: H });
  const room = shot.room ?? 'dining';
  const night = shot.night ?? true;
  ctx.save();
  ctx.translate(W / 2 + shake.dx, H / 2 + shake.dy);
  ctx.scale(cam.zoom * shake.sc * (W / OUT_W), cam.zoom * shake.sc * (H / OUT_H));
  ctx.translate(-cam.x, -cam.y);
  drawRoom(ctx, room, t, night, room === 'dining' ? 'bg' : 'all');
  const actors = (shot.actors ?? []).map((a) => ({ a, x: actorXAt(a, shot, t) })).sort((p, q) => p.x - q.x);
  for (const { a, x } of actors) {
    const dna = project.cast.find((c) => c.id === a.castId);
    if (!dna) continue;
    drawFullBodyPuppet34(ctx, dna, {
      x, groundY: GROUND_Y, scale: 1, facing: a.facing, posture: a.posture, pose: a.pose, prop: a.prop,
      emotion: a.emotion, mouthOpen: speakingMouth(mouth, t, a.speaking),
      blink: isBlinking(t, blinkOffset(a.castId)), t, inkOutline: project.style === 'cutout_ink',
      walkPhase: a.posture === 'walking' || a.walkToX !== undefined ? local * 7 : 0,
      redEyes: !!shot.vfx?.includes('red_eyes'),
    });
  }
  if (room === 'dining') drawRoom(ctx, room, t, night, 'fg');
  ctx.restore();
}

function drawCloseupShot(ctx: Ctx, project: RenderProject, shot: Shot, t: number, mouth: Float32Array | null, W: number, H: number) {
  drawRadialSpotlight(ctx, W, H, W / 2, H * 0.42, '#3A2212', '#070709', 900, 0.9);
  const c = shot.closeup;
  const dna = c && project.cast.find((x) => x.id === c.castId);
  if (!c || !dna) return;
  const p = easeInOut((t - shot.start) / Math.max(0.001, shot.end - shot.start));
  const s = lerp(4.0, 4.5, p) * (H / OUT_H);
  drawCharacterBust(ctx, dna, {
    cx: W / 2, cy: H * 0.46, scale: s, emotion: c.emotion, mouthOpen: speakingMouth(mouth, t, c.speaking),
    blink: isBlinking(t, blinkOffset(dna.id)), t, inkOutline: project.style === 'cutout_ink', redEyes: c.redEyes,
  });
}

function drawInsertShot(ctx: Ctx, project: RenderProject, shot: Shot, t: number, W: number, H: number) {
  drawRadialSpotlight(ctx, W, H, W / 2, H / 2, '#2A1A12', '#050507', 820, 0.85);
  const ins = shot.insert;
  if (!ins) return;
  const local = t - shot.start;
  const ink = project.style === 'cutout_ink';
  ctx.save();
  ctx.translate(W / 2, H / 2);
  const k = H / OUT_H;
  ctx.scale(k, k);
  switch (ins.kind) {
    case 'phone': {
      const buzz = Math.sin(local * 70) * 6 * (0.6 + 0.4 * Math.sin(local * 9));
      drawShockwaveRings(ctx, 0, 0, (local * 0.9) % 1.4, '#9ad0ff', 3);
      ctx.save(); ctx.translate(buzz, 0); ctx.rotate(buzz * 0.004);
      ctx.beginPath(); ctx.roundRect(-170, -330, 340, 660, 40); ctx.fillStyle = '#0d0d12'; ctx.fill();
      ctx.lineWidth = ink ? 8 : 3; ctx.strokeStyle = ink ? '#120709' : '#2a2a32'; ctx.stroke();
      const g = ctx.createLinearGradient(0, -300, 0, 300);
      g.addColorStop(0, '#1b3a5a'); g.addColorStop(1, '#0a1624');
      ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(-148, -300, 296, 600, 26); ctx.fill();
      ctx.fillStyle = `rgba(190,225,255,${0.8 + 0.2 * Math.sin(local * 12)})`;
      ctx.font = 'bold 40px "Noto Sans", Arial, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('+91 ••••• •••••', 0, -80);
      ctx.beginPath(); ctx.arc(-70, 190, 44, 0, Math.PI * 2); ctx.fillStyle = '#c0392b'; ctx.fill();
      ctx.beginPath(); ctx.arc(70, 190, 44, 0, Math.PI * 2); ctx.fillStyle = '#2e9e55'; ctx.fill();
      ctx.restore();
      break;
    }
    case 'clock': drawPendulumClock(ctx, 0, -190, ins.clockHour ?? 3, ins.clockMinute ?? 0, t, 2.1); break;
    case 'window': {
      const pulse = 0.5 + 0.5 * Math.sin(local * 2.2);
      drawNightWindow(ctx, 0, 0, 640, 760, t, shot.vfx?.includes('red_eyes') ? 0.4 + 0.5 * pulse : 0);
      break;
    }
    case 'diya': drawFlickeringDiya(ctx, 0, 120, t, 5, ink); break;
    case 'lantern': drawSwingingLantern(ctx, 0, -380, t, 3.2, ink); break;
    case 'hand': {
      const skin = project.cast[0]?.skin ?? '#8D5A3B';
      const sleeve = project.cast[0]?.outfitColor ?? '#E8E2D8';
      drawArticulatedHand(ctx, Math.sin(t * 1.5) * 20, 20, Math.sin(t * 1.1) * 0.12 - 0.15, 2.4, skin, sleeve, ['#E0B65C', '#C0392B'], ink);
      break;
    }
    case 'door': {
      const open = easeInOut(local / Math.max(0.5, shot.end - shot.start));
      const beam = ctx.createLinearGradient(0, 0, 0, 500);
      beam.addColorStop(0, hexRgba('#FFE7A8', 0.5 * open)); beam.addColorStop(1, hexRgba('#FFE7A8', 0));
      ctx.fillStyle = beam;
      ctx.beginPath(); ctx.moveTo(-150, 340); ctx.lineTo(150 + open * 260, 340); ctx.lineTo(380 + open * 420, 520); ctx.lineTo(-380, 520); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#1b0f08'; ctx.fillRect(-190, -380, 380, 720);
      ctx.fillStyle = hexRgba('#FFE7A8', 0.2 + 0.7 * open); ctx.fillRect(-170, -360, 340, 700);
      // swinging door leaf (perspective squash)
      const sx = Math.cos(open * 1.25);
      ctx.save(); ctx.translate(-170, 0); ctx.transform(sx, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#5a3a26'; ctx.fillRect(0, -360, 340, 700);
      ctx.strokeStyle = '#120709'; ctx.lineWidth = ink ? 6 : 2; ctx.strokeRect(0, -360, 340, 700);
      ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 4;
      ctx.strokeRect(30, -330, 280, 300); ctx.strokeRect(30, 10, 280, 300);
      ctx.beginPath(); ctx.arc(300, 0, 14, 0, Math.PI * 2); ctx.fillStyle = '#C8A050'; ctx.fill();
      ctx.restore();
      break;
    }
  }
  ctx.restore();
}

function applyVfx(ctx: Ctx, shot: Shot, vfx: Vfx[], t: number, W: number, H: number) {
  const local = t - shot.start;
  if (vfx.includes('fog')) drawFloatingParticles(ctx, W, H, t, 9, '#C9D2E0', 'fog', 0.8);
  if (vfx.includes('particles')) drawFloatingParticles(ctx, W, H, t, 40, '#FFE9C4', 'dust', 0.5);
  if (vfx.includes('sepia')) drawSepiaFlashback(ctx, W, H, t);
  if (vfx.includes('flicker')) {
    const f = 0.5 + 0.5 * Math.sin(t * 23) * Math.sin(t * 7.3 + 1.2);
    ctx.fillStyle = `rgba(0,0,0,${0.08 + f * 0.28})`; ctx.fillRect(0, 0, W, H);
    if (Math.sin(t * 41) > 0.93) { ctx.fillStyle = 'rgba(255,240,210,0.12)'; ctx.fillRect(0, 0, W, H); }
  }
  if (vfx.includes('red_eyes')) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 3);
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.95);
    g.addColorStop(0, 'rgba(120,0,0,0)'); g.addColorStop(1, `rgba(140,0,10,${0.25 + 0.25 * pulse})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  if (vfx.includes('shockwave')) drawShockwaveRings(ctx, W / 2, H / 2, local / 1.2, '#FFFFFF', 3);
}

// ───────────────────────── main entry ─────────────────────────

export function renderFrame(
  ctx: Ctx, project: RenderProject, t: number, mouth: Float32Array | null,
  captions: CaptionWord[] | null, opts: RenderOpts = {},
) {
  const W = opts.width ?? OUT_W, H = opts.height ?? OUT_H;
  ctx.save();
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  const shot = findShot(project.shots, t);
  if (shot) {
    if(shot.directed)renderDirected(ctx,project,shot,t,mouth,W,H);
    else switch (shot.kind) {
      case 'room': drawRoomShot(ctx, project, shot, t, mouth, W, H); break;
      case 'closeup': drawCloseupShot(ctx, project, shot, t, mouth, W, H); break;
      case 'insert': drawInsertShot(ctx, project, shot, t, W, H); break;
      case 'chapter_card': {
        const ch = shot.chapter;
        const prog = clamp((t - shot.start) / Math.max(0.5, (shot.end - shot.start) * 0.7), 0, 1);
        drawChapterCard(ctx, W, H, ch?.prevLabel ?? '', ch?.teaser ?? '', ch?.nextTitle ?? '', prog);
        break;
      }
      default: break;
    }
    if (!shot.directed && shot.kind !== 'black' && shot.kind !== 'chapter_card') {
      applyVfx(ctx, shot, shot.vfx ?? [], t, W, H);
    }
  }
  drawVignette(ctx, W, H, 0.72);
  if (captions && captions.length && shot && shot.kind !== 'chapter_card') drawCaptions(ctx, captions, t, project.style, W, H);
  ctx.restore();
}

/** Total film length in seconds (end of the last shot). */
export function projectDuration(shots: Shot[]): number {
  return shots.length ? Math.max(...shots.map((s) => s.end)) : 0;
}

