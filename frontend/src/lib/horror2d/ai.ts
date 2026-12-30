// Provider-selected story engine for the 2D horror studio:
// ideas -> outline -> single-narrator voiceover script -> Roman captions.
import { HORROR_SUBGENRES } from './types';
import type { HorrorBeat, HorrorFormat, HorrorIdea, HorrorLanguage, HorrorSubgenre } from './types';
import type { HorrorTextAI } from './text-ai';

export const WORDS_PER_MINUTE = 122;

const LANG_NAME: Record<HorrorLanguage, string> = {
  hi: 'simple natural Hindi in Devanagari script',
  en: 'simple natural English',
  uz: 'simple natural Uzbek (Latin alphabet)',
};

const SUBGENRE_DESC: Record<HorrorSubgenre, string> = {
  urban_mystery: 'Modern Indian city / urban mystery (flat, lift, metro, late-night delivery, PG)',
  night_travel: 'Night-travel / highway / train suspense (realistic journey gone eerie)',
  regional_folklore: 'Regional Indian folklore (authentic local myth from one specific Indian state)',
  tech_glitch: 'Modern tech / everyday glitch horror (CCTV, voice note, wrong number, old SIM, baby monitor)',
  night_shift: 'Night-shift / workplace horror (petrol pump, hospital guard, hotel reception, factory, forest chowki)',
  school_hostel: 'Childhood / school / hostel nostalgia horror (relatable Indian memories turned unsettling)',
  family_secret: 'Psychological family secret (ordinary Indian home with a chilling hidden truth)',
  time_loop: 'Time-loop / reality-glitch mystery (mind-bending hook with high rewatch value)',
  old_era: 'Historical / old-era Indian mystery (1970s-1990s small town with emotional depth)',
  emotional_supernatural: 'Emotional supernatural drama (spooky setup that flips into a heartbreaking human twist)',
};

// Which 6 are films / 4 are series (stable, matches the skill's 6 + 4 split).
const SERIES_SUBGENRES: HorrorSubgenre[] = ['regional_folklore', 'tech_glitch', 'family_secret', 'time_loop'];

const BAN_PREMISES = '13th step, 5th roti, the third chair, 3:17 AM clocks, generic haunted haveli, cursed dolls, abandoned asylums, "it was all a dream" endings';

const REGIONS = ['Jaipur / Rajasthan', 'Lucknow / Purvanchal (UP)', 'Shimla / Himachal Pradesh', 'Dehradun / Garhwal (Uttarakhand)', 'Patna / rural Bihar', 'Mumbai / Konkan coast', 'Kolkata / North Bengal', 'Bhopal / Madhya Pradesh', 'Delhi NCR / Old Delhi', 'Pune / Western Ghats', 'Guwahati / Assam', 'Amritsar / Punjab', 'Varanasi riverfront', 'Indore / Malwa', 'Darjeeling mist hills', 'Kerala backwaters', 'Odisha coast', 'Kutch / Gujarat'];
const ERAS = ['present day (2025-2026)', 'early 2010s', 'late 1990s', '1980s small-town India', '1970s monsoon season', 'present-day winter fog', 'present-day summer power-cut'];
const PROFESSIONS = ['night-shift delivery rider', 'junior railway clerk', 'retired school teacher', 'toll operator', 'wedding photographer', 'hospital pharmacy attendant', 'tuition teacher', 'repair mechanic', 'hostel warden', 'forest guest-house caretaker', 'call-centre operator', 'college fresher', 'tailor', 'bus conductor'];
const POVS = ['first-person confession', 'found diary or old voice-note', 'overheard late-night conversation', 'dual timeline (past clue vs present realisation)', 'unreliable memory slowly unlocking'];

function shuffled<T>(arr: readonly T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j]!, a[i]!]; }
  return a;
}

/** Random entropy seed so every run produces different ideas. */
export function entropySeed(): string {
  const regions = shuffled(REGIONS), eras = shuffled(ERAS), pros = shuffled(PROFESSIONS), povs = shuffled(POVS);
  return HORROR_SUBGENRES.map((g, i) => `${i + 1}. ${g}: region=${regions[i % regions.length]}; era=${eras[i % eras.length]}; protagonist=${pros[i % pros.length]}; POV=${povs[i % povs.length]}`).join('\n');
}

const str = (v: unknown, max = 300) => typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';

export async function generateHorrorIdeas(language: HorrorLanguage, ai: HorrorTextAI, signal?: AbortSignal): Promise<HorrorIdea[]> {
  const prompt = `You are a viral Indian horror-story showrunner. Invent exactly 10 brand-new, completely different horror story ideas set in India, one per sub-genre below. Write title, hook and twistHint in ${LANG_NAME[language]}.
Sub-genres (use the key exactly):
${HORROR_SUBGENRES.map((g, i) => `${i + 1}. "${g}" = ${SUBGENRE_DESC[g]} -> format "${SERIES_SUBGENRES.includes(g) ? 'series' : 'film'}"`).join('\n')}
Fresh entropy seed for this run (follow it loosely for variety):
${entropySeed()}
Strict ban list (never use): ${BAN_PREMISES}. Also no gore, self-harm, suicide or child abuse: dread comes from mystery, Indian realism, folklore and an unforgettable twist.
For each idea: "title" (2-4 catchy words), "hook" (one crisp scroll-stopping sentence for the first 5 seconds), "twistHint" (one short line on why viewers stay till the end, no spoiler).
Return ONLY a JSON array of 10 objects: [{"subgenre":"urban_mystery","format":"film","title":"...","hook":"...","twistHint":"..."}, ...]`;
  const raw = await ai.json<unknown>(prompt, 2600, signal);
  const arr = Array.isArray(raw) ? raw : (raw && typeof raw === 'object' ? Object.values(raw as Record<string, unknown>).find(Array.isArray) as unknown[] | undefined : undefined);
  if (!arr) throw new Error('Tanlangan AI g‘oyalarni qaytarmadi. Qayta urinib ko‘ring.');
  const byGenre = new Map<HorrorSubgenre, HorrorIdea>();
  const ban = /13th step|5th roti|third chair|3:17|haunted haveli|cursed doll|asylum/i;
  for (const item of arr) {
    if (!item || typeof item !== 'object') continue;
    const o = item as Record<string, unknown>;
    const sub = HORROR_SUBGENRES.find(g => g === o.subgenre);
    const title = str(o.title, 80), hook = str(o.hook, 300), twistHint = str(o.twistHint, 300);
    if (!sub || !title || !hook || !twistHint || byGenre.has(sub) || ban.test(`${title} ${hook}`)) continue;
    byGenre.set(sub, { subgenre: sub, format: SERIES_SUBGENRES.includes(sub) ? 'series' : 'film', title, hook, twistHint });
  }
  return HORROR_SUBGENRES.map(g => byGenre.get(g)).filter((x): x is HorrorIdea => !!x);
}

// ---------------------------------------------------------------- outline

export function seriesPartCount(minutes: number): number { return Math.max(2, Math.ceil(minutes * 60 / 80)); }

const FILM_BEATS = [
  'Cold open hook (0-15 s)', 'Title card', 'Relatable setup', 'First unsettling shift',
  'Escalation and investigation', 'Unpredictable payoff twist', 'Memorable ending and soft CTA',
];

const COMMENT_BAIT: Record<HorrorLanguage, (n: number) => string> = {
  hi: n => `Comment mein likho "PART ${n}"`,
  en: n => `Comment "PART ${n}" below`,
  uz: n => `Izohda "PART ${n}" deb yozing`,
};
const SEASON2: Record<HorrorLanguage, string> = { hi: 'SEASON 2 JALD AA RAHA HAI', en: 'SEASON 2 COMING SOON', uz: '2-MAVSUM TEZ ORADA' };

export async function generateOutline(idea: HorrorIdea, format: HorrorFormat, minutes: number, language: HorrorLanguage, ai: HorrorTextAI, signal?: AbortSignal): Promise<HorrorBeat[]> {
  const isSeries = format === 'series';
  const n = isSeries ? seriesPartCount(minutes) : FILM_BEATS.length;
  const labels = isSeries ? Array.from({ length: n }, (_, i) => `PART ${i + 1}`) : FILM_BEATS;
  const structure = isSeries
    ? `Split the story into ${n} micro-episodes of 60-90 seconds each. EVERY episode ends on a jaw-dropping cliffhanger question. The last episode ends with a comment-bait line (${COMMENT_BAIT[language](n + 1)}) and a season 2 tease (${SEASON2[language]}).`
    : `Write the 7-beat viral retention outline with these labels in order: ${FILM_BEATS.map((b, i) => `${i + 1}) ${b}`).join('; ')}.`;
  const prompt = `Story idea (India): title "${idea.title}", hook "${idea.hook}", twist hint "${idea.twistHint}", sub-genre ${SUBGENRE_DESC[idea.subgenre]}.
Total length ${minutes} minutes. ${structure}
Each beat: 2-3 concrete sentences in ${LANG_NAME[language]} describing exactly what happens (specific Indian places, names, objects). The twist must be unpredictable and humane. Ban: ${BAN_PREMISES}. No gore, self-harm or suicide.
Return ONLY a JSON array of ${n} objects: [{"label":"${labels[0]}","text":"..."}, ...] using these labels in order: ${labels.join(' | ')}`;
  const raw = await ai.json<unknown>(prompt, 1800, signal);
  const arr = Array.isArray(raw) ? raw : [];
  const beats: HorrorBeat[] = [];
  for (const item of arr) {
    if (!item || typeof item !== 'object') continue;
    const o = item as Record<string, unknown>;
    const text = str(o.text, 900);
    if (!text) continue;
    beats.push({ label: str(o.label, 60) || labels[beats.length] || `PART ${beats.length + 1}`, text });
  }
  if (beats.length < Math.min(n, 3)) throw new Error('Tanlangan AI syujet rejasini qaytarmadi. Qayta urinib ko‘ring.');
  // Normalise labels to the expected sequence.
  return beats.slice(0, n).map((b, i) => ({ label: labels[i] ?? b.label, text: b.text }));
}

// ---------------------------------------------------------------- script

export const CLICHES: Record<HorrorLanguage, string[]> = {
  hi: ['Ek din ki baat hai', 'Andheri raat mein', 'Dil ki dhadkan tez ho gayi', 'Achanak sab kuch badal gaya', 'एक दिन की बात है', 'अंधेरी रात में', 'दिल की धड़कन तेज़ हो गई', 'अचानक सब कुछ बदल गया'],
  en: ['One day', 'It was a dark and stormy night', 'heart started racing', 'Suddenly everything changed', 'the moral of the story'],
  uz: ['Bir kuni', 'Qorong‘i tunda', 'Yuragi tez ura boshladi', 'To‘satdan hamma narsa o‘zgardi', 'Bu hikoyadan xulosa'],
};

const PART_RE = /^\s*-{2,}\s*PART\s+(\d+)\s*-{2,}\s*$/i;

/** Removes ---PART N--- marker lines and collapses blank lines, leaving the pure voiceover for TTS. */
export function scriptForVoice(script: string): string {
  return script.split(/\r?\n/).filter(l => !PART_RE.test(l)).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function countWords(text: string): number { return text.split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length; }

function cleanScript(text: string, isSeries: boolean): string {
  let t = text.replace(/```[a-z]*/gi, '').replace(/\[[^\]]*\]/g, '').replace(/\*\*/g, '').replace(/^#+\s*/gm, '').trim();
  t = t.replace(/^\s*(?:-{2,}|—)?\s*(?:PART|EPISODE)\s*(\d+)\s*(?:-{2,}|—)?\s*:?\s*$/gim, (_m, n) => isSeries ? `---PART ${n}---` : '');
  if (isSeries) {
    t = t.split(/\r?\n/).map(l => { const m = l.match(/^\s*-*\s*PART\s+(\d+)\s*-*\s*$/i); return m ? `---PART ${m[1]}---` : l; }).join('\n');
    if (!/^---PART 1---/m.test(t)) t = `---PART 1---\n${t}`;
  }
  return t.replace(/\n{3,}/g, '\n\n').trim();
}

export async function generateHorrorScript(idea: HorrorIdea, outline: HorrorBeat[], minutes: number, language: HorrorLanguage, ai: HorrorTextAI, signal?: AbortSignal): Promise<string> {
  const isSeries = idea.format === 'series' || (outline.length > 0 && /^PART\s*\d+/i.test(outline[0]!.label));
  const target = Math.round(minutes * WORDS_PER_MINUTE);
  const parts = isSeries ? outline.length : 0;
  const rules = `RULES:
- Output ONLY the spoken narration as plain text in ${LANG_NAME[language]}. One narrator voices everything, including characters.
- Target about ${target} words total (${minutes} minutes at ${WORDS_PER_MINUTE} words per minute). This is important: do not stop early.
- Sentences are 3 to 8 words. Use ellipses (...) and line breaks for dramatic pauses before scares and twists.
- NO bracket tags, no [pause], no [Character: ...], no headings, no stage directions, no emojis.
- Tactile sensory details (temperature, sound, smell, texture) instead of vague words like "scary".
- Weave dialogue into narration as quotes, each under 10 words, e.g. Sharma ji muttered - "Rakesh, cut the wire."
- New micro-question or reveal every 30-45 seconds. Advertiser-friendly: no gore, blood splatter, self-harm, suicide, child abuse.
- Never use clichés: ${CLICHES[language].slice(0, 5).map(c => `"${c}"`).join(', ')}, or moral-lesson endings. Ban premises: ${BAN_PREMISES}.
${isSeries ? `- Write ${parts} micro-episodes. Start each with a line exactly "---PART N---" (N = 1..${parts}). Each is 60-90 seconds and ends on a cliffhanger question. The last ends with: ${COMMENT_BAIT[language](parts + 1)} and a season 2 tease.` : '- End with a memorable closing line and one soft call to action (like or comment).'}`;
  const prompt = `Write the complete voiceover script for an Indian horror ${isSeries ? 'micro-series' : 'short film'} "${idea.title}".
Hook: ${idea.hook}
Outline:
${outline.map(b => `${b.label}: ${b.text}`).join('\n')}
${rules}`;
  if(minutes>=20 && !isSeries && outline.length>=3){
    const chapters:string[]=[];
    for(let i=0;i<outline.length;i++){
      if(signal?.aborted)throw new DOMException('Bekor qilindi','AbortError');
      const chapterTarget=Math.round(target/outline.length);
      const chapter=cleanScript(await ai.text(`Write chapter ${i+1} of ${outline.length} of this continuous horror story. Spoken narration only, about ${chapterTarget} words. Do not repeat prior chapters or end the story until the last chapter. Continue plot and characters consistently. ${rules}
Full outline: ${outline.map(x=>x.label+': '+x.text).join(' | ')}
Current chapter: ${outline[i]!.text}
Prior ending (context, not to repeat): ${chapters.at(-1)?.slice(-1200)||'Beginning'}`,Math.min(7000,Math.max(1600,chapterTarget*4+400)),signal),false);
      if(countWords(chapter)<chapterTarget*.4)throw new Error('Uzun ssenariyning '+(i+1)+'-qismi juda qisqa. Yangi ssenariy to‘liq bo‘lmadi.');
      chapters.push(chapter);
    }
    return chapters.join('\n\n');
  }
  const maxTokens = Math.min(7000, Math.max(1200, Math.ceil(target * (language === 'hi' ? 5 : 3) + 300)));
  let script = cleanScript(await ai.text(prompt, maxTokens, signal), isSeries);
  if (countWords(scriptForVoice(script)) < target * 0.7) {
    const more = await ai.text(`Here is a horror voiceover script that is too short (${countWords(scriptForVoice(script))} words; target ${target}).
Rewrite and EXTEND it into the full script of about ${target} words, keeping the same story, voice and structure, adding tactile sensory scenes and investigation beats before the twist.
${rules}

CURRENT SCRIPT:
${script}`, maxTokens, signal);
    const extended = cleanScript(more, isSeries);
    if (countWords(scriptForVoice(extended)) > countWords(scriptForVoice(script))) script = extended;
  }
  if (!script || countWords(scriptForVoice(script)) < 30) throw new Error('Tanlangan AI foydalanib bo‘ladigan ssenariy qaytarmadi. Qayta urinib ko‘ring.');
  return script;
}

// ---------------------------------------------------------------- captions

const VOWELS: Record<string, string> = { 'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ee', 'उ': 'u', 'ऊ': 'oo', 'ऋ': 'ri', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'ऑ': 'o' };
const MATRAS: Record<string, string> = { 'ा': 'aa', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo', 'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o', 'ॅ': 'e' };
const CONS: Record<string, string> = {
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n', 'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'n',
  'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n', 'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'f', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v', 'श': 'sh', 'ष': 'sh',
  'स': 's', 'ह': 'h', 'ळ': 'l', 'क्ष': 'ksh', 'ज्ञ': 'gya',
  'क़': 'q', 'ख़': 'kh', 'ग़': 'gh', 'ज़': 'z', 'ड़': 'r', 'ढ़': 'rh', 'फ़': 'f',
};
const NUKTA_MAP: Record<string, string> = { 'क': 'क़', 'ख': 'ख़', 'ग': 'ग़', 'ज': 'ज़', 'ड': 'ड़', 'ढ': 'ढ़', 'फ': 'फ़' };
const DIGITS = '०१२३४५६७८९';

/** Deterministic, ITRANS-like Devanagari -> Roman Hinglish (schwa dropped at word end and before final consonants). */
export function devanagariToRoman(text: string): string {
  const chars = Array.from(text.normalize('NFC'));
  // Re-compose nukta forms and conjuncts handled in the loop.
  const isCons = (c: string | undefined) => !!c && (c in CONS || c in NUKTA_MAP);
  const isDev = (c: string | undefined) => !!c && /[ऀ-ॿ]/.test(c);
  let out = '';
  let prevVowelled = false;
  for (let i = 0; i < chars.length; i++) {
    let c = chars[i]!;
    if (!isDev(c)) { out += c; prevVowelled = false; continue; }
    const di = DIGITS.indexOf(c);
    if (di >= 0) { out += String(di); continue; }
    if (c === '।' || c === '॥') { out += '.'; continue; }
    if (c in VOWELS) { out += VOWELS[c]!; prevVowelled = true; continue; }
    if (c === 'ं' || c === 'ँ') { out += 'n'; continue; }
    if (c === 'ः') { out += 'h'; continue; }
    if (c === 'ऽ' || c === '़' || c === '्') continue;
    if (isCons(c)) {
      if (chars[i + 1] === '़' && NUKTA_MAP[c]) { c = NUKTA_MAP[c]!; i++; }
      let syl = CONS[c] ?? '';
      if (c === 'क' && chars[i + 1] === '्' && chars[i + 2] === 'ष') { syl = 'ksh'; i += 2; }
      else if (c === 'ज' && chars[i + 1] === '्' && chars[i + 2] === 'ञ') { syl = 'gy'; i += 2; }
      const next = chars[i + 1];
      if (next === '्') { out += syl; i++; prevVowelled = false; continue; } // halant: no vowel
      if (next && next in MATRAS) { out += syl + MATRAS[next]; i++; prevVowelled = true; continue; }
      // Inherent 'a': dropped at word end; also dropped mid-word when it sits between a vowelled syllable
      // and a following consonant that carries a matra (kamra, chalna).
      const after = chars[i + 1];
      if (!isDev(after) || after === '।' || after === '॥') { out += syl; prevVowelled = false; continue; }
      const afterNext = chars[i + 2];
      const nextHasMatra = isCons(after) && !!afterNext && afterNext in MATRAS;
      if (prevVowelled && nextHasMatra) { out += syl; prevVowelled = false; continue; }
      out += syl + 'a';
      prevVowelled = true;
      continue;
    }
    if (c in MATRAS) { out += MATRAS[c]!; continue; }
    out += c;
  }
  return out;
}

export async function toRomanCaptions(script: string, language: HorrorLanguage, ai: HorrorTextAI, signal?: AbortSignal): Promise<string> {
  if (language !== 'hi') return script;
  const lines = script.split(/\r?\n/);
  const payload = lines.map((l, i) => ({ i, t: PART_RE.test(l) ? '' : l })).filter(x => x.t.trim());
  try {
    const prompt = `Transliterate each Hindi (Devanagari) line below into clean, natural Roman Hinglish as Indians type it (e.g. "भूत" -> "bhoot", "है" -> "hai"). Do NOT translate and do NOT change meaning. Keep punctuation and ellipses. Return ONLY a JSON array of exactly ${payload.length} strings, in the same order, one per input line.
${JSON.stringify(payload.map(x => x.t))}`;
    const out = await ai.json<unknown>(prompt, Math.min(7000, 400 + script.length * 2), signal);
    if (!Array.isArray(out) || out.length !== payload.length || !out.every(s => typeof s === 'string' && s.trim())) throw new Error('shape');
    const res = lines.slice();
    payload.forEach((x, k) => { res[x.i] = (out as string[])[k]!.replace(/[ऀ-ॿ]/g, ''); });
    return res.join('\n');
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    return script.split(/\r?\n/).map(l => PART_RE.test(l) ? l : devanagariToRoman(l)).join('\n');
  }
}


