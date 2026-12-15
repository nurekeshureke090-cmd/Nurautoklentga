/**
 * Code-drawn fallback alien (2D cartoon, white sticker outline) so the page works
 * before any Flow pictures exist. Same pose rig as DANCE_POSES.
 */
import type { DancePose } from './plan';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** Canvas size for one pose sprite of height `size`. */
export function puppetCanvasSize(size: number): { width: number; height: number } {
  return { width: Math.round(size * 0.75), height: Math.round(size * 1.12) };
}

export function drawPuppet(cx: Ctx, bodyHex: string, rig: DancePose['rig'], size: number): void {
  const { width: sw } = puppetCanvasSize(size);
  const s = size / 420;
  cx.save();
  cx.translate(0, size * 0.11);
  cx.lineCap = 'round';
  cx.lineJoin = 'round';
  const [lu, ll, ru, rl, lg, lk, rg, rk, tilt] = rig;
  const hip: [number, number] = [sw / 2, 285 * s];
  const neck: [number, number] = [sw / 2, 150 * s];
  const shL: [number, number] = [sw / 2 - 26 * s, 168 * s], shR: [number, number] = [sw / 2 + 26 * s, 168 * s];
  const seg = (p: [number, number], ang: number, ln: number, side: number): [number, number] => {
    const a = (ang * Math.PI / 180) * side;
    return [p[0] + Math.sin(a) * ln, p[1] + Math.cos(a) * ln];
  };
  const eL = seg(shL, lu, 62 * s, -1), hL = seg(eL, lu + ll, 58 * s, -1);
  const eR = seg(shR, ru, 62 * s, 1), hR = seg(eR, ru + rl, 58 * s, 1);
  const hipL: [number, number] = [hip[0] - 14 * s, hip[1]], hipR: [number, number] = [hip[0] + 14 * s, hip[1]];
  const kL = seg(hipL, lg, 62 * s, -1), fL = seg(kL, lg - lk, 60 * s, -1);
  const kR = seg(hipR, rg, 62 * s, 1), fR = seg(kR, rg - rk, 60 * s, 1);
  const head: [number, number] = [neck[0] + Math.sin(tilt * Math.PI / 180) * 60 * s, 92 * s];
  const circle = (x: number, y: number, r: number) => { cx.beginPath(); cx.arc(x, y, r, 0, Math.PI * 2); cx.fill(); };
  const ellipse = (x: number, y: number, rx: number, ry: number) => { cx.beginPath(); cx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); cx.fill(); };

  const shapes = (outline: boolean) => {
    const pad = outline ? 9 * s : 0;
    cx.fillStyle = cx.strokeStyle = outline ? '#ffffff' : bodyHex;
    for (const [pts, wdt] of [[[hipL, kL, fL], 20], [[hipR, kR, fR], 20], [[shL, eL, hL], 15], [[shR, eR, hR], 15]] as Array<[[number, number][], number]>) {
      cx.lineWidth = wdt * s + pad * 2;
      cx.beginPath(); cx.moveTo(pts[0]![0], pts[0]![1]);
      for (const p of pts.slice(1)) cx.lineTo(p[0], p[1]);
      cx.stroke();
    }
    ellipse(fL[0] - 10 * s, fL[1] + 6 * s, 22 * s + pad, (22 * s + pad) * 0.45);
    ellipse(fR[0] + 10 * s, fR[1] + 6 * s, 22 * s + pad, (22 * s + pad) * 0.45);
    circle(hL[0], hL[1], 13 * s + pad); circle(hR[0], hR[1], 13 * s + pad);
    ellipse(sw / 2, 222 * s, 30 * s + pad / 1.7, (30 * s + pad / 1.7) * 1.9);
    cx.lineWidth = 22 * s + pad * 2;
    cx.beginPath(); cx.moveTo(neck[0], neck[1]); cx.lineTo(head[0], head[1]); cx.stroke();
    for (const d of [-1, 1]) {
      const tip: [number, number] = [head[0] + d * 34 * s, head[1] - 92 * s];
      cx.lineWidth = 5 * s + pad * 2;
      cx.beginPath(); cx.moveTo(head[0] + d * 12 * s, head[1] - 50 * s);
      cx.bezierCurveTo(head[0] + d * 18 * s, head[1] - 70 * s, tip[0], tip[1] + 20 * s, tip[0], tip[1]);
      cx.stroke();
      circle(tip[0], tip[1], 9 * s + pad);
    }
    ellipse(head[0], head[1], 58 * s + pad, (58 * s + pad) * 0.92);
  };
  shapes(true);
  shapes(false);
  const g = cx.createRadialGradient(head[0] - 20 * s, head[1] - 25 * s, 5 * s, head[0], head[1], 60 * s);
  g.addColorStop(0, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  cx.fillStyle = g; circle(head[0], head[1], 58 * s);
  for (const d of [-1, 1]) {
    const ex = head[0] + d * 22 * s, ey = head[1] - 6 * s;
    cx.fillStyle = '#ffffff'; circle(ex, ey, 16 * s);
    cx.fillStyle = '#14141a'; circle(ex + 3 * s, ey + 2 * s, 8 * s);
    cx.fillStyle = '#ffffff'; circle(ex + 6 * s, ey - 2 * s, 3 * s);
  }
  cx.fillStyle = '#400d14';
  cx.beginPath(); cx.moveTo(head[0] - 26 * s, head[1] + 18 * s);
  cx.bezierCurveTo(head[0] - 16 * s, head[1] + 46 * s, head[0] + 16 * s, head[1] + 46 * s, head[0] + 26 * s, head[1] + 18 * s);
  cx.closePath(); cx.fill();
  cx.fillStyle = '#f26673';
  cx.beginPath(); cx.arc(head[0], head[1] + 34 * s, 8 * s, 0, Math.PI); cx.fill();
  cx.restore();
}
