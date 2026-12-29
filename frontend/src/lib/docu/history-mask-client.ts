import { MASK_SIZE } from './history-mask-core';

/** Each montage owns one worker; photos never leave the browser. */
export function createHistoryMasker(onStatus?: (message: string) => void) {
  let worker: Worker | undefined, unavailable = false;
  async function predict(canvas: HTMLCanvasElement): Promise<Uint8ClampedArray | null> {
    if (unavailable || typeof Worker === 'undefined') return null;
    try {
      if (!worker) {
        onStatus?.('AI portret modeli yuklanmoqda (4.6 MB)…');
        worker = new Worker(new URL('./history-mask.worker.ts', import.meta.url));
      }
      const sample = document.createElement('canvas');
      sample.width = sample.height = MASK_SIZE;
      const ctx = sample.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(canvas, 0, 0, MASK_SIZE, MASK_SIZE);
      const rgba = ctx.getImageData(0, 0, MASK_SIZE, MASK_SIZE).data;
      const w = worker;
      const alpha = await new Promise<Uint8ClampedArray | null>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('AI mask timeout')), 60_000);
        w.onmessage = e => {
          clearTimeout(timer);
          if (e.data.error) reject(new Error(e.data.error));
          else resolve(e.data.alpha ?? null);
        };
        w.onerror = () => { clearTimeout(timer); reject(new Error('AI worker failed')); };
        w.postMessage({ rgba }, [rgba.buffer]);
      });
      if (!alpha) return null;
      const matte = document.createElement('canvas');
      matte.width = matte.height = MASK_SIZE;
      const maskCtx = matte.getContext('2d');
      if (!maskCtx) return null;
      const p = maskCtx.createImageData(MASK_SIZE, MASK_SIZE);
      for (let i = 0; i < alpha.length; i++) { p.data[i * 4] = alpha[i]!; p.data[i * 4 + 3] = 255; }
      maskCtx.putImageData(p, 0, 0);
      const resized = document.createElement('canvas');
      resized.width = canvas.width; resized.height = canvas.height;
      const resizedCtx = resized.getContext('2d');
      if (!resizedCtx) return null;
      resizedCtx.drawImage(matte, 0, 0, resized.width, resized.height);
      const data = resizedCtx.getImageData(0, 0, resized.width, resized.height).data;
      const out = new Uint8ClampedArray(resized.width * resized.height);
      for (let i = 0; i < out.length; i++) out[i] = data[i * 4]!;
      return out;
    } catch {
      unavailable = true; worker?.terminate(); worker = undefined;
      onStatus?.('AI model ishlamadi; shaffof PNG, chroma-key yoki arxiv kartochkasi saqlanadi.');
      return null;
    }
  }
  return { predict, close() { worker?.terminate(); worker = undefined; } };
}
