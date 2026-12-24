/**
 * NurAuto Flow Bridge kengaytmasi va Tampermonkey Userscript bilan aloqa (v1.4.0).
 *
 * Kengaytma flow.google.com'ni avtomatlashtiradi:
 * 1) "+ Новый проект" tugmasini bosadi,
 * 2) Barcha kadr promptlarini foydalanuvchi bergan shablon asosida BITTA xabarda
 *    (#01, #02, ... va "After every 6 images, stop and wait until I write 'continue'") yuboradi,
 * 3) Har 6 ta rasm tayyor bo'lib Flow to'xtaganda avtomatik "continue" deb yozib yuboradi,
 * 4) Tayyor rasmlarni yig'ib NurAuto studiyasiga qaytaradi.
 */

const PAGE = 'nurauto';
const EXT = 'nurauto-ext';

export const EXTENSION_NAME = 'NurAuto Flow Bridge';

export const DEFAULT_FLOW_HEADER =
  'I am making a history explainer video. Generate the images below ONE BY ONE, as separate images, in order. Do not combine them and do not skip any.';

export const DEFAULT_FLOW_STYLE =
  'Realistic history documentary visuals in FULL COLOUR: photorealistic cinematic scenes and archival-style historical portraits, era-accurate uniforms, flags, architecture and faces, rich natural documentary colours, dramatic lighting, 16:9 landscape, never 2D cartoon, never sepia, no text, no watermark, no gore.';

/** Old entire_history default: it pushed maps and war tables into every image. */
const LEGACY_ENTIRE_HISTORY_STYLE = 'Epic history documentary visuals: realistic painted battle and court scenes, sepia archival-photo look, vintage campaign maps with arrows and borders, era-accurate uniforms, flags, architecture and leaders, dramatic cinematic lighting, 16:9 landscape, no text, no letters, no watermark, no graphic gore.';

/** Previous entire_history default: its "sepia archival-photo look" made every image grey-brown. */
const SEPIA_ENTIRE_HISTORY_STYLE = 'Epic history documentary visuals: realistic painted scenes of the exact people, places and events named in each numbered line, era-accurate uniforms, flags, architecture and faces, sepia archival-photo look, dramatic cinematic lighting, 16:9 landscape, no text, no letters, no watermark, no graphic gore. Show a map only when the line itself mentions a map.';

/** Previous entire_history default (photoreal painted): user said it does not look like history channels. */
const REALISTIC_ENTIRE_HISTORY_STYLE = 'Epic history documentary visuals in FULL COLOUR: realistic painted scenes of the exact people, places and events named in each numbered line, era-accurate uniforms, flags, architecture and faces, rich saturated natural colours (crimson, gold, deep blue, warm skin tones, green landscapes), dramatic cinematic lighting with strong contrast, one clear subject per image, 16:9 landscape, never black-and-white, never sepia, never grey or washed out, no text, no letters, no watermark, no graphic gore. Show a map only when the line itself mentions a map.';

/** Previous entire_history cartoon default: user requested realistic documentary & map style instead of 2D cartoons. */
const CARTOON_ENTIRE_HISTORY_STYLE = 'Hand-drawn 2D cartoon illustration for an educational history YouTube channel, in full colour: bold clean black outlines, flat vibrant colours, soft cel shading, simple expressive cartoon characters with big eyes and exaggerated emotions in era-accurate clothes, detailed colourful background of the exact place and event in each numbered line. When a line names countries, regions, cities, borders, a journey or a war front, draw a colourful cartoon map of that area instead: bright flat country colours, small cartoon buildings, ships, soldiers or icons, bold arrows for movement. 16:9 landscape, never photorealistic, never sepia, never grey, no text, no letters, no labels, no captions, no watermark, no gore.';

/**
 * entire_history = realistic history documentary visuals + GeoLayers-style historical maps
 * (archival/cinematic historical scenes, era-accurate portraits, and shaded campaign maps).
 * Flow must not draw text (AI lettering is garbled); the montage adds labels.
 */
export const ENTIRE_HISTORY_STYLE = 'Realistic history documentary visuals in FULL COLOUR: photorealistic cinematic scenes and archival-style historical portraits of the exact people, places and events named in each numbered line, era-accurate uniforms, flags, architecture and faces, rich natural documentary colours with dramatic lighting and subtle film grain, one clear subject per image. When a line names countries, regions, cities, borders, a journey or a war front, show a detailed vintage-style historical map of that area with warm ochre, terracotta and olive country shading, clear borders, and bold campaign arrows instead. 16:9 landscape, never 2D cartoon, never flat illustration, never sepia, never grey, no text, no letters, no labels, no captions, no watermark, no gore.';

/** Previous vault_verse default: "muted sepia and slate-blue" read as grey on phones. */
const MUTED_VAULT_VERSE_STYLE = 'Documentary 2D illustration, muted sepia and slate-blue palette, soft ink outlines, painterly texture, realistic proportions, calm expressions, historically plausible settings, 16:9, no text, no letters, no watermark, nothing graphic.';

const VAULT_VERSE_STYLE = 'Documentary 2D illustration in full colour, rich warm palette (deep teal, crimson, gold, warm skin tones) with strong light and dark contrast, soft ink outlines, painterly texture, realistic proportions, expressive faces, historically plausible settings, one clear subject per image, 16:9, never black-and-white, never sepia, never grey or washed out, no text, no letters, no watermark, nothing graphic.';

/** For new 2D-animation projects only; saved style strings and images remain unchanged. */
export const STICKMAN_FLOW_STYLE = 'Original expressive 2D stick-figure documentary illustration in full colour: large simple round heads, small expressive eyes and eyebrows, thin black stick arms and legs, simple geometric bodies and era-appropriate clothing. Clean bold outlines, flat bright colours and light cel shading. Show a clear action and reaction in each scene, with distinct characters and props, topic-specific settings, 16:9 landscape. No photorealism, painterly rendering, copied characters, text, logos, watermark or graphic violence.';

const LEGACY_STYLE_UPGRADES: Record<string, string> = {
  [LEGACY_ENTIRE_HISTORY_STYLE]: ENTIRE_HISTORY_STYLE,
  [SEPIA_ENTIRE_HISTORY_STYLE]: ENTIRE_HISTORY_STYLE,
  [REALISTIC_ENTIRE_HISTORY_STYLE]: ENTIRE_HISTORY_STYLE,
  [CARTOON_ENTIRE_HISTORY_STYLE]: ENTIRE_HISTORY_STYLE,
  [MUTED_VAULT_VERSE_STYLE]: VAULT_VERSE_STYLE,
};

/** Saved works keep their style; only the old untouched default is upgraded. */
export function upgradeLegacyFlowStyle(style: string): string {
  return LEGACY_STYLE_UPGRADES[style.trim()] ?? style;
}

/**
 * Master prompt header tied to the video's topic, so Flow keeps every image on
 * the title's subject and illustrates each numbered line literally, in order.
 */
export function flowHeaderForTitle(title: string | undefined, base = 'Create the following images one by one for a narrated YouTube video. Keep their numbered order and do not combine them.'): string {
  const topic = (title ?? '').replace(/\s+/g, ' ').trim().slice(0, 160);
  return [
    base,
    topic ? `The video is about: "${topic}". Every image belongs to this story — use its real people, places and era.` : '',
    'Each numbered line describes the moment narrated while that image is on screen: draw exactly what that line says (who, where, what happens), not a generic scene. Do not repeat the same composition for different lines.',
  ].filter(Boolean).join(' ');
}

/** New projects choose visuals by niche; saved/custom styles are never overwritten. */
export function defaultFlowStyleForNiche(niche: string): string {
  switch (niche) {
    case 'vault_verse': return STICKMAN_FLOW_STYLE;
    case 'history': return 'Photorealistic historical documentary reenactment, historically plausible clothing, architecture and artifacts, cinematic natural lighting, realistic people and locations, atmospheric detail, 16:9 landscape, no text, no watermark, no gore. Clearly distinguish reenactment from archival evidence.';
    case 'entire_history': return ENTIRE_HISTORY_STYLE;
    case 'war_stories': return 'Photorealistic historical war documentary reenactment, era-appropriate uniforms and locations, cinematic natural lighting, realistic people and environments, 16:9 landscape, no text, no watermark, no graphic gore.';
    case 'horror': case 'horror_espanol': return 'Cinematic photorealistic suspense and horror, realistic people and environments, atmospheric shadows and practical lighting, 16:9 landscape, no text, no watermark, no graphic gore.';
    default: return DEFAULT_FLOW_STYLE;
  }
}
export function isDefaultFlowStyle(style: string): boolean {
  return [DEFAULT_FLOW_STYLE, VAULT_VERSE_STYLE, ...Object.keys(LEGACY_STYLE_UPGRADES), ...['vault_verse','history','war_stories','horror','horror_espanol','entire_history'].map(defaultFlowStyleForNiche)].includes(style);
}

export const DEFAULT_FLOW_BATCH_RULE =
  'Before each image write only its number (e.g. "#06"). After every 6 images, stop and wait until I write "continue".';

export interface FlowItem {
  id: string;
  prompt: string;
  mode: 'image' | 'video';
  /** Approximate narration associated with this image; absent on older works. */
  beatText?: string;
}

export interface FlowProgress {
  phase: 'preparing' | 'sending' | 'generating' | 'uploading' | 'done' | 'error';
  current: number;
  total: number;
  batchSize: number;
  message: string;
}

export interface FlowMedia {
  id: string;
  mimeType: string;
  base64: string;
  isVideo: boolean;
}

export interface FlowRunResult {
  media: FlowMedia[];
  errors: Array<{ id: string; error: string }>;
  cancelled: boolean;
}

interface ExtMessage {
  source: string;
  type: string;
  jobId?: string;
  version?: string;
  done?: number;
  current?: number;
  total?: number;
  batchSize?: number;
  message?: string;
  id?: string;
  mimeType?: string;
  base64?: string;
  isVideo?: boolean;
  error?: string;
  stats?: { done: number; total: number; cancelled: boolean };
}

/**
 * Strip repetitive style/continuity wrappers from a single shot prompt so it fits cleanly after #01, #02...
 */
export function cleanSceneDescription(raw: string): string {
  return raw
    .replace(/^Cinematic 4K,\s*YouTube thumbnail quality,\s*/i, '')
    .replace(
      /,?\s*horror atmosphere,\s*dramatic lighting,\s*high contrast,\s*photorealistic,\s*movie poster style,\s*16:9 aspect ratio,?\s*/gi,
      ', '
    )
    .replace(/\s*Same scene,\s*(same location,\s*same characters,\s*)?shot \d+ of \d+\.?/gi, '')
    .replace(/,\s*,/g, ',')
    .replace(/^[,\s]+|[,\s.]+$/g, '')
    .trim();
}

/**
 * Build the exact Flow Master Prompt Template:
 * Header + STYLE + "Before each image write only its number... After every 6 images, stop and wait until I write 'continue'" + #01, #02...
 */
export function buildFlowMasterTemplate(
  items: Array<{ prompt: string }>,
  options?: {
    header?: string;
    style?: string;
    batchRule?: string;
  }
): string {
  const header = (options?.header ?? DEFAULT_FLOW_HEADER).trim();
  const style = (options?.style ?? DEFAULT_FLOW_STYLE).trim();
  const batchRule = (options?.batchRule ?? DEFAULT_FLOW_BATCH_RULE).trim();

  const lines = items.map((item, idx) => {
    const trimmed = item.prompt.trim();
    if (/^#\d+\b/.test(trimmed)) {
      return trimmed;
    }
    const num = String(idx + 1).padStart(2, '0');
    const clean = cleanSceneDescription(trimmed) || trimmed;
    return `#${num} ${clean}`;
  });

  return [
    header,
    '',
    `STYLE for EVERY image (keep it identical across all images): ${style}`,
    '',
    batchRule,
    '',
    lines.join('\n\n'),
  ].join('\n');
}

function post(msg: Record<string, unknown>): void {
  window.postMessage({ source: PAGE, ...msg }, '*');
  if (msg.type === 'PING') {
    window.postMessage({ source: 'nurauto-web', type: 'NURAUTO_EXT_PING' }, '*');
  } else if (msg.type === 'START') {
    const payload = {
      source: 'nurauto-web',
      type: 'NURAUTO_RUN_FLOW',
      jobId: msg.jobId,
      items: msg.items,
      masterPrompt: msg.masterPrompt,
      ts: Date.now(),
    };
    window.postMessage(payload, '*');
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-nurauto-job', JSON.stringify(payload));
    }
  } else if (msg.type === 'CANCEL') {
    window.postMessage({ source: 'nurauto-web', type: 'NURAUTO_CANCEL_FLOW', jobId: msg.jobId }, '*');
    if (typeof document !== 'undefined') {
      document.documentElement.removeAttribute('data-nurauto-job');
    }
  }
}

export function isExtensionInstalled(): boolean {
  if (typeof document === 'undefined') return false;
  return Boolean(
    document.querySelector('meta[name="nurauto-flow-extension"], meta[name="nurauto-flow-ext"]')
  );
}

export function extensionVersion(): string | null {
  if (typeof document === 'undefined') return null;
  const meta = document.querySelector(
    'meta[name="nurauto-flow-extension"], meta[name="nurauto-flow-ext"]'
  );
  return meta?.getAttribute('content') ?? null;
}

/** Chrome Flow Bridge version shipped in /extension/nurauto-flow-extension.zip. */
export const CHROME_BRIDGE_VERSION = '1.18.1';
// 1.13 adds background TTS, but existing 1.12 Flow users need not upgrade.
export const FLOW_MIN_BRIDGE_VERSION = '1.12.0';
/** Versiyali fayl nomi: brauzer/CDN eski ZIP'ni keshdan bermaydi, yuklangan fayl nomida versiya ko‘rinadi. */
export const CHROME_BRIDGE_ZIP = `/extension/nurauto-flow-extension-v${CHROME_BRIDGE_VERSION}.zip`;

function versionAtLeast(version: string, min: string): boolean {
  const a = version.split('.').map(Number), b = min.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const x = a[i] || 0, y = b[i] || 0;
    if (x !== y) return x > y;
  }
  return true;
}

/**
 * Old Chrome bridges (≤1.5.0) could not read Flow images that redirect to
 * storage.googleapis.com ("Flow rasmni o‘qib bo‘lmadi"). Returns the installed
 * outdated version, or null when up to date / not the Chrome extension
 * (the Tampermonkey userscript also sets meta name="nurauto-flow-ext").
 */
export function outdatedChromeBridge(): string | null {
  if (typeof document === 'undefined') return null;
  if (document.querySelector('meta[name="nurauto-flow-ext"]')) return null;
  const version = document.querySelector('meta[name="nurauto-flow-extension"]')?.getAttribute('content') ?? null;
  if (!version || !/^\d+\.\d+\.\d+$/.test(version)) return null;
  return versionAtLeast(version, FLOW_MIN_BRIDGE_VERSION) ? null : version;
}

export function outdatedBridgeMessage(version: string): string {
  return `Chrome’da eski Flow Bridge v${version} turibdi, shuning uchun Flow’ga hech narsa yuborilmadi. ${typeof window !== 'undefined' ? window.location.origin : ''}${CHROME_BRIDGE_ZIP} ni yuklab, eski kengaytmaning ayni papkasiga oching va fayllarni almashtiring. chrome://extensions da «NurAuto Flow Bridge» kartasidagi yangilash belgisini bosing: v${CHROME_BRIDGE_VERSION} ko‘rinishi kerak. Kengaytmani yoki brauzer ma’lumotlarini o‘chirmang. Sayt va Flow sahifalarini yangilang.`;
}

export function pingExtension(timeoutMs = 2000): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (isExtensionInstalled()) return Promise.resolve(true);

  return new Promise((resolve) => {
    let settled = false;

    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.removeEventListener('message', onMessage);
      clearInterval(metaCheck);
      resolve(ok);
    };

    const onMessage = (event: MessageEvent<ExtMessage>) => {
      const data = event.data;
      if (!data || data.source !== EXT) return;
      if (
        data.type === 'PONG' ||
        data.type === 'READY' ||
        data.type === 'NURAUTO_EXT_PONG' ||
        data.type === 'NURAUTO_EXT_READY'
      ) {
        finish(true);
      }
    };

    window.addEventListener('message', onMessage);
    post({ type: 'PING' });

    const metaCheck = setInterval(() => {
      if (isExtensionInstalled()) {
        finish(true);
      }
    }, 200);

    setTimeout(() => {
      finish(isExtensionInstalled());
    }, timeoutMs);
  });
}

export function runFlow(
  items: FlowItem[],
  handlers: {
    masterPrompt?: string;
    onProgress?: (p: FlowProgress) => void;
    onMedia?: (m: FlowMedia) => void;
  } = {}
): { promise: Promise<FlowRunResult>; cancel: () => void } {
  const jobId = `job-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const media: FlowMedia[] = [];
  const errList: Array<{ id: string; error: string }> = [];

  const masterPrompt =
    handlers.masterPrompt?.trim() ||
    (items.length === 1 ? items[0]!.prompt : buildFlowMasterTemplate(items));

  let cancel = () => { /* replaced below */ };

  const promise = new Promise<FlowRunResult>((resolve, reject) => {
    if (typeof window === 'undefined') {
      reject(new Error('Brauzer muhiti kerak'));
      return;
    }
    const outdated = outdatedChromeBridge();
    if (outdated) {
      reject(new Error(outdatedBridgeMessage(outdated)));
      return;
    }

    let finished = false;
    let lastDomEventTs = 0;

    const cleanup = () => {
      window.removeEventListener('message', onMessage);
      clearInterval(domPoll);
    };

    const finish = (cancelled: boolean) => {
      if (finished) return;
      finished = true;
      cleanup();
      resolve({ media, errors: errList, cancelled });
    };

    const fail = (error: string) => {
      if (finished) return;
      finished = true;
      cleanup();
      reject(new Error(error));
    };

    const handleExtPayload = (msg: ExtMessage) => {
      if (!msg || msg.source !== EXT) return;
      if (msg.jobId && msg.jobId !== jobId) return;

      switch (msg.type) {
        case 'PROGRESS':
        case 'NURAUTO_FLOW_PROGRESS':
          handlers.onProgress?.({
            phase: 'generating',
            current: msg.done ?? msg.current ?? 0,
            total: msg.total ?? items.length,
            batchSize: msg.batchSize ?? 6,
            message: msg.message ?? '',
          });
          break;

        case 'ITEM':
        case 'NURAUTO_FLOW_ITEM': {
          if (!msg.id || !msg.base64) break;
          if (media.some((m) => m.id === msg.id)) break;
          const item: FlowMedia = {
            id: msg.id,
            mimeType: msg.mimeType ?? 'image/png',
            base64: msg.base64,
            isVideo: Boolean(msg.isVideo),
          };
          media.push(item);
          handlers.onMedia?.(item);
          break;
        }

        case 'ITEM_ERROR':
          if (msg.id) errList.push({ id: msg.id, error: msg.error ?? "Noma'lum xato" });
          break;

        case 'DONE':
        case 'NURAUTO_FLOW_DONE':
          finish(Boolean(msg.stats?.cancelled));
          break;

        case 'ERROR':
          fail(msg.error ?? 'Kengaytma xatosi');
          break;

        case 'DISCONNECTED':
          fail('Kengaytma uzildi');
          break;
      }
    };

    const onMessage = (event: MessageEvent<ExtMessage>) => {
      handleExtPayload(event.data);
    };

    window.addEventListener('message', onMessage);

    const domPoll = setInterval(() => {
      if (typeof document === 'undefined') return;
      const raw = document.documentElement.getAttribute('data-nurauto-event');
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw) as { ts?: number; payload?: ExtMessage };
        if (parsed.ts && parsed.ts > lastDomEventTs && parsed.payload) {
          lastDomEventTs = parsed.ts;
          handleExtPayload({ ...parsed.payload, source: EXT });
        }
      } catch {
        // ignore invalid json
      }
    }, 400);

    cancel = () => {
      post({ type: 'CANCEL', jobId });
      finish(true);
    };

    handlers.onProgress?.({
      phase: 'preparing',
      current: 0,
      total: items.length,
      batchSize: 6,
      message: 'Flow ochilmoqda va #01..#NN shablon yuborilmoqda...',
    });

    post({ type: 'START', jobId, items, masterPrompt });
  });

  return { promise, cancel: () => cancel() };
}

/** Read existing images from an already-open Flow tab. Does not submit prompts. */
export function recoverFlowImages(onCandidate: (media: FlowMedia) => void): { promise: Promise<number>; cancel: () => void } {
  const jobId = `recover-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  let cancel = () => {};
  const promise = new Promise<number>((resolve, reject) => {
    const outdated = outdatedChromeBridge();
    if (outdated) { reject(new Error(outdatedBridgeMessage(outdated))); return; }
    let done = false, count = 0;
    const cleanup = () => { window.removeEventListener('message', onMessage); clearTimeout(timer); };
    const fail = (message: string) => { if (done) return; done = true; cleanup(); reject(new Error(message)); };
    const onMessage = (event: MessageEvent<ExtMessage & { count?: number; cancelled?: boolean }>) => {
      if (event.source !== window || event.origin !== window.location.origin) return;
      const msg = event.data;
      if (msg?.source !== EXT || msg.jobId !== jobId) return;
      if (msg.type === 'RECOVERY_ITEM' && msg.id && msg.base64 && /^image\/(png|jpeg|webp|gif)$/i.test(msg.mimeType ?? '') && count < 6 && msg.base64.length <= 21 * 1024 * 1024) {
        count++; onCandidate({ id: msg.id, mimeType: msg.mimeType!, base64: msg.base64, isVideo: false });
      } else if (msg.type === 'RECOVERY_DONE') {
        if (done) return; done = true; cleanup(); resolve(count);
      } else if (msg.type === 'RECOVERY_ERROR') fail(msg.error || 'Flow rasmlari o‘qilmadi.');
    };
    const timer = setTimeout(() => { post({ type: 'CANCEL', jobId }); fail('Flow’dan rasm olish vaqtida tugamadi. Flow oynasini tekshiring.'); }, 120000);
    window.addEventListener('message', onMessage);
    cancel = () => { post({ type: 'CANCEL', jobId }); fail('Flow rasmlarini o‘qish to‘xtatildi.'); };
    post({ type: 'RECOVER_IMAGES', jobId });
  });
  return { promise, cancel: () => cancel() };
}

/** Read-only recovery protocol was added to desktop Chrome bridge 1.4.5. */
export function supportsFlowImageRecovery(version: string | null): boolean {
  const match = version?.match(/^(\d+)\.(\d+)\.(\d+)$/);
  if (!match) return false;
  const [, a, b, c] = match.map(Number);
  return a! > 1 || (a === 1 && (b! > 4 || (b === 4 && c! >= 5)));
}
