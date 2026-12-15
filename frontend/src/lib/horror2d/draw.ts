// Canvas2D port of the PyCairo horror engine: pure drawing helpers (no state, no DOM access).
// Stage space is 2800x1080; characters stand on GROUND_Y.

import type { CharacterDNA, Emotion, Pose, Posture, Prop } from './types';

export type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export const GROUND_Y = 940;
const INK = '#120709';
const TAU = Math.PI * 2;
const RAD = Math.PI / 180;

// ───────────────────────── math / colour helpers ─────────────────────────

export function hexRgba(hex: string, alpha = 1): string {
  const [r, g, b] = rgbOf(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}
function rgbOf(hex: string): [number, number, number] {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
/** amt -1..1: negative darkens, positive lightens. */
export function shade(hex: string, amt: number): string {
  const [r, g, b] = rgbOf(hex);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt)));
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const easeInOut = (t: number) => { const c = clamp(t, 0, 1); return c * c * (3 - 2 * c); };
export const easeOut = (t: number) => { const c = clamp(t, 0, 1); return 1 - (1 - c) * (1 - c); };

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function isBlinking(t: number, offset = 0, interval = 3.4, dur = 0.14): boolean {
  return ((t + offset) % interval + interval) % interval > interval - dur;
}

function ell(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(cx, cy, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, TAU);
}
function rrPath(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
/** Fill current path, then outline if ink style is on. */
function paint(ctx: Ctx, fill: string, ink: boolean, lw = 3.5) {
  ctx.fillStyle = fill;
  ctx.fill();
  if (ink) {
    ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.stroke();
  }
}
function box(ctx: Ctx, x: number, y: number, w: number, h: number, fill: string, ink: boolean, r = 0, lw = 3) {
  rrPath(ctx, x, y, w, h, r);
  paint(ctx, fill, ink, lw);
}
function glow(ctx: Ctx, x: number, y: number, r: number, color: string, alpha: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, hexRgba(color, alpha));
  g.addColorStop(1, hexRgba(color, 0));
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
}
function line(ctx: Ctx, pts: Array<[number, number]>, color: string, lw: number) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.stroke();
}

// ───────────────────────── atmosphere / VFX ─────────────────────────

export function drawRadialSpotlight(
  ctx: Ctx, w: number, h: number, cx: number, cy: number,
  innerHex = '#3A2212', outerHex = '#070709', radius = 680, innerAlpha = 0.85,
) {
  ctx.fillStyle = outerHex;
  ctx.fillRect(0, 0, w, h);
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
  g.addColorStop(0, hexRgba(innerHex, innerAlpha));
  g.addColorStop(1, hexRgba(innerHex, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

export function drawVignette(ctx: Ctx, w: number, h: number, strength = 0.72) {
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) * 0.55);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(0,0,0,${strength})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

export function drawFlickeringDiya(ctx: Ctx, x: number, y: number, t: number, scale = 1, ink = false) {
  const fl = 0.85 + 0.15 * Math.sin(t * 17 + x) + 0.08 * Math.sin(t * 31.7);
  glow(ctx, x, y - 22 * scale, 150 * scale * fl, '#FFB347', 0.5);
  ctx.save();
  ctx.translate(x, y); ctx.scale(scale, scale);
  // clay bowl
  ctx.beginPath();
  ctx.moveTo(-30, -8); ctx.quadraticCurveTo(-26, 16, 0, 18); ctx.quadraticCurveTo(26, 16, 30, -8);
  ctx.quadraticCurveTo(0, 2, -30, -8); ctx.closePath();
  paint(ctx, '#A8501F', ink, 3);
  // flame
  const sway = Math.sin(t * 9 + x * 0.1) * 3;
  const fh = 38 * fl;
  ctx.beginPath();
  ctx.moveTo(-8, -8);
  ctx.quadraticCurveTo(-12, -fh * 0.5, sway, -fh - 10);
  ctx.quadraticCurveTo(12, -fh * 0.5, 8, -8);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, -fh, 0, -8);
  g.addColorStop(0, '#FFF2B0'); g.addColorStop(0.55, '#FFB02E'); g.addColorStop(1, '#E2581C');
  ctx.fillStyle = g; ctx.fill();
  ctx.restore();
}

export function drawSwingingLantern(ctx: Ctx, x: number, y: number, t: number, scale = 1, ink = true) {
  const ang = Math.sin(t * 1.7) * 0.12;
  ctx.save();
  ctx.translate(x, y); ctx.scale(scale, scale); ctx.rotate(ang);
  line(ctx, [[0, -90], [0, 0]], INK, 4);
  glow(ctx, 0, 70, 230, '#FFB347', 0.42 + 0.06 * Math.sin(t * 13));
  box(ctx, -24, 0, 48, 12, '#2A2018', ink, 3);
  rrPath(ctx, -26, 12, 52, 96, 10);
  paint(ctx, '#FFC95C', ink, 3.5);
  ctx.fillStyle = 'rgba(255,240,170,0.85)';
  ell(ctx, 0, 62, 14, 22 + Math.sin(t * 11) * 2); ctx.fill();
  line(ctx, [[-13, 14], [-13, 106]], '#3a2a18', 3);
  line(ctx, [[13, 14], [13, 106]], '#3a2a18', 3);
  box(ctx, -28, 106, 56, 12, '#2A2018', ink, 3);
  ctx.restore();
}

export type ParticleMode = 'dust' | 'ember' | 'snow' | 'fog';
export function drawFloatingParticles(
  ctx: Ctx, w: number, h: number, t: number, count = 36,
  color = '#FFFFFF', mode: ParticleMode = 'dust', alphaScale = 0.55,
) {
  const rnd = mulberry32(777);
  ctx.save();
  for (let i = 0; i < count; i += 1) {
    const bx = rnd() * w, by = rnd() * h, sp = 0.2 + rnd() * 0.8, ph = rnd() * TAU, sz = 1.5 + rnd() * 3.5;
    let x = bx + Math.sin(t * sp + ph) * 40;
    let y = by;
    if (mode === 'ember') y = h - ((by + t * 60 * sp) % h);
    else if (mode === 'snow') { y = (by + t * 70 * sp) % h; x += Math.sin(t + ph) * 25; }
    else y = by + Math.cos(t * sp * 0.8 + ph) * 30;
    const a = alphaScale * (0.4 + 0.6 * Math.abs(Math.sin(t * sp + ph)));
    if (mode === 'fog') {
      const r = 180 + sz * 40;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, hexRgba(color, a * 0.22)); g.addColorStop(1, hexRgba(color, 0));
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    } else {
      ctx.fillStyle = hexRgba(mode === 'ember' ? '#FF9A3C' : color, a);
      ctx.beginPath(); ctx.arc(x, y, sz, 0, TAU); ctx.fill();
    }
  }
  ctx.restore();
}

export function drawSepiaFlashback(ctx: Ctx, w: number, h: number, t: number) {
  ctx.fillStyle = hexRgba('#B5894C', 0.24);
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 4; i += 1) {
    const sx = (i * 437 + Math.floor(t * 14) * (17 + i * 9)) % w;
    line(ctx, [[sx, 0], [sx + Math.sin(t + i) * 2, h]], 'rgba(242,224,184,0.22)', 1.6);
  }
  drawVignette(ctx, w, h, 0.68);
}

export function drawShockwaveRings(ctx: Ctx, cx: number, cy: number, progress: number, color = '#FFFFFF', rings = 3) {
  for (let i = 0; i < rings; i += 1) {
    const p = progress - i * 0.16;
    if (p > 0 && p < 1) {
      ctx.beginPath();
      ctx.arc(cx, cy, 35 + 480 * easeOut(p), 0, TAU);
      ctx.strokeStyle = hexRgba(color, 0.75 * (1 - p));
      ctx.lineWidth = Math.max(1.2, 4.5 * (1 - p));
      ctx.stroke();
    }
  }
}

export function jumpscareShake(localT: number, dur = 0.35, amp = 26): { dx: number; dy: number; sc: number } {
  if (localT < 0 || localT > dur) return { dx: 0, dy: 0, sc: 1 };
  const d = 1 - localT / dur;
  return { dx: Math.sin(localT * 82) * amp * d, dy: Math.cos(localT * 97) * amp * 0.7 * d, sc: 1 + 0.05 * d };
}

// ───────────────────────── wall / floor texture ─────────────────────────

export function drawWallTexture(ctx: Ctx, x: number, y: number, w: number, h: number, seed = 1, alpha = 0.07) {
  const rnd = mulberry32(seed * 9973 + 17);
  const n = Math.floor((w * h) / 1400);
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  for (let i = 0; i < n; i += 1) {
    const px = x + rnd() * w, py = y + rnd() * h, s = 1 + rnd() * 3;
    ctx.fillStyle = rnd() > 0.5 ? `rgba(0,0,0,${alpha})` : `rgba(255,240,220,${alpha * 0.7})`;
    ctx.fillRect(px, py, s * 2, s);
  }
  // hairline plaster cracks
  for (let c = 0; c < 3; c += 1) {
    let cx = x + rnd() * w, cy = y + rnd() * h * 0.5;
    ctx.beginPath(); ctx.moveTo(cx, cy);
    for (let k = 0; k < 7; k += 1) { cx += (rnd() - 0.5) * 30; cy += 10 + rnd() * 22; ctx.lineTo(cx, cy); }
    ctx.strokeStyle = `rgba(0,0,0,${alpha * 1.6})`; ctx.lineWidth = 1.2; ctx.stroke();
  }
  ctx.restore();
}

function drawWoodGrain(ctx: Ctx, x: number, y: number, w: number, h: number, horizontal = true, alpha = 0.14) {
  const rnd = mulberry32(Math.floor(x * 7 + y * 13 + w));
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  const lines = Math.max(3, Math.floor((horizontal ? h : w) / 9));
  for (let i = 0; i < lines; i += 1) {
    const o = rnd() * (horizontal ? h : w);
    ctx.beginPath();
    if (horizontal) { ctx.moveTo(x, y + o); ctx.bezierCurveTo(x + w * 0.3, y + o + 4, x + w * 0.6, y + o - 4, x + w, y + o + 1); }
    else { ctx.moveTo(x + o, y); ctx.bezierCurveTo(x + o + 4, y + h * 0.3, x + o - 4, y + h * 0.6, x + o + 1, y + h); }
    ctx.strokeStyle = `rgba(20,8,2,${alpha})`; ctx.lineWidth = 1.3; ctx.stroke();
  }
  ctx.restore();
}

function drawFloorSeam(ctx: Ctx, w: number, floorY: number) {
  const g = ctx.createLinearGradient(0, floorY - 6, 0, floorY + 40);
  g.addColorStop(0, 'rgba(0,0,0,0.5)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, floorY - 6, w, 46);
  line(ctx, [[0, floorY], [w, floorY]], 'rgba(0,0,0,0.55)', 3);
}

export function drawWallShadow(ctx: Ctx, cx: number, bottomY: number, height = 380, width = 120, offsetX = 32, alpha = 0.28) {
  ctx.save();
  ctx.translate(cx + offsetX, bottomY - height / 2);
  ctx.scale(1, height / width);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, width);
  g.addColorStop(0, `rgba(0,0,0,${alpha})`); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(-width, -width, width * 2, width * 2);
  ctx.restore();
}

// ───────────────────────── rooms ─────────────────────────

function nt(hex: string, night: boolean) { return night ? shade(hex, -0.52) : hex; }

function roomShell(
  ctx: Ctx, w: number, h: number, floorY: number, wallTop: string, wallBot: string, floorTop: string, floorBot: string,
  night: boolean, seed: number, tiles = false,
) {
  const g = ctx.createLinearGradient(0, 0, 0, floorY);
  g.addColorStop(0, nt(wallTop, night)); g.addColorStop(1, nt(wallBot, night));
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, floorY);
  drawWallTexture(ctx, 0, 0, w, floorY, seed, night ? 0.09 : 0.07);
  const f = ctx.createLinearGradient(0, floorY, 0, h);
  f.addColorStop(0, nt(floorTop, night)); f.addColorStop(1, nt(floorBot, night));
  ctx.fillStyle = f; ctx.fillRect(0, floorY, w, h - floorY);
  // perspective floor lines
  ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 2;
  if (tiles) {
    for (let x = -400; x < w + 400; x += 220) {
      ctx.beginPath(); ctx.moveTo(w / 2 + (x - w / 2) * 0.6, floorY); ctx.lineTo(w / 2 + (x - w / 2) * 1.6, h); ctx.stroke();
    }
    for (let y = floorY + 40; y < h; y += 50 + (y - floorY) * 0.3) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
  } else {
    for (let y = floorY + 36; y < h; y += 56) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
  }
  drawWoodGrain(ctx, 0, floorY, w, h - floorY, true, 0.1);
  drawFloorSeam(ctx, w, floorY);
  // baseboard
  ctx.fillStyle = nt('#3a261a', night); ctx.fillRect(0, floorY - 22, w, 22);
}
function nightTint(ctx: Ctx, w: number, h: number, night: boolean) {
  if (!night) return;
  ctx.fillStyle = 'rgba(6,8,30,0.30)'; ctx.fillRect(0, 0, w, h);
}

export function drawIndianKitchenRoom(ctx: Ctx, w = 2800, h = 1080, t = 0, night = true) {
  const floorY = 800;
  roomShell(ctx, w, h, floorY, '#8a5a3c', '#6e472f', '#6a5a50', '#3e322c', night, 11, true);
  // tiled backsplash
  ctx.save(); ctx.beginPath(); ctx.rect(200, 300, 1000, 280); ctx.clip();
  for (let ty = 300; ty < 580; ty += 56) for (let tx = 200; tx < 1200; tx += 56) {
    ctx.fillStyle = nt(((tx + ty) / 56) % 2 ? '#d7cdb8' : '#c9bea6', night); ctx.fillRect(tx, ty, 54, 54);
  }
  ctx.restore();
  // hanging utensil rail
  line(ctx, [[300, 230], [1100, 230]], nt('#2a1c14', night), 8);
  for (let i = 0; i < 6; i += 1) {
    const ux = 360 + i * 130;
    line(ctx, [[ux, 232], [ux, 300]], nt('#9a9a9a', night), 5);
    ell(ctx, ux, 322, 22, 24); ctx.fillStyle = nt('#a8a8a8', night); ctx.fill();
  }
  // counter + stove
  box(ctx, 200, 590, 1000, 220, nt('#5a3a26', night), true, 0);
  drawWoodGrain(ctx, 200, 600, 1000, 200, false, 0.16);
  box(ctx, 180, 556, 1040, 40, nt('#8c8780', night), true, 0);
  box(ctx, 360, 520, 400, 40, nt('#1d1d22', night), true, 6);
  for (const bx of [450, 670]) {
    ell(ctx, bx, 522, 46, 8); ctx.fillStyle = '#0a0a0c'; ctx.fill();
    for (let k = -3; k <= 3; k += 1) {
      const fh = 14 + 6 * Math.sin(t * 14 + k + bx);
      ctx.beginPath(); ctx.moveTo(bx + k * 11 - 5, 520); ctx.quadraticCurveTo(bx + k * 11, 520 - fh, bx + k * 11 + 5, 520);
      ctx.fillStyle = '#4aa8ff'; ctx.fill();
    }
  }
  // pot on the left burner
  box(ctx, 396, 440, 108, 78, nt('#b87a3a', night), true, 14);
  box(ctx, 388, 432, 124, 14, nt('#c98d4c', night), true, 6);
  ctx.save(); ctx.globalAlpha = 0.25;
  for (let i = 0; i < 3; i += 1) drawFogPuff(ctx, 450 + Math.sin(t + i) * 12, 410 - ((t * 40 + i * 50) % 150), 28 + i * 6);
  ctx.restore();
  // shelf with jars
  box(ctx, 1320, 440, 620, 24, nt('#5a3a26', night), true, 0);
  drawWoodGrain(ctx, 1320, 440, 620, 24, true, 0.2);
  const jarCols = ['#c4863a', '#8f2f2a', '#d8c27a', '#5f7a3a', '#a85a2a', '#b8b0a0'];
  jarCols.forEach((c, i) => {
    box(ctx, 1350 + i * 98, 366, 70, 74, nt(c, night), true, 10);
    box(ctx, 1358 + i * 98, 352, 54, 16, nt('#2a1c14', night), true, 4);
  });
  box(ctx, 1320, 640, 620, 24, nt('#5a3a26', night), true, 0);
  for (let i = 0; i < 4; i += 1) { ell(ctx, 1420 + i * 140, 622, 52, 16); paint(ctx, nt('#b9b2a2', night), true, 3); }
  // window
  drawNightWindow(ctx, 2250, 400, 300, 320, t, 0);
  // matkas
  for (let i = 0; i < 3; i += 1) {
    const mx = 2560 + i * 90, my = floorY - 20 - (i === 1 ? 24 : 0);
    ctx.beginPath(); ctx.ellipse(mx, my, 56, 70, 0, 0, TAU); paint(ctx, nt('#a8502a', night), true, 3);
    box(ctx, mx - 26, my - 86, 52, 20, nt('#a8502a', night), true, 6);
  }
  drawFlickeringDiya(ctx, 1500, 436, t, 0.7, true);
  nightTint(ctx, w, h, night);
}
function drawFogPuff(ctx: Ctx, x: number, y: number, r: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, 'rgba(255,255,255,0.8)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

export function drawIndianCourtyard(ctx: Ctx, w = 2800, h = 1080, t = 0, night = true) {
  const floorY = 780;
  const sky = ctx.createLinearGradient(0, 0, 0, floorY);
  sky.addColorStop(0, night ? '#07091c' : '#e8a45a'); sky.addColorStop(1, night ? '#1d2147' : '#fbe3b0');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
  if (night) {
    const rnd = mulberry32(5);
    for (let i = 0; i < 90; i += 1) {
      ctx.fillStyle = `rgba(255,250,230,${0.35 + 0.4 * Math.abs(Math.sin(t * 1.3 + i))})`;
      ctx.fillRect(rnd() * w, rnd() * 300, 2.4, 2.4);
    }
    glow(ctx, 2100, 150, 260, '#BCD0FF', 0.4);
    ctx.beginPath(); ctx.arc(2100, 150, 62, 0, TAU); ctx.fillStyle = '#F2F0DC'; ctx.fill();
    ctx.beginPath(); ctx.arc(2084, 138, 14, 0, TAU); ctx.fillStyle = 'rgba(0,0,0,0.08)'; ctx.fill();
  }
  // back wall with arches
  const wallC = nt('#a7826a', night);
  ctx.fillStyle = wallC; ctx.fillRect(0, 330, w, floorY - 330);
  drawWallTexture(ctx, 0, 330, w, floorY - 330, 21, 0.09);
  for (let i = 0; i < 4; i += 1) {
    const ax = 220 + i * 680;
    ctx.beginPath(); ctx.moveTo(ax, floorY - 22); ctx.lineTo(ax, 560); ctx.arc(ax + 130, 560, 130, Math.PI, 0); ctx.lineTo(ax + 260, floorY - 22); ctx.closePath();
    ctx.fillStyle = night ? '#0a0b1c' : '#f6d9a0'; ctx.fill();
    ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.stroke();
    box(ctx, ax - 36, 520, 36, floorY - 540, nt('#8a6550', night), true, 0);
    box(ctx, ax + 260, 520, 36, floorY - 540, nt('#8a6550', night), true, 0);
  }
  // courtyard floor
  const f = ctx.createLinearGradient(0, floorY, 0, h);
  f.addColorStop(0, nt('#7d7268', night)); f.addColorStop(1, nt('#4a423c', night));
  ctx.fillStyle = f; ctx.fillRect(0, floorY, w, h - floorY);
  ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 2;
  for (let x = -600; x < w + 600; x += 240) { ctx.beginPath(); ctx.moveTo(w / 2 + (x - w / 2) * 0.55, floorY); ctx.lineTo(w / 2 + (x - w / 2) * 1.7, h); ctx.stroke(); }
  for (let y = floorY + 30; y < h; y += 44 + (y - floorY) * 0.25) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
  drawFloorSeam(ctx, w, floorY);
  // tulsi platform
  box(ctx, 1300, 640, 200, 150, nt('#b59a82', night), true, 4);
  box(ctx, 1280, 620, 240, 30, nt('#c8ad94', night), true, 4);
  ctx.fillStyle = nt('#8a3a2a', night); ctx.fillRect(1380, 665, 40, 60);
  for (let i = 0; i < 16; i += 1) {
    const a = i * 0.7, lx = 1400 + Math.cos(a) * (14 + i * 3.2), ly = 580 - i * 7 + Math.sin(a * 1.9 + t * 0.8) * 3;
    ell(ctx, lx, ly, 18, 9, a); paint(ctx, nt(i % 2 ? '#3f7a3a' : '#4f8f45', night), true, 2.5);
  }
  drawFlickeringDiya(ctx, 1340, 618, t, 0.55, true);
  drawFlickeringDiya(ctx, 1460, 618, t + 1.3, 0.55, true);
  // charpai
  const cx = 2000, cy = 760;
  box(ctx, cx, cy - 70, 420, 70, nt('#5a3a26', night), true, 4);
  for (let i = 1; i < 14; i += 1) line(ctx, [[cx + i * 30, cy - 66], [cx + i * 30, cy - 6]], nt('#c8b48a', night), 3);
  for (const lx of [cx + 10, cx + 380]) box(ctx, lx, cy, 30, 70, nt('#5a3a26', night), true, 3);
  drawSwingingLantern(ctx, 520, 160, t, 1, true);
  nightTint(ctx, w, h, night);
}

export function drawIndianDiningRoom(ctx: Ctx, w = 2800, h = 1080, t = 0, night = true, layer: 'bg' | 'fg' | 'all' = 'all') {
  const floorY = 790;
  const tx0 = 800, tx1 = 2000;
  if (layer !== 'fg') {
    roomShell(ctx, w, h, floorY, '#8c6a4a', '#74543a', '#7a5238', '#4a2e20', night, 31);
    // wainscot panel
    box(ctx, 0, 520, w, 250, nt('#5e3c28', night), false);
    for (let x = 40; x < w; x += 180) box(ctx, x, 540, 140, 210, nt('#6a4630', night), true, 3, 2);
    // china cabinet
    box(ctx, 200, 240, 440, 560, nt('#4a2e1e', night), true, 4);
    drawWoodGrain(ctx, 200, 240, 440, 560, false, 0.18);
    box(ctx, 230, 270, 380, 300, nt('#10131c', night), true, 3);
    for (let i = 0; i < 3; i += 1) for (let j = 0; j < 4; j += 1) { ell(ctx, 275 + j * 95, 330 + i * 90, 34, 10); paint(ctx, nt('#d8d2c2', night), true, 2); }
    drawNightWindow(ctx, 2400, 420, 280, 340, t, 0);
    drawPendulumClock(ctx, 1400, 340, 11, 55, t, 1);
    // rug
    ctx.beginPath(); ctx.ellipse(1400, 900, 760, 120, 0, 0, TAU); ctx.fillStyle = nt('#7a1f2a', night); ctx.fill();
    ctx.strokeStyle = nt('#d4a44c', night); ctx.lineWidth = 6; ctx.stroke();
    // chair backs behind the table
    for (const cx of [960, 1300, 1640, 1900]) {
      box(ctx, cx - 50, 520, 100, 230, nt('#4a2a1a', night), true, 8);
      for (let k = 0; k < 4; k += 1) line(ctx, [[cx - 30 + k * 20, 535], [cx - 30 + k * 20, 735]], 'rgba(0,0,0,0.3)', 3);
    }
    // table top
    box(ctx, tx0, 690, tx1 - tx0, 34, nt('#7c4f30', night), true, 6);
    drawWoodGrain(ctx, tx0, 690, tx1 - tx0, 34, true, 0.22);
  }
  if (layer !== 'bg') {
    box(ctx, tx0 + 30, 724, tx1 - tx0 - 60, 120, nt('#5a3322', night), true, 4);
    drawWoodGrain(ctx, tx0 + 30, 724, tx1 - tx0 - 60, 120, true, 0.2);
    for (const lx of [tx0 + 40, tx1 - 100]) box(ctx, lx, 840, 60, 90, nt('#4a2a1a', night), true, 4);
    // dishes on table
    for (let i = 0; i < 4; i += 1) {
      const dx = 920 + i * 300;
      ell(ctx, dx, 686, 70, 14); paint(ctx, nt('#e4ddc8', night), true, 3);
      ell(ctx, dx, 684, 34, 7); ctx.fillStyle = nt(['#c4863a', '#8f2f2a', '#d8c27a', '#5f7a3a'][i]!, night); ctx.fill();
    }
    box(ctx, 1380, 630, 70, 56, nt('#b8b0a0', night), true, 8);
    drawFlickeringDiya(ctx, 1560, 684, t, 0.55, true);
    nightTint(ctx, w, h, night);
  }
}

export function drawIndianBedroom(ctx: Ctx, w = 2800, h = 1080, t = 0, night = true) {
  const floorY = 800;
  roomShell(ctx, w, h, floorY, '#6f5a78', '#5a4663', '#6a4a36', '#3e281c', night, 41);
  // picture frames
  box(ctx, 1380, 250, 150, 190, nt('#3a2418', night), true, 3);
  box(ctx, 1396, 266, 118, 158, nt('#a8906a', night), false);
  ell(ctx, 1455, 330, 24, 28); ctx.fillStyle = nt('#4a3a30', night); ctx.fill();
  // bed
  box(ctx, 160, 360, 60, 440, nt('#4a2a1a', night), true, 6);
  box(ctx, 160, 360, 1100, 40, nt('#4a2a1a', night), true, 6);
  drawWoodGrain(ctx, 160, 360, 60, 440, false, 0.2);
  box(ctx, 200, 610, 1060, 160, nt('#9c2f3a', night), true, 14);
  box(ctx, 200, 575, 1060, 60, nt('#d8d2c2', night), true, 14);
  box(ctx, 230, 540, 240, 76, nt('#ece6d6', night), true, 22);
  for (let i = 0; i < 6; i += 1) line(ctx, [[260 + i * 170, 640], [300 + i * 170, 760]], 'rgba(0,0,0,0.18)', 3);
  box(ctx, 1240, 360, 50, 440, nt('#4a2a1a', night), true, 6);
  // bedside table + lamp
  box(ctx, 1340, 640, 200, 160, nt('#5a3a26', night), true, 4);
  drawWoodGrain(ctx, 1340, 640, 200, 160, false, 0.18);
  box(ctx, 1424, 580, 32, 60, nt('#3a2a20', night), true, 3);
  ctx.beginPath(); ctx.moveTo(1396, 580); ctx.lineTo(1484, 580); ctx.lineTo(1464, 510); ctx.lineTo(1416, 510); ctx.closePath();
  paint(ctx, '#F2C46A', true, 3);
  if (night) glow(ctx, 1440, 540, 300, '#FFB65C', 0.4 + 0.03 * Math.sin(t * 9));
  // window with curtains
  drawNightWindow(ctx, 1840, 420, 300, 340, t, 0);
  box(ctx, 1640, 240, 90, 420, nt('#8a2a3a', night), true, 8);
  box(ctx, 1950, 240, 90, 420, nt('#8a2a3a', night), true, 8);
  // wardrobe
  box(ctx, 2200, 260, 460, 540, nt('#4a2e1e', night), true, 4);
  drawWoodGrain(ctx, 2200, 260, 460, 540, false, 0.2);
  line(ctx, [[2430, 270], [2430, 790]], INK, 4);
  box(ctx, 2400, 520, 14, 60, nt('#c8a050', night), true, 4);
  box(ctx, 2446, 520, 14, 60, nt('#c8a050', night), true, 4);
  // rug
  ctx.beginPath(); ctx.ellipse(1050, 930, 560, 80, 0, 0, TAU); ctx.fillStyle = nt('#3a4a6a', night); ctx.fill();
  nightTint(ctx, w, h, night);
}

export function drawNightWindow(ctx: Ctx, cx: number, cy: number, w: number, h: number, t: number, redEyesAlpha = 0, snow = false) {
  const x = cx - w / 2, y = cy - h / 2;
  box(ctx, x - 16, y - 16, w + 32, h + 32, '#3a2418', true, 6, 4);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#05071a'); g.addColorStop(1, '#1c2350');
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  glow(ctx, x + w * 0.72, y + h * 0.25, w * 0.6, '#BCD0FF', 0.35);
  ctx.beginPath(); ctx.arc(x + w * 0.72, y + h * 0.25, w * 0.1, 0, TAU); ctx.fillStyle = '#EEF0DC'; ctx.fill();
  // tree silhouette
  ctx.strokeStyle = '#04050d'; ctx.lineCap = 'round';
  const sway = Math.sin(t * 0.9) * 6;
  for (const [bx, by, ex, ey, lw] of [[0, 1, 0.35, 0.55, 12], [0.35, 0.55, 0.6 + sway / w, 0.35, 8], [0.35, 0.55, 0.15, 0.25, 7], [0.5, 0.45, 0.45, 0.15, 5]] as const) {
    ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(x + w * bx, y + h * by); ctx.lineTo(x + w * ex, y + h * ey); ctx.stroke();
  }
  if (redEyesAlpha > 0.01) {
    const ex = x + w * 0.38, ey = y + h * 0.62;
    for (const dx of [-26, 26]) {
      glow(ctx, ex + dx, ey, 60, '#FF1E1E', redEyesAlpha);
      ctx.beginPath(); ctx.ellipse(ex + dx, ey, 11, 6, dx > 0 ? -0.25 : 0.25, 0, TAU);
      ctx.fillStyle = `rgba(255,50,40,${redEyesAlpha})`; ctx.fill();
    }
  }
  if (snow) drawFloatingParticles(ctx, w, h, t, 20, '#FFFFFF', 'snow', 0.6);
  ctx.restore();
  line(ctx, [[cx, y], [cx, y + h]], '#3a2418', 8);
  line(ctx, [[x, cy], [x + w, cy]], '#3a2418', 8);
  ctx.strokeStyle = INK; ctx.lineWidth = 3.5; ctx.strokeRect(x, y, w, h);
}

export function drawPendulumClock(ctx: Ctx, cx: number, cy: number, hour: number, minute: number, t: number, scale = 1) {
  ctx.save();
  ctx.translate(cx, cy); ctx.scale(scale, scale);
  box(ctx, -80, -110, 160, 420, '#4a2a1a', true, 14);
  drawWoodGrain(ctx, -80, -110, 160, 420, false, 0.22);
  ell(ctx, 0, -20, 66, 66); paint(ctx, '#EDE4CC', true, 4);
  for (let i = 0; i < 12; i += 1) {
    const a = i * 30 * RAD;
    line(ctx, [[Math.sin(a) * 52, -20 - Math.cos(a) * 52], [Math.sin(a) * 60, -20 - Math.cos(a) * 60]], INK, i % 3 === 0 ? 4 : 2);
  }
  const ha = ((hour % 12) + minute / 60) * 30 * RAD, ma = minute * 6 * RAD;
  line(ctx, [[0, -20], [Math.sin(ha) * 32, -20 - Math.cos(ha) * 32]], INK, 6);
  line(ctx, [[0, -20], [Math.sin(ma) * 50, -20 - Math.cos(ma) * 50]], INK, 4);
  box(ctx, -52, 70, 104, 210, '#150b07', true, 8);
  const sw = Math.sin(t * 3.2) * 0.35;
  ctx.save(); ctx.translate(0, 80); ctx.rotate(sw);
  line(ctx, [[0, 0], [0, 150]], '#C8A050', 5);
  ctx.beginPath(); ctx.arc(0, 160, 24, 0, TAU); paint(ctx, '#D8B060', true, 3);
  ctx.restore();
  ctx.restore();
}

export function drawArticulatedHand(
  ctx: Ctx, x: number, y: number, angle = 0, scale = 1, skin = '#8D5A3B', sleeve = '#E8E2D8',
  bangles: string[] | null = null, ink = false, flipX = false,
) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(angle); ctx.scale(flipX ? -scale : scale, scale);
  // sleeve cuff coming from below
  rrPath(ctx, -60, 80, 120, 200, 20); paint(ctx, sleeve, ink, 4);
  // forearm
  rrPath(ctx, -42, 20, 84, 90, 22); paint(ctx, skin, ink, 4);
  (bangles ?? []).forEach((c, i) => { rrPath(ctx, -46, 36 + i * 14, 92, 10, 5); paint(ctx, c, ink, 2.5); });
  // palm
  rrPath(ctx, -48, -60, 96, 90, 28); paint(ctx, skin, ink, 4);
  // four fingers with two knuckles each
  const fx = [-34, -12, 11, 33], fl = [62, 78, 72, 56];
  fx.forEach((px, i) => {
    const curl = Math.sin(i * 1.3) * 0.08;
    ctx.save(); ctx.translate(px, -56); ctx.rotate(curl + (i - 1.5) * 0.06);
    rrPath(ctx, -10, -fl[i]! * 0.55, 20, fl[i]! * 0.6, 10); paint(ctx, skin, ink, 3.5);
    ctx.translate(0, -fl[i]! * 0.5); ctx.rotate(curl * 1.5);
    rrPath(ctx, -9, -fl[i]! * 0.5, 18, fl[i]! * 0.55, 9); paint(ctx, skin, ink, 3.5);
    ctx.restore();
  });
  // thumb
  ctx.save(); ctx.translate(-44, -4); ctx.rotate(-0.8);
  rrPath(ctx, -12, -50, 24, 56, 12); paint(ctx, skin, ink, 3.5);
  ctx.restore();
  ctx.restore();
}

export function drawChapterCard(ctx: Ctx, w: number, h: number, prevLabel: string, teaser: string, nextTitle: string, progress: number) {
  drawRadialSpotlight(ctx, w, h, w / 2, h / 2, '#330B0E', '#070507', 780);
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.font = 'bold 54px "Noto Serif", Georgia, serif';
  if (prevLabel) {
    ctx.fillStyle = `rgba(210,200,200,${easeOut(progress * 3) * 0.75})`;
    ctx.fillText(prevLabel, w / 2, h * 0.3);
  }
  if (teaser && progress > 0.2) {
    ctx.font = 'italic 64px "Noto Serif", Georgia, serif';
    ctx.fillStyle = `rgba(245,245,245,${easeOut((progress - 0.2) * 3)})`;
    ctx.fillText(teaser, w / 2, h * 0.44, w * 0.86);
  }
  if (nextTitle && progress > 0.42) {
    ctx.font = 'bold 150px "Noto Serif", Georgia, serif';
    ctx.fillStyle = hexRgba('#E63946', easeOut((progress - 0.42) * 3.2));
    ctx.fillText(nextTitle, w / 2, h * 0.64, w * 0.86);
    line(ctx, [[w / 2 - 220, h * 0.69], [w / 2 + 220, h * 0.69]], hexRgba('#E63946', 0.7 * easeOut((progress - 0.5) * 3)), 3);
  }
}

// ───────────────────────── characters ─────────────────────────

const BUILD = {
  slim: { w: 0.86, belly: 0 },
  average: { w: 1, belly: 3 },
  broad: { w: 1.16, belly: 4 },
  stout: { w: 1.16, belly: 16 },
} as const;
const UPPER = 112, FORE = 104, THIGH = 125, SHIN = 125;

export interface PuppetOpts {
  x: number; groundY: number; scale: number; facing: 'left' | 'right';
  posture: Posture; pose: Pose; prop: Prop; emotion: Emotion;
  mouthOpen: number; blink: boolean; t: number; inkOutline: boolean; walkPhase: number;
  redEyes?: boolean;
}
export interface BustOpts {
  cx: number; cy: number; scale: number; emotion: Emotion; mouthOpen: number; blink: boolean;
  t: number; inkOutline: boolean; redEyes?: boolean; facing?: 'left' | 'right';
}

type ArmAngles = [number, number];
function armPose(pose: Pose, t: number, mouth: number): { near: ArmAngles; far: ArmAngles } {
  const br = Math.sin(t * 2.1) * 2;
  switch (pose) {
    case 'cooking': return { near: [38 + Math.sin(t * 3) * 6, 78], far: [22, 55] };
    case 'arms_folded': return { near: [24, 112], far: [14, 100] };
    case 'pointing': return { near: [84, 86], far: [5, 8] };
    case 'blessing': return { near: [58, 150 + br], far: [6, 8] };
    case 'holding_phone': return { near: [42, 138], far: [10, 55] };
    case 'holding_diya': return { near: [34, 98], far: [26, 92] };
    case 'talking': return { near: [38 + mouth * 14 + Math.sin(t * 4) * 4, 108 + mouth * 20], far: [8, 14] };
    case 'scared_hands': return { near: [52, 166], far: [44, 160] };
    default: return { near: [7 + br, 10], far: [-6 - br, 6] };
  }
}

function limb(ctx: Ctx, pts: Array<[number, number]>, color: string, w: number, ink: boolean) {
  if (ink) line(ctx, pts, INK, w + 7);
  line(ctx, pts, color, w);
}

function drawArm(
  ctx: Ctx, sx: number, sy: number, upDeg: number, foDeg: number, skin: string, sleeve: string,
  fullSleeve: boolean, ink: boolean, bangles: string | null,
): { hx: number; hy: number; ang: number } {
  const ex = sx + Math.sin(upDeg * RAD) * UPPER, ey = sy + Math.cos(upDeg * RAD) * UPPER;
  const wx = ex + Math.sin(foDeg * RAD) * FORE, wy = ey + Math.cos(foDeg * RAD) * FORE;
  limb(ctx, [[sx, sy], [ex, ey], [wx, wy]], skin, 21, ink);
  if (fullSleeve) {
    const fx = ex + (wx - ex) * 0.8, fy = ey + (wy - ey) * 0.8;
    line(ctx, [[sx, sy], [ex, ey], [fx, fy]], sleeve, 25);
    line(ctx, [[sx, sy], [ex, ey]], shade(sleeve, -0.12), 2);
  } else {
    line(ctx, [[sx, sy], [sx + (ex - sx) * 0.55, sy + (ey - sy) * 0.55]], sleeve, 26);
  }
  if (bangles) {
    line(ctx, [[wx - 6 * Math.cos(foDeg * RAD), wy + 6], [wx + 6 * Math.cos(foDeg * RAD), wy - 4]], bangles, 6);
  }
  const hx = wx + Math.sin(foDeg * RAD) * 10, hy = wy + Math.cos(foDeg * RAD) * 10;
  ctx.beginPath(); ctx.arc(hx, hy, 13, 0, TAU); paint(ctx, skin, ink, 3);
  return { hx, hy, ang: foDeg };
}

function drawHeldProp(ctx: Ctx, prop: Prop, hx: number, hy: number, ang: number, t: number, ink: boolean, mouth: number) {
  ctx.save();
  ctx.translate(hx, hy);
  switch (prop) {
    case 'ladle': {
      ctx.rotate(-(90 - ang) * RAD * 0.5);
      line(ctx, [[0, 0], [60, -44]], '#6a4a2a', 7);
      ctx.beginPath(); ctx.arc(64, -48, 15, 0, TAU); paint(ctx, '#aaa', ink, 3);
      break;
    }
    case 'phone': {
      ctx.rotate(-0.25);
      rrPath(ctx, -4, -52, 34, 60, 6); paint(ctx, '#15151a', ink, 3);
      ctx.fillStyle = `rgba(150,210,255,${0.75 + 0.25 * Math.sin(t * 10)})`; ctx.fillRect(-1, -48, 28, 50);
      glow(ctx, 14, -30, 70, '#9ad0ff', 0.35 + mouth * 0.2);
      break;
    }
    case 'diya': drawFlickeringDiya(ctx, 8, -6, t, 0.55, ink); break;
    case 'plate': {
      ell(ctx, 6, -4, 44, 12); paint(ctx, '#e4ddc8', ink, 3);
      ell(ctx, 6, -8, 22, 6); ctx.fillStyle = '#c4863a'; ctx.fill();
      break;
    }
    case 'lantern': drawSwingingLantern(ctx, 4, 6, t, 0.45, ink); break;
    default: break;
  }
  ctx.restore();
}

interface TorsoCfg { ink: boolean; t: number; sway: number; sitting: boolean }

function drawTorso(ctx: Ctx, dna: CharacterDNA, sY: number, hipY: number, cfg: TorsoCfg) {
  const b = BUILD[dna.bodyBuild];
  const sw = 58 * b.w, ww = 46 * b.w + b.belly, hw = 54 * b.w + b.belly * 0.6;
  const c = dna.outfitColor, a = dna.accentColor, ink = cfg.ink;
  const dark = shade(c, -0.55);
  const bodyPath = (hem: number, flare = 0) => {
    ctx.beginPath();
    ctx.moveTo(-sw, sY + 14); ctx.quadraticCurveTo(-sw + 4, sY, -sw + 22, sY - 2);
    ctx.lineTo(sw - 22, sY - 2); ctx.quadraticCurveTo(sw - 4, sY, sw, sY + 14);
    ctx.lineTo(ww, hipY - 70); ctx.lineTo(hw, hipY + 8);
    ctx.lineTo(hw + flare, hem); ctx.lineTo(-hw - flare, hem);
    ctx.lineTo(-hw, hipY + 8); ctx.lineTo(-ww, hipY - 70); ctx.closePath();
  };
  switch (dna.outfit) {
    case 'saree': {
      bodyPath(hipY - 60); paint(ctx, a, ink);
      // midriff
      box(ctx, -ww + 2, hipY - 90, ww * 2 - 4, 40, dna.skin, false);
      // skirt
      const bottom = cfg.sitting ? hipY + 70 : -6;
      ctx.beginPath();
      ctx.moveTo(-hw, hipY - 62); ctx.lineTo(hw, hipY - 62);
      ctx.lineTo(hw + 24 + cfg.sway, bottom); ctx.lineTo(-hw - 24 + cfg.sway, bottom); ctx.closePath();
      paint(ctx, c, ink);
      for (let i = -3; i <= 3; i += 1) line(ctx, [[i * 14, hipY - 40], [i * 20 + cfg.sway * 0.5, bottom - 6]], shade(c, -0.25), 2.2);
      ctx.beginPath(); ctx.moveTo(-hw - 22 + cfg.sway, bottom - 10); ctx.lineTo(hw + 22 + cfg.sway, bottom - 10);
      ctx.strokeStyle = a; ctx.lineWidth = 8; ctx.stroke();
      // pallu across the chest
      ctx.beginPath();
      ctx.moveTo(-sw + 8, sY + 4); ctx.lineTo(-sw + 40, sY + 4); ctx.lineTo(hw + 6, hipY + 10); ctx.lineTo(hw - 30, hipY + 14); ctx.closePath();
      paint(ctx, c, ink);
      line(ctx, [[-sw + 24, sY + 10], [hw - 12, hipY + 10]], a, 5);
      break;
    }
    case 'salwar': {
      bodyPath(hipY + 110, 12); paint(ctx, c, ink);
      line(ctx, [[0, sY + 6], [0, hipY + 100]], shade(c, -0.25), 2.5);
      ctx.beginPath();
      ctx.moveTo(-sw + 10, sY + 2); ctx.lineTo(-sw + 38, sY + 2); ctx.lineTo(hw + 10, hipY + 30); ctx.lineTo(hw - 22, hipY + 40); ctx.closePath();
      paint(ctx, a, ink);
      break;
    }
    case 'kurta': {
      bodyPath(hipY + 118, 10); paint(ctx, c, ink);
      line(ctx, [[0, sY + 4], [0, hipY - 20]], a, 4);
      for (let i = 0; i < 4; i += 1) { ctx.beginPath(); ctx.arc(0, sY + 30 + i * 28, 3.5, 0, TAU); ctx.fillStyle = a; ctx.fill(); }
      line(ctx, [[-hw - 8, hipY + 112], [hw + 8, hipY + 112]], a, 5);
      break;
    }
    case 'shawl': {
      bodyPath(hipY + 110, 6); paint(ctx, shade(c, -0.15), ink);
      ctx.beginPath();
      ctx.moveTo(-sw - 12, sY + 20); ctx.quadraticCurveTo(0, sY - 24, sw + 12, sY + 20);
      ctx.lineTo(sw + 24, hipY - 20); ctx.lineTo(-sw - 24, hipY - 20); ctx.closePath();
      paint(ctx, a, ink);
      for (let i = 0; i < 10; i += 1) line(ctx, [[-sw - 24 + i * ((sw * 2 + 48) / 9), hipY - 20], [-sw - 24 + i * ((sw * 2 + 48) / 9), hipY - 6]], shade(a, -0.3), 3);
      break;
    }
    default: {
      // shirt_pants, uniform, tshirt: shirt tucked into pants
      bodyPath(hipY + 8); paint(ctx, c, ink);
      box(ctx, -hw, hipY - 8, hw * 2, 18, dark, ink, 3, 2.5);
      if (dna.outfit === 'tshirt') {
        ctx.beginPath(); ctx.arc(0, sY + 2, 20, 0, Math.PI); paint(ctx, shade(c, -0.3), ink, 3);
      } else {
        ctx.beginPath(); ctx.moveTo(-22, sY); ctx.lineTo(0, sY + 34); ctx.lineTo(22, sY); ctx.closePath();
        paint(ctx, shade(c, 0.5), ink, 3);
        line(ctx, [[0, sY + 34], [0, hipY - 10]], shade(c, -0.3), 2.5);
        if (dna.outfit === 'uniform') {
          box(ctx, 6, sY + 60, 34, 30, shade(c, -0.15), ink, 3, 2.5);
          ctx.beginPath(); ctx.moveTo(-6, sY + 34); ctx.lineTo(6, sY + 34); ctx.lineTo(10, sY + 130); ctx.lineTo(0, sY + 142); ctx.lineTo(-10, sY + 130); ctx.closePath();
          paint(ctx, a, ink, 3);
        }
      }
    }
  }
}

function legColor(dna: CharacterDNA): string {
  switch (dna.outfit) {
    case 'saree': return shade(dna.outfitColor, -0.2);
    case 'salwar': return shade(dna.outfitColor, -0.25);
    case 'uniform': return '#2a2f3a';
    default: return shade(dna.outfitColor, -0.6);
  }
}

function drawLeg(ctx: Ctx, hx: number, hipY: number, thigh: number, shin: number, color: string, w: number, ink: boolean) {
  const kx = hx + Math.sin(thigh * RAD) * THIGH, ky = hipY + Math.cos(thigh * RAD) * THIGH;
  const ax = kx + Math.sin(shin * RAD) * SHIN, ay = ky + Math.cos(shin * RAD) * SHIN;
  limb(ctx, [[hx, hipY], [kx, ky], [ax, ay]], color, w, ink);
  ell(ctx, ax + 16, ay - 8, 28, 12); paint(ctx, '#1a1210', ink, 3);
}

// ── head ──

const FACE: Record<CharacterDNA['faceShape'], { rx: number; ry: number; cw: number; flat: boolean }> = {
  oval: { rx: 50, ry: 62, cw: 0.62, flat: false },
  round: { rx: 58, ry: 58, cw: 0.78, flat: false },
  square: { rx: 54, ry: 58, cw: 0.9, flat: true },
  long: { rx: 46, ry: 72, cw: 0.62, flat: false },
  sharp: { rx: 50, ry: 64, cw: 0.38, flat: false },
};

function facePath(ctx: Ctx, rx: number, ry: number, cw: number, flat: boolean) {
  ctx.beginPath();
  ctx.moveTo(0, -ry);
  ctx.bezierCurveTo(rx * 0.95, -ry, rx, -ry * 0.55, rx, -ry * 0.05);
  ctx.bezierCurveTo(rx, ry * 0.4, cw * rx * 1.15, ry * 0.7, cw * rx, ry * 0.88);
  if (flat) { ctx.lineTo(cw * rx * 0.7, ry); ctx.lineTo(-cw * rx * 0.7, ry); ctx.lineTo(-cw * rx, ry * 0.88); }
  else { ctx.bezierCurveTo(cw * rx * 0.7, ry * 1.02, cw * rx * 0.3, ry, 0, ry); ctx.bezierCurveTo(-cw * rx * 0.3, ry, -cw * rx * 0.7, ry * 1.02, -cw * rx, ry * 0.88); }
  ctx.bezierCurveTo(-cw * rx * 1.15, ry * 0.7, -rx, ry * 0.4, -rx, -ry * 0.05);
  ctx.bezierCurveTo(-rx, -ry * 0.55, -rx * 0.95, -ry, 0, -ry);
  ctx.closePath();
}

interface HeadCfg { emotion: Emotion; mouthOpen: number; blink: boolean; t: number; ink: boolean; redEyes: boolean }

function drawHairBack(ctx: Ctx, dna: CharacterDNA, rx: number, ry: number, ink: boolean) {
  const hc = dna.hair;
  switch (dna.hairStyle) {
    case 'long_loose':
      ctx.beginPath(); ctx.moveTo(-rx - 8, -ry * 0.5); ctx.quadraticCurveTo(-rx - 24, ry * 1.4, -rx * 0.5, ry * 2.6);
      ctx.lineTo(rx * 0.9, ry * 2.6); ctx.quadraticCurveTo(rx + 20, ry * 1.2, rx + 8, -ry * 0.5); ctx.closePath(); paint(ctx, hc, ink); break;
    case 'braid':
      for (let i = 0; i < 7; i += 1) { ell(ctx, -rx - 6 - i * 3, ry * 0.6 + i * 26, 15 - i, 15); paint(ctx, i % 2 ? shade(hc, 0.1) : hc, ink, 2.5); }
      break;
    case 'bob_cut':
      ctx.beginPath(); ctx.moveTo(-rx - 10, -ry * 0.4); ctx.lineTo(-rx - 12, ry * 0.9); ctx.quadraticCurveTo(0, ry * 1.1, rx + 12, ry * 0.9); ctx.lineTo(rx + 10, -ry * 0.4); ctx.closePath(); paint(ctx, hc, ink); break;
    case 'hooded_saree':
      ctx.beginPath(); ctx.moveTo(-rx - 22, ry * 1.5); ctx.quadraticCurveTo(-rx - 34, -ry * 1.3, 0, -ry * 1.3);
      ctx.quadraticCurveTo(rx + 34, -ry * 1.3, rx + 22, ry * 1.5); ctx.closePath(); paint(ctx, dna.outfitColor, ink); break;
    case 'bun':
      ell(ctx, -rx * 0.55, -ry - 14, 26, 24); paint(ctx, hc, ink); break;
    default: break;
  }
}

function drawHairFront(ctx: Ctx, dna: CharacterDNA, rx: number, ry: number, ink: boolean) {
  const hc = dna.hair, st = dna.hairStyle;
  const cap = (depth: number, extra = 4) => {
    ctx.beginPath(); ctx.moveTo(-rx - extra, -ry * 0.05);
    ctx.bezierCurveTo(-rx - extra, -ry * 1.25, rx + extra, -ry * 1.25, rx + extra, -ry * 0.05);
    ctx.lineTo(rx * 0.8, -ry * depth); ctx.quadraticCurveTo(0, -ry * (depth + 0.2), -rx * 0.8, -ry * depth); ctx.closePath();
  };
  switch (st) {
    case 'short_male': cap(0.55); paint(ctx, hc, ink); break;
    case 'parted_male': cap(0.5); paint(ctx, hc, ink); line(ctx, [[-rx * 0.2, -ry * 1.05], [-rx * 0.1, -ry * 0.55]], shade(hc, 0.35), 2.5); break;
    case 'curly_male':
      for (let i = 0; i < 9; i += 1) { const a = Math.PI + (i / 8) * Math.PI; ell(ctx, Math.cos(a) * (rx + 4), -ry * 0.15 + Math.sin(a) * (ry * 1.02), 17, 17); paint(ctx, hc, ink, 2.5); }
      cap(0.6, 0); paint(ctx, hc, false);
      break;
    case 'balding_elder':
      for (const sx of [-1, 1]) { ctx.beginPath(); ctx.ellipse(sx * (rx + 2), -ry * 0.1, 12, 26, 0, 0, TAU); paint(ctx, '#8a8a90', ink, 2.5); }
      ctx.fillStyle = 'rgba(255,255,255,0.18)'; ell(ctx, -rx * 0.2, -ry * 0.8, 16, 7, -0.4); ctx.fill();
      break;
    case 'turban':
      ctx.beginPath(); ctx.ellipse(0, -ry * 0.75, rx + 14, ry * 0.62, -0.08, 0, TAU); paint(ctx, dna.accentColor, ink);
      for (let i = 0; i < 4; i += 1) line(ctx, [[-rx - 8, -ry * 0.95 + i * 16], [rx + 8, -ry * 0.55 + i * 11 - 8]], shade(dna.accentColor, -0.3), 3);
      break;
    case 'cap_worker':
      ctx.beginPath(); ctx.ellipse(0, -ry * 0.55, rx + 6, ry * 0.5, 0, Math.PI, 0); ctx.closePath(); paint(ctx, dna.outfitColor, ink);
      ctx.beginPath(); ctx.ellipse(rx * 0.7, -ry * 0.12, rx * 0.65, 8, 0, 0, TAU); paint(ctx, shade(dna.outfitColor, -0.2), ink, 3);
      break;
    case 'long_loose': case 'braid': case 'bob_cut': cap(0.5, 6); paint(ctx, hc, ink); break;
    case 'bun': cap(0.52); paint(ctx, hc, ink); break;
    case 'hooded_saree':
      ctx.beginPath(); ctx.moveTo(-rx - 14, ry * 0.2); ctx.quadraticCurveTo(-rx - 16, -ry * 1.15, 0, -ry * 1.15);
      ctx.quadraticCurveTo(rx + 16, -ry * 1.15, rx + 14, ry * 0.2); ctx.quadraticCurveTo(rx * 0.7, -ry * 0.55, 0, -ry * 0.62);
      ctx.quadraticCurveTo(-rx * 0.7, -ry * 0.55, -rx - 14, ry * 0.2); ctx.closePath(); paint(ctx, dna.outfitColor, ink);
      break;
    default: break;
  }
}

function drawHead(ctx: Ctx, dna: CharacterDNA, cfg: HeadCfg) {
  const { rx, ry, cw, flat } = FACE[dna.faceShape];
  const { emotion: em, ink, t } = cfg;
  const evil = em === 'sinister' || em === 'possessed';
  const skin = em === 'possessed' ? shade(dna.skin, 0.35) : dna.skin;
  drawHairBack(ctx, dna, rx, ry, ink);
  // ear (near side behind face)
  ell(ctx, -rx + 2, 4, 9, 14); paint(ctx, shade(skin, -0.08), ink, 3);
  facePath(ctx, rx, ry, cw, flat); paint(ctx, skin, ink, 3.5);
  if (dna.role === 'elder') for (let i = 0; i < 3; i += 1) line(ctx, [[-rx * 0.4 + 10, -ry * 0.55 + i * 7], [rx * 0.5 + 10, -ry * 0.55 + i * 7]], 'rgba(0,0,0,0.12)', 1.6);
  // beard
  if (dna.beard !== 'none') {
    ctx.save(); facePath(ctx, rx, ry, cw, flat); ctx.clip();
    const bc = dna.role === 'elder' ? '#8a8a90' : dna.hair;
    if (dna.beard === 'stubble') { ctx.fillStyle = 'rgba(20,12,10,0.25)'; ctx.fillRect(-rx, ry * 0.12, rx * 2, ry); }
    else {
      const top = dna.beard === 'full' ? ry * 0.0 : ry * 0.38;
      ctx.beginPath(); ctx.moveTo(-rx - 4, top); ctx.lineTo(-rx * 0.5, ry * 0.3); ctx.quadraticCurveTo(0, ry * 0.2, rx * 0.5, ry * 0.3); ctx.lineTo(rx + 4, top); ctx.lineTo(rx + 4, ry + 8); ctx.lineTo(-rx - 4, ry + 8); ctx.closePath();
      ctx.fillStyle = bc; ctx.fill();
    }
    ctx.restore();
  }
  drawHairFront(ctx, dna, rx, ry, ink);
  drawFace(ctx, dna, cfg, rx, ry, evil);
}

function drawFace(ctx: Ctx, dna: CharacterDNA, cfg: HeadCfg, rx: number, ry: number, evil: boolean) {
  const { emotion: em, mouthOpen, blink, t, ink } = cfg;
  const fx = 9; // 3/4 view: features shift toward facing side
  const ey = -ry * 0.08;
  const eyeXs: Array<[number, number]> = [[fx - rx * 0.36, 10.5], [fx + rx * 0.4, 8.5]];
  const wide = em === 'scared';
  const eyeH = wide ? 10 : em === 'angry' ? 5.5 : em === 'sad' ? 6 : 7.5;
  // eyes
  eyeXs.forEach(([ex, erx], idx) => {
    if (evil) {
      ell(ctx, ex, ey, erx + 4, eyeH + 4); ctx.fillStyle = 'rgba(8,0,2,0.9)'; ctx.fill();
    }
    if (blink && !evil) { line(ctx, [[ex - erx, ey + 1], [ex + erx, ey + 1]], INK, 3); return; }
    if (!evil) {
      ell(ctx, ex, ey, erx, eyeH); paint(ctx, '#F4EFE4', ink, 2.5);
      ell(ctx, ex + 2.5, ey + 0.5, wide ? 3.2 : 4.6, wide ? 3.2 : 4.6); ctx.fillStyle = '#1a0f0c'; ctx.fill();
      if (em === 'human_villain') { ctx.fillStyle = shade(dna.skin, -0.12); ctx.fillRect(ex - erx - 1, ey - eyeH - 1, erx * 2 + 2, eyeH * 0.9); line(ctx, [[ex - erx, ey - eyeH * 0.1], [ex + erx, ey - eyeH * 0.1]], INK, 2.5); }
    } else {
      {
        glow(ctx, ex, ey, 34, '#FF2A2A', 0.55 + 0.2 * Math.sin(t * 8 + idx));
        ell(ctx, ex, ey, em === 'possessed' ? erx : erx * 0.6, em === 'possessed' ? eyeH * 0.8 : eyeH * 0.55); ctx.fillStyle = '#FF3030'; ctx.fill();
        ell(ctx, ex + 1, ey, 1.6, em === 'possessed' ? 5 : 3.5); ctx.fillStyle = '#220000'; ctx.fill();
      }
    }
  });
  if (cfg.redEyes && !evil) eyeXs.forEach(([ex]) => glow(ctx, ex, ey, 30, '#FF2A2A', 0.6));
  // eyebrows: [inner dy, outer dy, raise, thickness] for near eye, far eye mirrors unless asymmetric
  const br: Record<Emotion, [number, number, number, number]> = {
    neutral: [0, 0, 0, 3.4], worried: [-6, 2, -2, 3.4], scared: [-9, -6, -7, 3.2], angry: [7, -4, 0, 5],
    sad: [-7, 3, 0, 3.4], smile: [-1, -2, -2, 3.2], human_villain: [4, -4, 0, 4.4], sinister: [8, -5, 0, 5.4], possessed: [9, -6, -1, 5.4],
  };
  const [inner, outer, raise, th] = br[em];
  const browY = ey - eyeH - 9 + raise;
  const [e0, e1] = eyeXs;
  const farRaise = em === 'human_villain' ? -9 : 0;
  line(ctx, [[e0![0] - 12, browY + outer], [e0![0] + 11, browY + inner]], dna.hair, th);
  line(ctx, [[e1![0] - 10, browY + inner + farRaise], [e1![0] + 9, browY + outer + farRaise]], dna.hair, th);
  // nose
  const ny = ry * 0.22;
  line(ctx, [[fx + 6, ey + 6], [fx + 11, ny], [fx + 4, ny + 3]], 'rgba(60,25,15,0.55)', 2.6);
  // glasses
  if (dna.glasses !== 'none') {
    for (const [ex, erx] of eyeXs) {
      if (dna.glasses === 'round') { ell(ctx, ex, ey, erx + 6, eyeH + 6); } else { rrPath(ctx, ex - erx - 6, ey - eyeH - 5, erx * 2 + 12, eyeH * 2 + 10, 4); }
      ctx.strokeStyle = '#1a1412'; ctx.lineWidth = 3; ctx.stroke();
    }
    line(ctx, [[e0![0] + e0![1] + 6, ey], [e1![0] - e1![1] - 6, ey]], '#1a1412', 3);
  }
  // mustache
  const my = ry * 0.46;
  if (dna.mustache !== 'none') {
    const th2 = dna.mustache === 'thick' ? 9 : 4;
    ctx.beginPath(); ctx.moveTo(fx - 22, my - 10); ctx.quadraticCurveTo(fx + 2, my - 22, fx + 26, my - 10);
    ctx.quadraticCurveTo(fx + 2, my - 14 + th2, fx - 22, my - 10); ctx.closePath();
    ctx.fillStyle = dna.role === 'elder' ? '#8a8a90' : dna.hair; ctx.fill();
  }
  // mouth
  const mx = fx + 2;
  const lip = dna.gender === 'female' ? '#9a2f3a' : '#4a1a14';
  const open = mouthOpen;
  if (open > 0.06) {
    const mh = 4 + open * 22, mw = em === 'scared' ? 12 : 11 + open * 6;
    ctx.beginPath(); ctx.ellipse(mx, my + mh * 0.4, mw, mh, 0, 0, TAU); ctx.fillStyle = '#2a0608'; ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.stroke();
    if (open > 0.25) {
      ctx.save(); ctx.beginPath(); ctx.ellipse(mx, my + mh * 0.4, mw, mh, 0, 0, TAU); ctx.clip();
      ctx.fillStyle = evil ? '#e8e0cc' : '#f2ede0'; ctx.fillRect(mx - mw, my - 2, mw * 2, 6);
      ctx.fillStyle = '#9a3a40'; ctx.fillRect(mx - mw, my + mh * 0.9, mw * 2, mh);
      ctx.restore();
    }
    return;
  }
  const curve: Record<Emotion, number> = { neutral: 0, worried: -3, scared: -4, angry: -7, sad: -9, smile: 10, human_villain: 5, sinister: 14, possessed: 10 };
  const c = curve[em];
  if (em === 'human_villain') {
    // cold asymmetric smirk
    ctx.beginPath(); ctx.moveTo(mx - 14, my + 2); ctx.quadraticCurveTo(mx + 4, my + 4, mx + 18, my - 6);
    ctx.strokeStyle = lip; ctx.lineWidth = 3.5; ctx.lineCap = 'round'; ctx.stroke();
    line(ctx, [[mx + 18, my - 6], [mx + 22, my - 10]], lip, 2.5);
    return;
  }
  if (evil) {
    const w2 = 26;
    ctx.beginPath(); ctx.moveTo(mx - w2, my - 4); ctx.quadraticCurveTo(mx, my + c * 1.6, mx + w2, my - 4);
    ctx.quadraticCurveTo(mx, my + c * 0.4, mx - w2, my - 4); ctx.closePath();
    ctx.fillStyle = '#1a0204'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(mx - w2, my - 4);
    for (let i = 0; i <= 8; i += 1) {
      const px = mx - w2 + (i / 8) * w2 * 2;
      const py = my - 4 + Math.sin((i / 8) * Math.PI) * c * 1.15 - 1;
      ctx.lineTo(px, i % 2 ? py + 7 : py);
    }
    ctx.fillStyle = '#e8e0cc'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(mx - w2, my - 4); ctx.quadraticCurveTo(mx, my + c * 1.6, mx + w2, my - 4);
    ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
    return;
  }
  ctx.beginPath(); ctx.moveTo(mx - 14, my); ctx.quadraticCurveTo(mx, my + c, mx + 14, my);
  ctx.strokeStyle = lip; ctx.lineWidth = dna.gender === 'female' ? 4.5 : 3.4; ctx.lineCap = 'round'; ctx.stroke();
}

export function drawFullBodyPuppet34(ctx: Ctx, dna: CharacterDNA, o: PuppetOpts) {
  const k = o.scale * dna.heightScale;
  const ink = o.inkOutline;
  const sitting = o.posture === 'sitting';
  const walking = o.posture === 'walking';
  const hipY = sitting ? -128 : -250;
  const sY = hipY - 200;
  const b = BUILD[dna.bodyBuild];
  const t = o.t;
  ctx.save();
  ctx.translate(o.x, o.groundY);
  ctx.scale(o.facing === 'left' ? -k : k, k);
  // ground shadow
  ctx.beginPath(); ctx.ellipse(10, 4, 90 * b.w, 14, 0, 0, TAU); ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fill();
  if (walking) ctx.translate(0, -Math.abs(Math.sin(o.walkPhase)) * 7);

  // legs
  const lc = legColor(dna);
  const legW = dna.outfit === 'salwar' ? 36 : 32;
  for (const side of [1, 0]) {
    const hx = (side ? -1 : 1) * 22 * b.w;
    let th: number, sh: number;
    if (sitting) { th = 88 - side * 3; sh = -2 + side * 4; }
    else if (walking) {
      const a = Math.sin(o.walkPhase + side * Math.PI);
      th = a * 28; sh = th - 8 - 32 * Math.max(0, Math.cos(o.walkPhase + side * Math.PI));
    } else { th = side ? -3 : 3; sh = 0; }
    drawLeg(ctx, hx, hipY, th, sh, lc, legW, ink);
  }

  // upper body (leans around the hip)
  ctx.save();
  if (o.posture === 'leaning') { ctx.translate(0, hipY); ctx.rotate(0.1); ctx.translate(0, -hipY); }
  const breathe = Math.sin(t * 2.1) * 1.6;
  ctx.translate(0, breathe * 0.5);
  const arms = armPose(o.pose, t, o.mouthOpen);
  const swing = walking ? Math.sin(o.walkPhase) * 26 : 0;
  const longSleeve = !(dna.outfit === 'tshirt' || dna.outfit === 'saree');
  const sleeveC = dna.outfit === 'saree' ? dna.accentColor : dna.outfitColor;
  const bangle = dna.gender === 'female' ? '#E0B65C' : null;
  const swX = 58 * b.w - 8, shY = sY + 24;
  // far arm (behind torso)
  const farA: ArmAngles = walking && o.pose === 'idle' ? [arms.far[0] - swing, arms.far[1] - Math.max(0, -swing) ] : arms.far;
  const nearA: ArmAngles = walking && o.pose === 'idle' ? [arms.near[0] + swing, arms.near[1] + Math.max(0, swing)] : arms.near;
  drawArm(ctx, -swX, shY, farA[0], farA[1], dna.skin, sleeveC, longSleeve, ink, bangle);
  drawTorso(ctx, dna, sY, hipY, { ink, t, sway: walking ? Math.sin(o.walkPhase) * 8 : 0, sitting });
  // neck + head
  box(ctx, -16, sY - 26, 32, 40, shade(dna.skin, -0.1), ink, 6, 3);
  ctx.save();
  ctx.translate(4, sY - 70 + breathe * 0.3);
  if (o.emotion === 'sad' || o.emotion === 'worried') ctx.rotate(0.05);
  drawHead(ctx, dna, { emotion: o.emotion, mouthOpen: o.mouthOpen, blink: o.blink, t, ink, redEyes: !!o.redEyes });
  ctx.restore();
  // near arm + prop
  const hand = drawArm(ctx, swX, shY, nearA[0], nearA[1], dna.skin, sleeveC, longSleeve, ink, bangle);
  if (o.prop !== 'none') drawHeldProp(ctx, o.prop, hand.hx, hand.hy, hand.ang, t, ink, o.mouthOpen);
  ctx.restore();
  ctx.restore();
}

/** Large head-and-shoulders portrait used by close-up shots. */
export function drawCharacterBust(ctx: Ctx, dna: CharacterDNA, o: BustOpts) {
  const ink = o.inkOutline;
  ctx.save();
  ctx.translate(o.cx, o.cy);
  ctx.scale((o.facing === 'left' ? -1 : 1) * o.scale, o.scale);
  const b = BUILD[dna.bodyBuild];
  const sY = 78;
  const sleeveC = dna.outfit === 'saree' ? dna.accentColor : dna.outfitColor;
  // shoulders / upper arms hanging down
  line(ctx, [[-58 * b.w + 4, sY + 20], [-70 * b.w, sY + 200]], INK, ink ? 34 : 0.01);
  line(ctx, [[58 * b.w - 4, sY + 20], [70 * b.w, sY + 200]], INK, ink ? 34 : 0.01);
  line(ctx, [[-58 * b.w + 4, sY + 20], [-70 * b.w, sY + 200]], sleeveC, 27);
  line(ctx, [[58 * b.w - 4, sY + 20], [70 * b.w, sY + 200]], sleeveC, 27);
  drawTorso(ctx, dna, sY, sY + 200, { ink, t: o.t, sway: 0, sitting: false });
  box(ctx, -16, sY - 28, 32, 44, shade(dna.skin, -0.1), ink, 6, 3);
  ctx.translate(4, Math.sin(o.t * 2) * 1.5);
  drawHead(ctx, dna, { emotion: o.emotion, mouthOpen: o.mouthOpen, blink: o.blink, t: o.t, ink, redEyes: !!o.redEyes });
  ctx.restore();
}

