import type { Thumbnail } from '@/types';
import type { StudioWork } from './unified-studio';

/** An explicitly labelled editable draft, not an AI-generated thumbnail. */
export function newThumbnailDraft(title: string): Thumbnail {
  return {
    concept: 'Qo‘lda tayyorlanadigan miniatyura', prompt: '',
    textOverlay: { primary: title.slice(0, 80), secondary: '' },
    colors: { primary: '#111827', secondary: '#1f2937', accent: '#facc15', highlight: '#ffffff' },
    visualElements: { background: '', foreground: '', focus: '', hiddenDetails: [] },
    composition: { rule: '', subjectPosition: '', textPosition: '', depthLayers: 1 }, mood: '', style: '',
  };
}

/** Preserve prior artwork before replacing it, without touching the legacy pipeline. */
export function thumbnailWithImage(work: StudioWork, thumbnail: Thumbnail, imageUrl: string, source: string): Partial<StudioWork> {
  if (!imageUrl.startsWith('data:image/')) throw new Error('Rasm ma’lumotlari noto‘g‘ri.');
  const previous = work.thumbnail;
  const versions = [...(work.thumbnailVersions ?? [])];
  if (previous?.imageUrl && previous.imageUrl !== imageUrl) versions.push(previous);
  return { thumbnail: { ...thumbnail, imageUrl }, thumbnailVersions: versions, thumbnailImageSource: source };
}

/** Export the actual preview image, optionally with text, as a 1280×720 PNG. */
export async function downloadStudioThumbnail(thumbnail: Thumbnail, overlay: boolean): Promise<void> {
  if (!thumbnail.imageUrl) throw new Error('Avval miniatyura rasmini yarating yoki yuklang.');
  const image = new Image();
  image.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve(); image.onerror = () => reject(new Error('Miniatyura rasmini ochib bo‘lmadi.'));
    image.src = thumbnail.imageUrl!;
  });
  const canvas = document.createElement('canvas'); canvas.width = 1280; canvas.height = 720;
  const ctx = canvas.getContext('2d'); if (!ctx) throw new Error('Rasmni saqlash uchun Canvas mavjud emas.');
  // Match the cover preview without stretching the source.
  const scale = Math.max(1280 / image.naturalWidth, 720 / image.naturalHeight);
  const width = image.naturalWidth * scale, height = image.naturalHeight * scale;
  ctx.drawImage(image, (1280 - width) / 2, (720 - height) / 2, width, height);
  if (overlay && thumbnail.textOverlay.primary.trim()) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, 0, 1280, 720);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.shadowColor = 'rgba(0,0,0,0.9)'; ctx.shadowBlur = 18;
    ctx.fillStyle = '#ffffff'; ctx.font = '900 68px sans-serif'; ctx.fillText(thumbnail.textOverlay.primary, 640, 350, 1160);
    if (thumbnail.textOverlay.secondary.trim()) { ctx.fillStyle = thumbnail.colors.accent || '#facc15'; ctx.font = '800 38px sans-serif'; ctx.fillText(thumbnail.textOverlay.secondary, 640, 430, 1120); }
  }
  const link = document.createElement('a'); link.href = canvas.toDataURL('image/png'); link.download = 'nurauto-miniatyura.png'; link.click();
}
