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

/** Put requested lettering in the image-model prompt; the site draws no overlay. */
export function thumbnailPromptWithText(thumbnail: Thumbnail): string {
  const primary = thumbnail.textOverlay?.primary?.trim().slice(0, 120) ?? '';
  const secondary = thumbnail.textOverlay?.secondary?.trim().slice(0, 120) ?? '';
  const scene = thumbnail.prompt.trim().replace(/\b(?:without|no)\s+(?:any\s+)?(?:text|typography|letters|lettering|words|writing)(?:\s+(?:in|on)\s+(?:the\s+)?image)?\b/gi, '').replace(/\s+/g, ' ').trim();
  if (!scene) throw new Error('Miniatyura promptini kiriting.');
  const lettering = [primary, secondary].filter(Boolean);
  return lettering.length
    ? `Integrate clear, accurate typography into the generated image itself. Write exactly ${lettering.map(t => JSON.stringify(t)).join(' and ')}. Do not add other words. Compose lettering to suit the image and do not obscure the subject. Visual scene: ${scene}`
    : `Create the thumbnail as one finished image. Visual scene: ${scene}`;
}

/** Export the actual image without adding text, preserving the original artwork. */
export async function downloadStudioThumbnail(thumbnail: Thumbnail): Promise<void> {
  if (!thumbnail.imageUrl) throw new Error('Avval miniatyura rasmini yarating yoki yuklang.');
  const image = new Image();
  image.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve(); image.onerror = () => reject(new Error('Miniatyura rasmini ochib bo‘lmadi.'));
    image.src = thumbnail.imageUrl!;
  });
  const canvas = document.createElement('canvas'); canvas.width = 1280; canvas.height = 720;
  const ctx = canvas.getContext('2d'); if (!ctx) throw new Error('Rasmni saqlash uchun Canvas mavjud emas.');
  const scale = Math.max(1280 / image.naturalWidth, 720 / image.naturalHeight);
  const width = image.naturalWidth * scale, height = image.naturalHeight * scale;
  ctx.drawImage(image, (1280 - width) / 2, (720 - height) / 2, width, height);
  const link = document.createElement('a'); link.href = canvas.toDataURL('image/png'); link.download = 'nurauto-miniatyura.png'; link.click();
}

/** Context is unverified, bounded and sent only after the user consents to a new AI concept. */
export function thumbnailIdeaForWork(work: StudioWork, subject: string) {
  if (!work.idea) throw new Error('Video g‘oyasi topilmadi.');
  const thumbnailContext = (work.script?.structure ?? []).slice(0, 30).map(part => (part.audio || part.content || '').slice(0, 300)).filter(Boolean).join('\n').slice(0, 8000);
  return { ...work.idea, thumbnailContext, thumbnailSubject: subject.trim().slice(0, 300), thumbnailStyle: work.niche === 'vault_verse' ? 'original expressive 2D cartoon documentary, simple round-headed stick figures with thin limbs and bold outlines' : '' };
}

/** A revised plan is not a new image: retain the previous image and all media. */
export function thumbnailConceptUpdate(work: StudioWork, concept: Thumbnail, subject: string): Partial<StudioWork> {
  return { thumbnail: { ...concept, ...(work.thumbnail?.imageUrl ? { imageUrl: work.thumbnail.imageUrl } : {}) }, thumbnailSubject: subject.trim().slice(0, 300) };
}
