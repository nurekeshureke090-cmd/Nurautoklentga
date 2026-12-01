'use client';

/**
 * Film `index.html`ni blob URL sifatida tayyorlash + yuklab olinadigan paket qilish.
 *
 * Runtime fayllari `/huashu-motion/` (public) dan yuklanadi — bu huashu-motion'ning
 * `vendor/` + `runtime/` tuzilishiga to'g'ri keladi.
 */

import { buildHuashuFilm, filmFileName, type HuashuFilmInput } from './film';

const RUNTIME_BASE = '/huashu-motion';

/** Nisbiy yo'llarni (vendor/gsap.min.js, om.js) ilova ildiziga bog'lash */
function absolutize(html: string): string {
  return html
    .replace(/src="vendor\/gsap\.min\.js"/g, `src="${RUNTIME_BASE}/gsap.min.js"`)
    .replace(/src="om\.js"/g, `src="${RUNTIME_BASE}/om.js"`);
}

export function huashuFilmHtml(input: HuashuFilmInput): string {
  return absolutize(buildHuashuFilm(input));
}

export async function createHuashuFilmBlobUrl(input: HuashuFilmInput): Promise<string> {
  const blob = new Blob([huashuFilmHtml(input)], { type: 'text/html' });
  return URL.createObjectURL(blob);
}

/** Runtime'ni HTML ichiga singdirib, bitta fayl qilib yuklab olish (oflayn ochish uchun) */
export async function downloadStandaloneFilm(input: HuashuFilmInput, title: string): Promise<void> {
  const [gsap, om] = await Promise.all([
    fetch(`${RUNTIME_BASE}/gsap.min.js`).then((r) => r.text()),
    fetch(`${RUNTIME_BASE}/om.js`).then((r) => r.text()),
  ]);

  const html = buildHuashuFilm(input)
    .replace(`<script src="vendor/gsap.min.js"></script>`, `<script>${gsap}</script>`)
    .replace(`<script src="om.js"></script>`, `<script>${om}</script>`);

  const blob = new Blob([html], { type: 'text/html' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filmFileName(title);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
