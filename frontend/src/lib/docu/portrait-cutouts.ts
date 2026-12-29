import { createHistoryMasker } from './history-mask-client';
import { alphaBounds, borderColour, removeFlatBackground, type Rgba } from '../alien-dance/cutout';

function alphaShare(img: Rgba) {
  let transparent = 0;
  for (let i = 3; i < img.data.length; i += 4) if (img.data[i]! < 24) transparent++;
  return transparent / (img.width * img.height);
}

function greenBorder(img: Rgba) {
  const [r, g, b] = borderColour(img);
  if (g < 125 || g - Math.max(r, b) < 65) return false;
  let count = 0, green = 0;
  const sample = (x: number, y: number) => {
    const i = (y * img.width + x) * 4;
    count++;
    if (img.data[i + 1]! > 125 && img.data[i + 1]! - Math.max(img.data[i]!, img.data[i + 2]!) > 55) green++;
  };
  for (let x = 0; x < img.width; x++) { sample(x, 0); sample(x, img.height - 1); }
  for (let y = 0; y < img.height; y++) { sample(0, y); sample(img.width - 1, y); }
  return green / count > 0.85;
}

/** Accept actual alpha or a deliberately generated flat chroma backdrop only. */
export function isolateHistoryPortrait(img: Rgba, allowChroma: boolean): Rgba | null {
  let result: Rgba = img;
  if (alphaShare(img) < 0.15) {
    if (!allowChroma || !greenBorder(img)) return null;
    result = removeFlatBackground(img, 72);
    // Suppress green spill on the remaining silhouette edge.
    for (let i = 0; i < result.data.length; i += 4) {
      if (result.data[i + 3]! > 0 && result.data[i + 1]! > Math.max(result.data[i]!, result.data[i + 2]!) + 20) {
        result.data[i + 1] = Math.max(result.data[i]!, result.data[i + 2]!) + 20;
      }
    }
  }
  const share = alphaShare(result);
  const box = alphaBounds(result);
  if (!box || share < 0.15 || share > 0.97 || box.w < img.width * 0.12 || box.h < img.height * 0.2) return null;
  return result;
}

async function pngCutout(src: string, allowChroma: boolean, predict: (canvas: HTMLCanvasElement) => Promise<Uint8ClampedArray | null>): Promise<string | null> {
  try {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.src = src;
    await image.decode();
    if (!image.naturalWidth || !image.naturalHeight) return null;
    const scale = Math.min(1, 900 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let result = isolateHistoryPortrait(pixels, allowChroma);
    if (!result) {
      const alpha = await predict(canvas);
      if (!alpha || alpha.length !== canvas.width * canvas.height) return null;
      const masked = new Uint8ClampedArray(pixels.data);
      for (let i = 0; i < alpha.length; i++) masked[i * 4 + 3] = Math.min(masked[i * 4 + 3]!, alpha[i]!);
      result = isolateHistoryPortrait({ data: masked, width: canvas.width, height: canvas.height }, false);
      if (!result) return null;
    }
    pixels.data.set(result.data);
    ctx.putImageData(pixels, 0, 0);
    const box = alphaBounds(result);
    if (!box) return null;
    const crop = document.createElement('canvas');
    crop.width = box.w + 8; crop.height = box.h + 8;
    crop.getContext('2d')?.drawImage(canvas, box.x, box.y, box.w, box.h, 4, 4, box.w, box.h);
    return crop.toDataURL('image/png');
  } catch { return null; }
}

type PortraitInput = { prompt: string; src?: string | null; archive?: { src: string; name: string } };
export async function prepareHistoryPortraits<T extends PortraitInput>(frames: T[], onStatus?: (message: string) => void): Promise<Array<T & {
  portraitCutout?: { src: string; name?: string; generated: boolean };
}>> {
  const out: Array<T & { portraitCutout?: { src: string; name?: string; generated: boolean } }> = [];
  const masker = createHistoryMasker(onStatus);
  const cache=new Map<string,Promise<string|null>>();
  const cut=(src:string,chroma:boolean)=>{const key=String(chroma)+src;let pending=cache.get(key);if(!pending){pending=pngCutout(src,chroma,masker.predict);cache.set(key,pending);}return pending;};
  try { for (const frame of frames) {
    const archive = frame.archive;
    const archived = archive ? await cut(archive.src, false) : null;
    if (archived) {
      out.push({ ...frame, portraitCutout: { src: archived, name: archive?.name, generated: false } });
      continue;
    }
    const generated = /\[portrait\]/.test(frame.prompt) && frame.src ? await cut(frame.src, true) : null;
    out.push(generated ? { ...frame, portraitCutout: { src: generated, generated: true } } : frame);
  } } finally { masker.close(); }
  return out;
}

