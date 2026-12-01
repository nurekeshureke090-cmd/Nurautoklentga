/**
 * huashu-motion → NurAuto film generatori
 * ---------------------------------------
 * Manba: github.com/alchaincyf/huashu-motion (MIT).
 *
 * Film — bitta `index.html`: GSAP timeline (`window.__timelines`), `OM.*` yordamchilari
 * (`OM.spring`, `OM.vars`, `OM.region`, `OM.random`) va `data-composition-id` ildizi.
 * Shu sababli u huashu-motion runtime (`public/huashu-motion/om-engine.js`) bilan
 * ham, `om studio` bilan ham, `om render` bilan ham ishlaydi — ya'ni eksport qilingan
 * faylni foydalanuvchi o'z kompyuterida huashu-motion CLI bilan ham ocha oladi.
 *
 * Bizning generator sahna ma'lumotidan (6 sekundlik kadrlar, ovoz matni, 20 ta
 * motion tilidan tanlangan uslub) deterministik HTML yasaydi.
 */

export type HuashuLanguage =
  | 'kinetic-type'
  | 'modular-grid'
  | 'continuous-morph'
  | 'data-story'
  | 'editorial-collage'
  | 'flat-world'
  | 'cursor-demo'
  | 'retro-digital';

export interface HuashuStyle {
  id: HuashuLanguage;
  label: string;
  says: string;
  fps: number;
  /** Sahna almashinuvidagi harakat turi */
  move: 'rise' | 'slide' | 'mask' | 'scale' | 'wipe' | 'drift';
}

export const HUASHU_STYLES: HuashuStyle[] = [
  { id: 'kinetic-type', label: 'Kinetic type', says: 'Da’vo, ishonch bilan', fps: 30, move: 'mask' },
  { id: 'modular-grid', label: 'Modular grid', says: 'Aniq, muhandislik', fps: 30, move: 'slide' },
  { id: 'continuous-morph', label: 'Continuous morph', says: 'Bitta yaxlit tizim', fps: 30, move: 'scale' },
  { id: 'data-story', label: 'Data story', says: 'Mana dalil', fps: 30, move: 'rise' },
  { id: 'editorial-collage', label: 'Editorial collage', says: 'Bu haqiqat — qarang', fps: 30, move: 'wipe' },
  { id: 'flat-world', label: 'Flat world', says: 'Mo’jiza, masshtab', fps: 30, move: 'drift' },
  { id: 'cursor-demo', label: 'Cursor demo', says: 'Ishlaydi — mana bunday', fps: 30, move: 'slide' },
  { id: 'retro-digital', label: 'Retro digital', says: 'Madaniyat, chekka', fps: 30, move: 'mask' },
];

export interface HuashuScene {
  /** Kadr raqami (#01…) */
  num: number;
  /** Ekranda chiqadigan asosiy matn (kicker yoki sarlavha) */
  text: string;
  /** Kichik izoh (kadr promptidan) */
  note?: string;
  startSec: number;
  durationSec: number;
  /** Sahnaga tegishli akt (Hook, Akt 1…) */
  act?: string;
}

export interface HuashuFilmInput {
  title: string;
  subtitle?: string;
  kicker?: string;
  accent?: string;
  paper?: string;
  ink?: string;
  aspect: '16:9' | '9:16' | '1:1' | '4:5';
  style: HuashuLanguage;
  scenes: HuashuScene[];
  /** Yakuniy karta matni (obuna eslatmasi) */
  endCard?: string;
  /** Kanal nomi — pastki o'ng burchakda */
  channel?: string;
  /** "Obuna bo'ling" kartochkalari chiqadigan sekundlar (masalan 42% va 68%) */
  reminderAtSec?: number[];
}

export const HUASHU_ASPECT: Record<HuashuFilmInput['aspect'], { width: number; height: number }> = {
  '16:9': { width: 1920, height: 1080 },
  '9:16': { width: 1080, height: 1920 },
  '1:1': { width: 1080, height: 1080 },
  '4:5': { width: 1080, height: 1350 },
};

const esc = (s: string) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** Matnni 2-3 qatorga bo'lish (uzun kadr matni ekranga sig'sin) */
function wrapText(text: string, maxChars = 46): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    if ((line + ' ' + w).trim().length > maxChars && line) {
      lines.push(line.trim());
      line = w;
    } else {
      line = (line + ' ' + w).trim();
    }
  }
  if (line) lines.push(line.trim());
  return lines.slice(0, 4);
}

/**
 * Sahna matnini generativ qiladi: agar kadr prompti inglizcha bo'lsa (Flow uchun yoziladi),
 * ekranga chiqadigan matn sifatida ovoz matnining bo'lagi ishlatiladi.
 */
export function scenesFromFrames(
  frames: Array<{ num: number; prompt: string; startSec: number; durationSec: number; act?: string; voiceText?: string }>,
  fallbackText: string,
): HuashuScene[] {
  if (frames.length === 0) return [];
  return frames.map((f) => {
    const raw = (f.voiceText ?? '').trim() || fallbackText;
    return {
      num: f.num,
      text: raw.slice(0, 120) || `Kadr ${f.num}`,
      note: f.prompt.slice(0, 90),
      startSec: f.startSec,
      durationSec: f.durationSec,
      act: f.act,
    };
  });
}

/**
 * Film HTML yasash. Natija to'liq o'z-o'zini o'z ichiga olmaydi: `vendor/gsap.min.js` va
 * `om.js` fayllari yonma-yon yotishi kerak (bizning `public/huashu-motion/` papkasidan).
 */
export function buildHuashuFilm(input: HuashuFilmInput): string {
  const { width, height } = HUASHU_ASPECT[input.aspect];
  const style: HuashuStyle = HUASHU_STYLES.find((s) => s.id === input.style) ?? HUASHU_STYLES[0]!;
  const accent = input.accent ?? '#facc15';
  const paper = input.paper ?? '#0a0a0c';
  const ink = input.ink ?? '#f5f5f4';
  const scenes = input.scenes.length
    ? input.scenes
    : [{ num: 1, text: input.title, startSec: 0, durationSec: 6 }];

  const perScene = scenes[0]?.durationSec || 6;
  const endHold = 1.6;
  const total = scenes.length * perScene + endHold;

  const reminders = (input.reminderAtSec ?? []).filter((t) => t > 0);

  const vars = [
    { id: 'title', type: 'string', label: 'Sarlavha', default: input.title },
    { id: 'subtitle', type: 'string', label: 'Subtitr', default: input.subtitle ?? '' },
    { id: 'kicker', type: 'string', label: 'Kicker', default: input.kicker ?? 'NURAUTO' },
    { id: 'accent', type: 'color', label: 'Aksent', default: accent },
    { id: 'paper', type: 'color', label: 'Fon', default: paper },
    { id: 'ink', type: 'color', label: 'Matn', default: ink },
    { id: 'endHold', type: 'number', label: 'Yakun (sekund)', default: endHold, min: 0, max: 10, step: 0.1 },
  ];

  const sceneMarkup = scenes
    .map((s, i) => {
      const lines = wrapText(s.text, input.aspect === '9:16' ? 22 : 40)
        .map((l) => `<span class="ln">${esc(l)}</span>`)
        .join('');
      return `    <section class="scene" id="s${i}" data-om-id="scene-${s.num}">
      <div class="scene-no">${String(s.num).padStart(2, '0')}</div>
      <h2 class="scene-text">${lines}</h2>
      ${s.act ? `<div class="scene-act">${esc(s.act)}</div>` : ''}
      <div class="scene-bar"></div>
    </section>`;
    })
    .join('\n');

  // Timeline JS — sahnalar 6 sekundda almashadi, harakat uslubga qarab
  const moveIn: Record<HuashuStyle['move'], { from: string; to: string }> = {
    rise: { from: 'yPercent: 60, opacity: 0', to: 'yPercent: 0, opacity: 1' },
    slide: { from: 'xPercent: -12, opacity: 0', to: 'xPercent: 0, opacity: 1' },
    mask: { from: 'yPercent: 110', to: 'yPercent: 0' },
    scale: { from: 'scale: 0.86, opacity: 0', to: 'scale: 1, opacity: 1' },
    wipe: { from: 'clipPath: "inset(0 100% 0 0)", opacity: 1', to: 'clipPath: "inset(0 0% 0 0)", opacity: 1' },
    drift: { from: 'xPercent: 6, scale: 1.08, opacity: 0', to: 'xPercent: 0, scale: 1, opacity: 1' },
  };
  const mv = moveIn[style.move];

  const timeline = scenes
    .map((s, i) => {
      const at = i * perScene;
      const out = at + perScene - 0.5;
      return `  tl.addLabel('scene:${s.num}', ${at.toFixed(2)})
    .fromTo('#s${i} .scene-text .ln', { ${mv.from} }, { ${mv.to}, duration: 0.9, stagger: 0.09, ease: 'expo.out' }, ${(at + 0.15).toFixed(2)})
    .fromTo('#s${i} .scene-no', { opacity: 0, x: -24 }, { opacity: 1, x: 0, duration: 0.5 }, ${(at + 0.05).toFixed(2)})
    .fromTo('#s${i} .scene-bar', { scaleX: 0 }, { scaleX: 1, duration: ${Math.max(0.6, perScene - 1.4).toFixed(2)}, ease: 'none' }, ${(at + 0.2).toFixed(2)})
    .fromTo('#s${i} .scene-act', { opacity: 0 }, { opacity: 1, duration: 0.4 }, ${(at + 0.35).toFixed(2)})
    .to('#s${i}', { opacity: 0, y: -30, duration: 0.45, ease: 'power2.in' }, ${out.toFixed(2)});`;
    })
    .join('\n');

  const reminderTl = reminders
    .map(
      (t, i) => `  tl.fromTo('#r${i}', { opacity: 0, y: 26, scale: 0.96 }, { opacity: 1, y: 0, scale: 1, duration: 0.6, ease: 'expo.out' }, ${t.toFixed(2)})
    .to('#r${i}', { opacity: 0, y: -18, duration: 0.45, ease: 'power2.in' }, ${(t + 2.4).toFixed(2)});`,
    )
    .join('\n');

  return `<!doctype html>
<html lang="uz" data-composition-variables='${JSON.stringify(vars)}'>
<head>
<meta charset="utf-8">
<title>${esc(input.title)} · NurAuto × huashu-motion</title>
<script src="vendor/gsap.min.js"></script>
<style>
  html, body { margin: 0; width: 100%; height: 100%; overflow: hidden; background: ${paper}; }
  [data-composition-id] { position: relative; width: ${width}px; height: ${height}px; overflow: hidden;
    background: var(--paper, ${paper}); color: var(--ink, ${ink});
    font-family: "Inter", "Noto Sans SC", system-ui, -apple-system, sans-serif; }
  .grain { position: absolute; inset: 0; pointer-events: none; opacity: .55;
    background: radial-gradient(${Math.round(width * 0.7)}px ${Math.round(height * 0.6)}px at 18% 8%, ${accent}1a, transparent 60%),
                radial-gradient(${Math.round(width * 0.5)}px ${Math.round(height * 0.5)}px at 92% 100%, ${accent}14, transparent 60%); }
  .kicker { position: absolute; left: 6%; top: 6%; font-size: ${Math.round(height * 0.019)}px; letter-spacing: .4em;
    text-transform: uppercase; color: var(--accent, ${accent}); font-weight: 700; }
  .title { position: absolute; left: 6%; bottom: 9%; width: 88%; margin: 0;
    font-size: ${Math.round(width * 0.052)}px; line-height: 1.05; letter-spacing: -.03em; font-weight: 900; }
  .subtitle { position: absolute; left: 6%; bottom: 5%; font-size: ${Math.round(height * 0.022)}px; opacity: .62; }
  .scene { position: absolute; inset: 0; padding: 6% 6%; display: flex; flex-direction: column; justify-content: center; opacity: 0; }
  .scene-no { font-family: ui-monospace, "SF Mono", Menlo, monospace; font-size: ${Math.round(height * 0.02)}px;
    color: var(--accent, ${accent}); letter-spacing: .22em; margin-bottom: 1.4em; }
  .scene-text { margin: 0; font-size: ${Math.round(width * 0.043)}px; line-height: 1.12; font-weight: 800; letter-spacing: -.02em; }
  .scene-text .ln { display: block; }
  .scene-act { margin-top: 1.6em; font-size: ${Math.round(height * 0.018)}px; letter-spacing: .3em;
    text-transform: uppercase; opacity: .45; }
  .scene-bar { margin-top: 2em; height: 6px; width: 62%; background: var(--accent, ${accent});
    transform-origin: 0 50%; border-radius: 99px; }
  .end { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center;
    text-align: center; gap: .6em; opacity: 0; }
  .end b { font-size: ${Math.round(width * 0.03)}px; letter-spacing: .06em; }
  .end span { font-size: ${Math.round(height * 0.019)}px; opacity: .5; letter-spacing: .28em; text-transform: uppercase; }
  .reminder { position: absolute; left: 6%; bottom: 8%; opacity: 0; }
  .reminder-box { display: flex; align-items: center; gap: 14px; padding: 14px 22px; border-radius: 18px;
    background: ${accent}1f; border: 1px solid ${accent}55; backdrop-filter: blur(6px); }
  .reminder-icon { width: 38px; height: 38px; display: grid; place-items: center; border-radius: 12px;
    background: var(--accent, ${accent}); color: ${paper}; font-size: 15px; }
  .reminder-box b { display: block; font-size: ${Math.round(height * 0.021)}px; }
  .reminder-box span { display: block; font-size: ${Math.round(height * 0.016)}px; opacity: .6; }
  .channel { position: absolute; right: 5%; bottom: 4%; font-size: ${Math.round(height * 0.016)}px;
    letter-spacing: .18em; text-transform: uppercase; opacity: .42; }
</style>
</head>
<body>
<div data-composition-id="nurauto-film" data-width="${width}" data-height="${height}" data-fps="${style.fps}">
  <div class="grain"></div>
  <div class="kicker" data-om-id="kicker" data-var-text="kicker">${esc(input.kicker ?? 'NURAUTO')}</div>

${sceneMarkup}

${reminders
  .map(
    (t, i) => `  <section class="reminder" id="r${i}" data-om-id="reminder-${i}">
    <div class="reminder-box">
      <div class="reminder-icon">▶</div>
      <div>
        <b>Obuna bo’ling</b>
        <span>Yangi hikoyalar har hafta</span>
      </div>
    </div>
  </section>`,
  )
  .join('\n')}

  <section class="end" id="s-end" data-om-id="end">
    <b data-var-text="title">${esc(input.title)}</b>
    <span>${esc(input.endCard ?? 'Obuna bo’ling')}</span>
  </section>
  ${input.channel ? `<div class="channel">${esc(input.channel)}</div>` : ''}
</div>

<script src="om.js"></script>
<script>
  /* huashu-motion kontrakti: kompozitsiya o'zgaruvchilari <html data-composition-variables>,
     data-om-id — studio'da "barmoq bilan ko'rsatib" o'zgartirish uchun, paused GSAP timeline. */
  const V = OM.vars();
  const tmp = Object.assign(document.createElement('div'), { innerHTML: (V.title || '') });
  document.querySelectorAll('[data-var-text="title"]').forEach((n) => { n.textContent = tmp.textContent; });

  const tl = gsap.timeline({ paused: true, defaults: { ease: 'power3.out' } });

  tl.set('.scene', { opacity: 0 }, 0);

${timeline}

${reminderTl}

  tl.addLabel('scene:end', ${(scenes.length * perScene).toFixed(2)})
    .fromTo('#s-end', { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 1.0, ease: 'expo.out' }, ${(scenes.length * perScene).toFixed(2)})
    .to({}, { duration: V.endHold });

  window.__timelines['nurauto-film'] = tl;
</script>
</body>
</html>`;
}

/** Filmni yonma-yon fayllar bilan birga saqlash uchun nom */
export function filmFileName(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9\u0400-\u04ff]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${base || 'nurauto-film'}.html`;
}

export const HUASHU_TOTAL_HELP = `huashu-motion (MIT) — GSAP timeline'ga asoslangan motion dvigatel.
Film bitta HTML fayl; uni om studio'da ochib, kadrga "barmoq bilan ko'rsatib" tahrirlash mumkin.`;
