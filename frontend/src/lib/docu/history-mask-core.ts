export const MASK_SIZE = 320;

/** Reproduce the U2NetP RGB CHW normalization used by rembg. */
export function maskInput(rgba: Uint8ClampedArray): Float32Array {
  const count = MASK_SIZE * MASK_SIZE;
  if (rgba.length !== count * 4) throw new Error('Unexpected mask input dimensions');
  const mean = [0.485, 0.456, 0.406], std = [0.229, 0.224, 0.225];
  let max = 1;
  for (let i = 0; i < rgba.length; i += 4) max = Math.max(max, rgba[i]!, rgba[i + 1]!, rgba[i + 2]!);
  const input = new Float32Array(count * 3);
  for (let c = 0; c < 3; c++) for (let i = 0; i < count; i++) input[c * count + i] = (rgba[i * 4 + c]! / max - mean[c]!) / std[c]!;
  return input;
}

/** Reject low-confidence or constant masks rather than amplifying noise. */
export function maskAlpha(values: ArrayLike<number>): Uint8ClampedArray | null {
  const count = MASK_SIZE * MASK_SIZE;
  if (values.length !== count) return null;
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < count; i++) {
    const v = values[i]!;
    if (!Number.isFinite(v)) return null;
    lo = Math.min(lo, v); hi = Math.max(hi, v);
  }
  if (hi < 0.5 || hi - lo < 0.25) return null;
  const alpha = new Uint8ClampedArray(count);
  let solid = 0, clear = 0;
  for (let i = 0; i < count; i++) {
    const p = (values[i]! - lo) / (hi - lo);
    alpha[i] = Math.round(255 * Math.max(0, Math.min(1, (p - 0.05) / 0.90)));
    if (alpha[i]! > 220) solid++;
    if (alpha[i]! < 24) clear++;
  }
  return solid / count >= 0.02 && clear / count >= 0.15 ? alpha : null;
}
