/**
 * Free in-browser background removal for Flow pose pictures (character on a plain
 * white/flat background) + the white "sticker" outline the reference video uses.
 * No AI model: flood fill from the picture border over pixels close to the
 * background colour, then a distance transform for the outline.
 * Pure functions on RGBA bytes so they can be unit-tested in Node.
 */

export interface Rgba { data: Uint8ClampedArray; width: number; height: number }

export interface CutoutResult extends Rgba {
  /** Share of the picture that stayed as the character (0..1). */
  coverage: number;
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)] ?? 255;
}

/** Background colour = median of the border pixels. */
export function borderColour(img: Rgba): [number, number, number] {
  const { data, width: w, height: h } = img;
  const r: number[] = [], g: number[] = [], b: number[] = [];
  const take = (x: number, y: number) => { const i = (y * w + x) * 4; r.push(data[i]!); g.push(data[i + 1]!); b.push(data[i + 2]!); };
  const step = Math.max(1, Math.floor(Math.max(w, h) / 200));
  for (let x = 0; x < w; x += step) { take(x, 0); take(x, h - 1); }
  for (let y = 0; y < h; y += step) { take(0, y); take(w - 1, y); }
  return [median(r), median(g), median(b)];
}

/**
 * Remove the flat background that touches the border.
 * tolerance = max colour distance (0..441) counted as background; a soft band
 * up to tolerance*1.6 next to the background gets partial alpha (smooth edges).
 */
export function removeFlatBackground(img: Rgba, tolerance = 42): CutoutResult {
  const { width: w, height: h } = img;
  const src = img.data;
  const out = new Uint8ClampedArray(src);
  const [br, bg, bb] = borderColour(img);
  const dist = new Float32Array(w * h);
  for (let p = 0; p < w * h; p++) {
    const i = p * 4;
    const dr = src[i]! - br, dg = src[i + 1]! - bg, db = src[i + 2]! - bb;
    dist[p] = Math.sqrt(dr * dr + dg * dg + db * db) + (src[i + 3]! < 16 ? -1000 : 0);
  }
  const isBg = new Uint8Array(w * h);
  const stack: number[] = [];
  const push = (p: number) => { if (!isBg[p] && dist[p]! <= tolerance) { isBg[p] = 1; stack.push(p); } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (stack.length) {
    const p = stack.pop()!;
    const x = p % w, y = (p - x) / w;
    if (x > 0) push(p - 1);
    if (x < w - 1) push(p + 1);
    if (y > 0) push(p - w);
    if (y < h - 1) push(p + w);
  }
  let kept = 0;
  const soft = tolerance * 1.6;
  for (let p = 0; p < w * h; p++) {
    if (isBg[p]) { out[p * 4 + 3] = 0; continue; }
    kept++;
    const x = p % w;
    const nearBg = (x > 0 && isBg[p - 1]) || (x < w - 1 && isBg[p + 1]) || (p >= w && isBg[p - w]) || (p < w * (h - 1) && isBg[p + w]);
    if (nearBg && dist[p]! < soft) out[p * 4 + 3] = Math.round(255 * Math.min(1, (dist[p]! - tolerance) / (soft - tolerance)) * (src[p * 4 + 3]! / 255));
  }
  return { data: out, width: w, height: h, coverage: kept / (w * h) };
}

/** Tight box around pixels with alpha > threshold. Null when the picture is empty. */
export function alphaBounds(img: Rgba, threshold = 24): { x: number; y: number; w: number; h: number } | null {
  const { data, width: w, height: h } = img;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (data[(y * w + x) * 4 + 3]! > threshold) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/**
 * Crop to the character and paint a white outline of `radius` px behind it
 * (two-pass chamfer distance transform, O(pixels)).
 */
export function stickerOutline(img: Rgba, radius: number, colour: [number, number, number] = [255, 255, 255]): Rgba {
  const box = alphaBounds(img);
  if (!box) return img;
  const pad = Math.ceil(radius) + 2;
  const w = box.w + pad * 2, h = box.h + pad * 2;
  const alpha = new Float32Array(w * h);
  const rgb = new Uint8ClampedArray(w * h * 3);
  for (let y = 0; y < box.h; y++) for (let x = 0; x < box.w; x++) {
    const si = ((box.y + y) * img.width + box.x + x) * 4;
    const p = (y + pad) * w + x + pad;
    alpha[p] = img.data[si + 3]! / 255;
    rgb[p * 3] = img.data[si]!; rgb[p * 3 + 1] = img.data[si + 1]!; rgb[p * 3 + 2] = img.data[si + 2]!;
  }
  const INF = 1e9;
  const d = new Float32Array(w * h);
  for (let p = 0; p < w * h; p++) d[p] = alpha[p]! > 0.5 ? 0 : INF;
  const A = 1, B = Math.SQRT2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = y * w + x; let v = d[p]!;
    if (x > 0) v = Math.min(v, d[p - 1]! + A);
    if (y > 0) { v = Math.min(v, d[p - w]! + A); if (x > 0) v = Math.min(v, d[p - w - 1]! + B); if (x < w - 1) v = Math.min(v, d[p - w + 1]! + B); }
    d[p] = v;
  }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
    const p = y * w + x; let v = d[p]!;
    if (x < w - 1) v = Math.min(v, d[p + 1]! + A);
    if (y < h - 1) { v = Math.min(v, d[p + w]! + A); if (x < w - 1) v = Math.min(v, d[p + w + 1]! + B); if (x > 0) v = Math.min(v, d[p + w - 1]! + B); }
    d[p] = v;
  }
  const out = new Uint8ClampedArray(w * h * 4);
  for (let p = 0; p < w * h; p++) {
    const outlineA = Math.max(0, Math.min(1, radius + 0.5 - d[p]!));
    const a = alpha[p]!;
    // character over white outline
    const oa = a + outlineA * (1 - a);
    const i = p * 4;
    if (oa <= 0) continue;
    for (let c = 0; c < 3; c++) out[i + c] = Math.round((rgb[p * 3 + c]! * a + colour[c]! * outlineA * (1 - a)) / oa);
    out[i + 3] = Math.round(oa * 255);
  }
  return { data: out, width: w, height: h };
}

/** Cut-out is usable when the character is a sensible share of the picture. */
export function cutoutLooksValid(r: CutoutResult): boolean {
  return r.coverage > 0.02 && r.coverage < 0.85;
}
