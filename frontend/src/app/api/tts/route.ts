import { NextRequest, NextResponse } from 'next/server';
import { Communicate } from 'edge-tts-universal';

export const runtime = 'nodejs';
export const maxDuration = 60;

interface VoiceDef {
  id: string;
  name: string;
  gender: 'Male' | 'Female';
  description: string;
  pollyVoice: string;
  googleTl: string;
  uzPhoneticMode?: 'turkic' | 'cyrillic';
}

const FREE_TTS_LANGUAGES: Record<
  'uz' | 'en' | 'ru' | 'es',
  { name: string; voices: VoiceDef[] }
> = {
  uz: {
    name: "O'zbekcha",
    voices: [
      {
        id: 'uz-UZ-MadinaNeural',
        name: 'Madina (Neural)',
        gender: 'Female',
        description: "O'zbekcha, tabiiy ayol ovozi",
        pollyVoice: 'Filiz',
        googleTl: 'tr',
        uzPhoneticMode: 'turkic',
      },
      {
        id: 'uz-UZ-SardorNeural',
        name: 'Sardor (Neural)',
        gender: 'Male',
        description: "O'zbekcha, chuqur erkak ovozi",
        pollyVoice: 'Maxim',
        googleTl: 'tr',
        uzPhoneticMode: 'cyrillic',
      },
    ],
  },
  en: {
    name: 'English',
    voices: [
      {
        id: 'en-US-ChristopherNeural',
        name: 'Christopher (Narrator)',
        gender: 'Male',
        description: 'US, erkak, hikoyachi / kino',
        pollyVoice: 'Matthew',
        googleTl: 'en-US',
      },
      {
        id: 'en-US-EmmaMultilingualNeural',
        name: 'Emma (Multilingual)',
        gender: 'Female',
        description: 'US, ayol, tabiiy multilingual',
        pollyVoice: 'Joanna',
        googleTl: 'en-US',
      },
      {
        id: 'en-US-GuyNeural',
        name: 'Guy (Deep)',
        gender: 'Male',
        description: 'US, erkak, iliq va jiddiy',
        pollyVoice: 'Joey',
        googleTl: 'en-US',
      },
      {
        id: 'en-US-AriaNeural',
        name: 'Aria (Studio)',
        gender: 'Female',
        description: 'US, ayol, professional studiya',
        pollyVoice: 'Salli',
        googleTl: 'en-US',
      },
      {
        id: 'en-GB-RyanNeural',
        name: 'Ryan (British)',
        gender: 'Male',
        description: 'UK, Britaniya erkak ovozi',
        pollyVoice: 'Brian',
        googleTl: 'en-GB',
      },
    ],
  },
  ru: {
    name: 'Русский',
    voices: [
      {
        id: 'ru-RU-DmitryNeural',
        name: 'Dmitry (Диктор)',
        gender: 'Male',
        description: 'RU, erkak, chuqur hikoyachi',
        pollyVoice: 'Maxim',
        googleTl: 'ru',
      },
      {
        id: 'ru-RU-SvetlanaNeural',
        name: 'Svetlana (Естественный)',
        gender: 'Female',
        description: 'RU, ayol, tabiiy',
        pollyVoice: 'Tatyana',
        googleTl: 'ru',
      },
      {
        id: 'ru-RU-DariyaNeural',
        name: 'Dariya (Студия)',
        gender: 'Female',
        description: 'RU, ayol, yosh va aniq',
        pollyVoice: 'Tatyana',
        googleTl: 'ru',
      },
    ],
  },
  es: {
    name: 'Español',
    voices: [
      {
        id: 'es-ES-AlvaroNeural',
        name: 'Alvaro (Narrador)',
        gender: 'Male',
        description: 'ES, erkak, chuqur ovoz',
        pollyVoice: 'Enrique',
        googleTl: 'es-ES',
      },
      {
        id: 'es-ES-ElviraNeural',
        name: 'Elvira (Natural)',
        gender: 'Female',
        description: 'ES, ayol, tabiiy',
        pollyVoice: 'Conchita',
        googleTl: 'es-ES',
      },
      {
        id: 'es-MX-DaliaNeural',
        name: 'Dalia (México)',
        gender: 'Female',
        description: 'MX, ayol, Lotin Amerikasi',
        pollyVoice: 'Mia',
        googleTl: 'es-MX',
      },
    ],
  },
};

const DEMO_SAMPLES: Record<'uz' | 'en' | 'ru' | 'es', string> = {
  uz: "Salom! Bu NurAuto studiyasining yangi bepul ovoz generatori. Men sizning YouTube videolaringiz uchun ssenariylarni tabiiy va ravon o'qib bera olaman.",
  en: 'Hello! This is the new free voice generator for NurAuto Studio. I can narrate your YouTube scripts with natural, dramatic intonation.',
  ru: 'Здравствуйте! Это новый бесплатный генератор голоса студии NurAuto. Я озвучу ваш сценарий для YouTube с естественной и выразительной интонацией.',
  es: '¡Hola! Este es el nuevo generador de voz gratuito de NurAuto Studio. Puedo narrar tus guiones de YouTube con una entonación natural y dramática.',
};

/**
 * Normalize Uzbek apostrophes and punctuation so TTS engines read cleanly.
 */
function normalizeText(raw: string): string {
  return raw
    .replace(/[ʻʼ‘’`´]/g, "'")
    .replace(/[«»""„"]/g, '"')
    .replace(/[—–]/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Convert Uzbek (Latin or Cyrillic) into Turkic phonetic orthography
 * so Turkic neural TTS voices (e.g. Polly Filiz / Google tr) pronounce
 * every Uzbek phoneme (o', g', sh, ch, j, x, q) with natural Turkic stress.
 */
function uzbekToTurkicPhonetic(input: string): string {
  let s = normalizeText(input);

  // First convert any Uzbek Cyrillic characters to Uzbek Latin equivalents
  const cyrToLat: Record<string, string> = {
    а: 'a', б: 'b', в: 'v', г: 'g', ғ: "g'", д: 'd', е: 'ye', ё: 'yo',
    ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', қ: 'q', л: 'l', м: 'm',
    н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ў: "o'",
    ф: 'f', х: 'x', ҳ: 'h', ц: 'ts', ч: 'ch', ш: 'sh', ъ: '', ь: '',
    э: 'e', ю: 'yu', я: 'ya',
    А: 'A', Б: 'B', В: 'V', Г: 'G', Ғ: "G'", Д: 'D', Е: 'Ye', Ё: 'Yo',
    Ж: 'J', З: 'Z', И: 'I', Й: 'Y', К: 'K', Қ: 'Q', Л: 'L', М: 'M',
    Н: 'N', О: 'O', П: 'P', Р: 'R', С: 'S', Т: 'T', У: 'U', Ў: "O'",
    Ф: 'F', Х: 'X', Ҳ: 'H', Ц: 'Ts', Ч: 'Ch', Ш: 'Sh', Ъ: '', Ь: '',
    Э: 'E', Ю: 'Yu', Я: 'Ya',
  };
  s = s.replace(/[а-яёўқғҳА-ЯЁЎҚҒҲ]/g, (ch) => cyrToLat[ch] ?? ch);

  // Multi-character Uzbek Latin digraphs -> Turkic phonetic letters
  // Order matters: o', g', sh, ch first!
  s = s
    .replace(/O'/g, 'O')
    .replace(/o'/g, 'o')
    .replace(/G'/g, 'G')
    .replace(/g'/g, 'g')
    .replace(/Sh/g, 'Ş')
    .replace(/SH/g, 'Ş')
    .replace(/sh/g, 'ş')
    .replace(/Ch/g, 'Ç')
    .replace(/CH/g, 'Ç')
    .replace(/ch/g, 'ç')
    // Remaining glottal apostrophes (e.g. ma'lum, e'tibor, san'at) -> brief vowel glide
    .replace(/'/g, '')
    // Single-letter phoneme adjustments between Uzbek Latin and Turkish Latin:
    // In Turkish, 'c' is /dʒ/ (Uzbek 'j'), 'j' is /ʒ/, 'x' is not native (/h/), 'q' is /k/
    .replace(/J/g, 'C')
    .replace(/j/g, 'c')
    .replace(/X/g, 'H')
    .replace(/x/g, 'h')
    .replace(/Q/g, 'K')
    .replace(/q/g, 'k');

  return s;
}

/**
 * Convert Uzbek Latin into phonetic Cyrillic for deep male voice (Polly Maxim).
 */
function uzbekToCyrillicPhonetic(input: string): string {
  let s = normalizeText(input);

  // Digraphs and apostrophe letters first
  s = s
    .replace(/O'/g, 'У')
    .replace(/o'/g, 'у')
    .replace(/G'/g, 'Г')
    .replace(/g'/g, 'г')
    .replace(/Sh/g, 'Ш')
    .replace(/SH/g, 'Ш')
    .replace(/sh/g, 'ш')
    .replace(/Ch/g, 'Ч')
    .replace(/CH/g, 'Ч')
    .replace(/ch/g, 'ч')
    .replace(/Yo/g, 'Ё')
    .replace(/YO/g, 'Ё')
    .replace(/yo/g, 'ё')
    .replace(/Yu/g, 'Ю')
    .replace(/YU/g, 'Ю')
    .replace(/yu/g, 'ю')
    .replace(/Ya/g, 'Я')
    .replace(/YA/g, 'Я')
    .replace(/ya/g, 'я')
    .replace(/Ye/g, 'Е')
    .replace(/YE/g, 'Е')
    .replace(/ye/g, 'е')
    .replace(/Ts/g, 'Ц')
    .replace(/TS/g, 'Ц')
    .replace(/ts/g, 'ц')
    .replace(/'/g, 'ъ');

  const latToCyr: Record<string, string> = {
    a: 'а', b: 'б', d: 'д', e: 'э', f: 'ф', g: 'г', h: 'х', i: 'и',
    j: 'дж', k: 'к', l: 'л', m: 'м', n: 'н', o: 'о', p: 'п', q: 'к',
    r: 'р', s: 'с', t: 'т', u: 'у', v: 'в', x: 'х', y: 'й', z: 'з', c: 'ц',
    A: 'А', B: 'Б', D: 'Д', E: 'Э', F: 'Ф', G: 'Г', H: 'Х', I: 'И',
    J: 'Дж', K: 'К', L: 'Л', M: 'М', N: 'Н', O: 'О', P: 'П', Q: 'К',
    R: 'Р', S: 'С', T: 'Т', U: 'У', V: 'В', X: 'Х', Y: 'Й', Z: 'З', C: 'Ц',
  };

  return s.replace(/[a-zA-Z]/g, (ch) => latToCyr[ch] ?? ch);
}

function splitIntoSentences(text: string, maxLen: number): string[] {
  const cleaned = normalizeText(text);
  if (!cleaned) return [];
  if (cleaned.length <= maxLen) return [cleaned];

  const parts: string[] = [];
  const rawSentences = cleaned.split(/(?<=[.!?।;:\n])\s+/);
  let current = '';

  for (const sentence of rawSentences) {
    if (!sentence) continue;
    if (sentence.length > maxLen) {
      if (current.trim()) {
        parts.push(current.trim());
        current = '';
      }
      const words = sentence.split(' ');
      let sub = '';
      for (const word of words) {
        if ((sub + ' ' + word).trim().length > maxLen) {
          if (sub.trim()) parts.push(sub.trim());
          sub = word;
        } else {
          sub = sub ? `${sub} ${word}` : word;
        }
      }
      if (sub.trim()) current = sub.trim();
    } else if ((current + ' ' + sentence).trim().length > maxLen) {
      if (current.trim()) parts.push(current.trim());
      current = sentence;
    } else {
      current = current ? `${current} ${sentence}` : sentence;
    }
  }

  if (current.trim()) parts.push(current.trim());
  return parts;
}

function findVoiceDef(voiceId: string, lang: string): VoiceDef {
  for (const group of Object.values(FREE_TTS_LANGUAGES)) {
    const found = group.voices.find((v) => v.id === voiceId);
    if (found) return found;
  }
  const fallbackLang = (lang in FREE_TTS_LANGUAGES ? lang : 'uz') as keyof typeof FREE_TTS_LANGUAGES;
  return FREE_TTS_LANGUAGES[fallbackLang].voices[0]!;
}

/**
 * Engine 1: Microsoft Edge Neural TTS (used when not blocked by cloud datacenter IP)
 */
async function tryEdgeNeuralTts(
  text: string,
  voice: string,
  options: { rate?: string; volume?: string; pitch?: string }
): Promise<{ buffer: Buffer; buffers: Buffer[]; chunks: number }> {
  // On Vercel AWS Lambda, speech.platform.bing.com blocks WebSocket upgrades with 403
  if (process.env.VERCEL) {
    throw new Error('Skip Edge WebSocket on Vercel serverless');
  }

  const chunks = splitIntoSentences(text, 1200);
  const buffers: Buffer[] = [];

  for (const chunk of chunks) {
    const chunkBuf = await Promise.race<Buffer>([
      (async () => {
        const comm = new Communicate(chunk, {
          voice,
          rate: options.rate || '+0%',
          volume: options.volume || '+0%',
          pitch: options.pitch || '+0Hz',
        });
        const parts: Buffer[] = [];
        for await (const msg of comm.stream()) {
          if (msg.type === 'audio' && msg.data) {
            parts.push(Buffer.from(msg.data));
          }
        }
        if (parts.length === 0) {
          throw new Error('Edge TTS returned empty audio');
        }
        return Buffer.concat(parts);
      })(),
      new Promise<Buffer>((_, reject) =>
        setTimeout(() => reject(new Error('Edge TTS timeout')), 2500)
      ),
    ]);
    buffers.push(chunkBuf);
  }

  return { buffer: Buffer.concat(buffers), buffers, chunks: chunks.length };
}

/**
 * Fetch a single Google Translate TTS chunk
 */
async function fetchGoogleTtsChunk(chunk: string, tl: string, slow = false): Promise<Buffer> {
  const speed = slow ? '0.3' : '1';
  const safeTl = tl === 'uz' ? 'tr' : tl;
  const endpoints = [
    `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=${encodeURIComponent(
      safeTl
    )}&ttsspeed=${speed}&q=${encodeURIComponent(chunk)}`,
    `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(
      safeTl
    )}&ttsspeed=${speed}&q=${encodeURIComponent(chunk)}`,
  ];

  for (const url of endpoints) {
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Referer: 'https://translate.google.com/',
        },
        signal: AbortSignal.timeout(7000),
      });
      if (!res.ok) continue;
      const arr = await res.arrayBuffer();
      if (arr.byteLength > 200) {
        return Buffer.from(arr);
      }
    } catch {
      // try next endpoint
    }
  }

  // Fallback with bare language code if regional code failed
  const bare = safeTl.split('-')[0] || 'tr';
  if (bare !== safeTl) {
    const fallbackUrl = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=${encodeURIComponent(
      bare
    )}&ttsspeed=${speed}&q=${encodeURIComponent(chunk)}`;
    const res = await fetch(fallbackUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      },
      signal: AbortSignal.timeout(7000),
    });
    if (res.ok) {
      const arr = await res.arrayBuffer();
      if (arr.byteLength > 200) return Buffer.from(arr);
    }
  }

  throw new Error(`TTS chunk failed for tl=${safeTl}`);
}

/**
 * Engine 2: StreamElements Free AWS Polly TTS (supports distinct male/female voices),
 * with per-chunk automatic fallback to Google TTS so long scripts never fail mid-part.
 */
async function tryStreamElementsPollyTts(
  text: string,
  pollyVoice: string,
  fallbackGoogleTl: string,
  slow = false
): Promise<{ buffer: Buffer; buffers: Buffer[]; chunks: number }> {
  const chunks = splitIntoSentences(text, 180);
  if (chunks.length === 0) {
    throw new Error('Empty text after normalization');
  }

  const buffers: Buffer[] = new Array(chunks.length);
  const concurrency = 3;

  for (let i = 0; i < chunks.length; i += concurrency) {
    const batch = chunks.slice(i, i + concurrency);
    const results = await Promise.all(
      batch.map(async (chunk) => {
        try {
          const url = `https://api.streamelements.com/kappa/v2/speech?voice=${encodeURIComponent(
            pollyVoice
          )}&text=${encodeURIComponent(chunk)}`;

          const res = await fetch(url, {
            headers: {
              'User-Agent':
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
            },
            signal: AbortSignal.timeout(6500),
          });

          if (res.ok) {
            const arr = await res.arrayBuffer();
            if (arr.byteLength >= 256) {
              return Buffer.from(arr);
            }
          }
        } catch {
          // fall back to Google TTS for this chunk
        }
        return fetchGoogleTtsChunk(chunk, fallbackGoogleTl, slow);
      })
    );

    results.forEach((buf, idx) => {
      buffers[i + idx] = buf;
    });
  }

  return { buffer: Buffer.concat(buffers), buffers, chunks: chunks.length };
}

/**
 * Engine 3: Google Translate Free TTS
 */
async function tryGoogleTranslateTts(
  text: string,
  tl: string,
  slow = false
): Promise<{ buffer: Buffer; buffers: Buffer[]; chunks: number }> {
  const chunks = splitIntoSentences(text, 170);
  if (chunks.length === 0) {
    throw new Error('Empty text after normalization');
  }

  const buffers: Buffer[] = [];
  for (const chunk of chunks) {
    const buf = await fetchGoogleTtsChunk(chunk, tl, slow);
    buffers.push(buf);
  }

  return { buffer: Buffer.concat(buffers), buffers, chunks: chunks.length };
}

/**
 * Multi-engine synthesis cascade:
 * Supports uz (Madina Female & Sardor Male), en, ru, es
 */
async function synthesizeMultiEngine(
  text: string,
  voiceId: string,
  language: string,
  options: { rate?: string; volume?: string; pitch?: string } = {}
): Promise<{ buffer: Buffer; buffers: Buffer[]; chunks: number; engine: string }> {
  const voiceDef = findVoiceDef(voiceId, language);
  const isUzbek = language === 'uz' || voiceDef.id.startsWith('uz-');
  const slow = options.rate ? parseInt(options.rate, 10) <= -20 : false;

  // 1. Try Microsoft Edge Neural TTS when available
  try {
    const res = await tryEdgeNeuralTts(text, voiceDef.id, options);
    return { ...res, engine: 'edge-neural' };
  } catch {
    // Fall through to fast cloud-compatible engines
  }

  // Prepare phonetic text for Uzbek if using Polly/Google voices
  const pollyText = isUzbek
    ? voiceDef.uzPhoneticMode === 'cyrillic'
      ? uzbekToCyrillicPhonetic(text)
      : uzbekToTurkicPhonetic(text)
    : normalizeText(text);

  const googleText = isUzbek ? uzbekToTurkicPhonetic(text) : normalizeText(text);
  const googleTl = isUzbek ? 'tr' : voiceDef.googleTl || language || 'en';

  // 2. Try StreamElements Polly (with per-chunk fallback to Google TTS)
  try {
    const res = await tryStreamElementsPollyTts(
      pollyText,
      voiceDef.pollyVoice,
      googleTl,
      slow
    );
    return { ...res, engine: 'polly-free' };
  } catch {
    // Fall through to pure Google Translate TTS
  }

  // 3. Pure Google Translate Free TTS
  const res = await tryGoogleTranslateTts(googleText, googleTl, slow);
  return { ...res, engine: 'google-tts' };
}

export async function GET(req: NextRequest) {
  const testLang = req.nextUrl.searchParams.get('test');
  if (testLang) {
    try {
      const isMale = testLang === 'uz-male';
      const lang = (testLang.startsWith('uz') ? 'uz' : testLang) as 'uz' | 'en' | 'ru' | 'es';
      const safeLang = lang in FREE_TTS_LANGUAGES ? lang : 'uz';
      const voice = isMale
        ? 'uz-UZ-SardorNeural'
        : FREE_TTS_LANGUAGES[safeLang].voices[0]!.id;
      const sample = DEMO_SAMPLES[safeLang];
      const { buffer, chunks, engine } = await synthesizeMultiEngine(
        sample,
        voice,
        safeLang
      );
      return NextResponse.json({
        success: true,
        test: testLang,
        voice,
        engine,
        chunks,
        size: buffer.length,
      });
    } catch (err) {
      return NextResponse.json(
        {
          success: false,
          message: err instanceof Error ? err.message : 'Test failed',
        },
        { status: 500 }
      );
    }
  }

  return NextResponse.json({
    success: true,
    data: FREE_TTS_LANGUAGES,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      action?: 'demo' | 'part' | 'script';
      voice?: string;
      language?: 'uz' | 'en' | 'ru' | 'es';
      text?: string;
      part?: number;
      script?: {
        title?: string;
        structure?: Array<{ part: number; content?: string; audio?: string }>;
      };
      rate?: string;
      volume?: string;
      pitch?: string;
    };

    const language = body.language && body.language in FREE_TTS_LANGUAGES ? body.language : 'uz';
    const voice = body.voice || FREE_TTS_LANGUAGES[language].voices[0]!.id;
    const prosody = {
      rate: body.rate || '+0%',
      volume: body.volume || '+0%',
      pitch: body.pitch || '+0Hz',
    };

    // Single voice preview / demo
    if (body.action === 'demo' || (!body.action && !body.script && body.part === undefined)) {
      const sampleText = (body.text || '').trim() || DEMO_SAMPLES[language] || DEMO_SAMPLES.uz;
      const { buffer, chunks, engine } = await synthesizeMultiEngine(
        sampleText,
        voice,
        language,
        prosody
      );
      const dataUrl = `data:audio/mpeg;base64,${buffer.toString('base64')}`;

      return NextResponse.json({
        success: true,
        data: {
          filePath: `tts-demo-${voice}.mp3`,
          audioUrl: dataUrl,
          size: buffer.length,
          chunks,
          engine,
        },
      });
    }

    // Single script part synthesis (fast, progress-friendly)
    if (body.action === 'part') {
      const partNum = body.part ?? 1;
      const text = (body.text || '').trim();
      if (!text) {
        return NextResponse.json(
          { success: false, message: 'Part text is empty' },
          { status: 400 }
        );
      }

      const { buffer, buffers, chunks, engine } = await synthesizeMultiEngine(
        text,
        voice,
        language,
        prosody
      );
      const dataUrl = `data:audio/mpeg;base64,${buffer.toString('base64')}`;

      return NextResponse.json({
        success: true,
        data: {
          part: partNum,
          text,
          voice,
          language,
          audioPath: `tts-part-${partNum}.mp3`,
          audioUrl: dataUrl,
          ...(buffers.length > 1 ? { audioChunks: buffers.map((b) => `data:audio/mpeg;base64,${b.toString('base64')}`) } : {}),
          format: 'mp3',
          size: buffer.length,
          chunks,
          engine,
        },
      });
    }

    // Full script synthesis
    const structure = body.script?.structure ?? [];
    const parts = [];
    let totalSize = 0;

    for (const item of structure) {
      const narration = (item.audio || '').trim() || (item.content || '').trim();
      if (!narration) continue;

      const { buffer, buffers, chunks } = await synthesizeMultiEngine(
        narration,
        voice,
        language,
        prosody
      );
      const dataUrl = `data:audio/mpeg;base64,${buffer.toString('base64')}`;
      totalSize += buffer.length;

      parts.push({
        part: item.part,
        text: narration,
        voice,
        language,
        audioPath: `tts-part-${item.part}.mp3`,
        audioUrl: dataUrl,
        ...(buffers.length > 1 ? { audioChunks: buffers.map((b) => `data:audio/mpeg;base64,${b.toString('base64')}`) } : {}),
        format: 'mp3',
        size: buffer.length,
        chunks,
      });
    }

    return NextResponse.json({
      success: true,
      data: {
        parts,
        totalParts: parts.length,
        totalSize,
        language,
        generatedAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'TTS xatosi yuz berdi';
    return NextResponse.json(
      { success: false, message },
      { status: 500 }
    );
  }
}
