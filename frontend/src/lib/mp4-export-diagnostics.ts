type FrameSource = { num: number; src?: string | null };

/** Do not expose media URLs, data URIs or enormous binary strings in messages. */
export function formatMp4Error(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error ?? 'Noma’lum xato');
  const safe = message
    .replace(/data:[^\s"'<>]+/gi, '[media]')
    .replace(/(?:blob:|https?:\/\/)[^\s"'<>]+/gi, '[manzil]')
    .replace(/[A-Za-z0-9+/]{150,}={0,2}/g, '[media]')
    .replace(/\s+/g, ' ').trim().slice(0, 450);
  return `MP4 eksport xatosi: ${safe || 'Noma’lum xato'}. Rasmlar va ovozni qayta yaratmang; zarur bo‘lsa 720p va 24 fps ni sinab ko‘ring.`;
}

/** Check images without modifying project media, exporting, or contacting Flow. */
export async function checkExportImages(frames: FrameSource[], signal: AbortSignal): Promise<void> {
  const unique = new Map<string, number>();
  for (const frame of frames) {
    const src = frame.src;
    if (!src || /^data:video\//i.test(src) || src.includes('/storage/videos/')) continue;
    if (!unique.has(src)) unique.set(src, frame.num);
  }
  const entries = Array.from(unique.entries());
  for (let i = 0; i < entries.length; i += 4) {
    await Promise.all(entries.slice(i, i + 4).map(([src, num]) => new Promise<void>((resolve, reject) => {
      if (signal.aborted) { reject(new DOMException('Bekor qilindi', 'AbortError')); return; }
      const image = new Image();
      let settled = false;
      const timer = setTimeout(() => finish(false), 30000);
      const aborted = () => finish(false, true);
      const finish = (ok: boolean, cancelled = false) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        signal.removeEventListener('abort', aborted);
        image.onload = null;
        image.onerror = null;
        if (cancelled) { image.removeAttribute('src'); reject(new DOMException('Bekor qilindi', 'AbortError')); }
        else if (!ok) reject(new Error(`#${num} rasmni ochib bo‘lmadi. Shu brauzerdagi rasm faylini tekshiring`));
        else resolve();
      };
      signal.addEventListener('abort', aborted, { once: true });
      image.onload = () => finish(true);
      image.onerror = () => finish(false);
      image.src = src;
    })));
  }
}
