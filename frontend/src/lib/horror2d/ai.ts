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
  urban_mystery: 'Modern city / urban mystery (apartment, lift, subway, late-night delivery)',
  night_travel: 'Night-travel / highway / train suspense (realistic journey gone eerie)',
  regional_folklore: 'Regional folklore (fiction inspired by a specific region, never misrepresent invented lore as real)',
  tech_glitch: 'Modern tech / everyday glitch horror (CCTV, voice note, wrong number, old SIM, baby monitor)',
  night_shift: 'Night-shift / workplace horror (petrol pump, hospital guard, hotel reception, factory, forest chowki)',
  school_hostel: 'Childhood / school / hostel nostalgia horror (relatable memories turned unsettling)',
  family_secret: 'Psychological family secret (ordinary home with a chilling hidden truth)',
  time_loop: 'Time-loop / reality-glitch mystery (mind-bending hook with high rewatch value)',
  old_era: 'Historical / old-era mystery (period-appropriate small town with emotional depth)',
  emotional_supernatural: 'Emotional supernatural drama (spooky setup that flips into a heartbreaking human twist)',
};

// Which 6 are films / 4 are series (stable, matches the skill's 6 + 4 split).
const SERIES_SUBGENRES: HorrorSubgenre[] = ['regional_folklore', 'tech_glitch', 'family_secret', 'time_loop'];

const BAN_PREMISES = '13th step, 5th roti, the third chair, 3:17 AM clocks, generic haunted haveli, cursed dolls, abandoned asylums, "it was all a dream" endings';

const REGIONS = ['Pacific Northwest', 'rural Appalachia', 'Canadian prairie', 'Scottish Highlands', 'Central Asian steppe', 'Baltic coast', 'Australian outback', 'Midwest small town', 'remote mountain railway', 'Jaipur / Rajasthan', 'Lucknow / Purvanchal (UP)', 'Shimla / Himachal Pradesh', 'Dehradun / Garhwal (Uttarakhand)', 'Patna / rural Bihar', 'Mumbai / Konkan coast', 'Kolkata / North Bengal', 'Bhopal / Madhya Pradesh', 'Delhi NCR / Old Delhi', 'Pune / Western Ghats', 'Guwahati / Assam', 'Amritsar / Punjab', 'Varanasi riverfront', 'Indore / Malwa', 'Darjeeling mist hills', 'Kerala backwaters', 'Odisha coast', 'Kutch / Gujarat'];
const ERAS = ['present day (2025-2026)', 'early 2010s', 'late 1990s', '1980s small town', '1970s monsoon season', 'present-day winter fog', 'present-day summer power-cut'];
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
  const prompt = `You are an experienced horror anthology showrunner. Invent exactly 10 brand-new, original, completely different horror story ideas for an international YouTube audience, in varied believable settings, one per sub-genre below. Write title, hook and twistHint in ${LANG_NAME[language]}.
Sub-genres (use the key exactly):
${HORROR_SUBGENRES.map((g, i) => `${i + 1}. "${g}" = ${SUBGENRE_DESC[g]} -> format "${SERIES_SUBGENRES.includes(g) ? 'series' : 'film'}"`).join('\n')}
Fresh entropy seed for this run (follow it loosely for variety):
${entropySeed()}
Strict ban list (never use): ${BAN_PREMISES}. Also no gore, self-harm, suicide or child abuse: dread comes from a specific impossible event, credible human stakes, a discoverable rule and an original payoff. No generic ghosts, random scares or interchangeable premises. Each hook opens with a strange concrete event that creates an urgent question, not a teaser like 'what happened next'.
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

const SHORT_FILM_BEATS = ['Cold open and personal stakes', 'Escalation and costly choice', 'Earned revelation and aftermath'];
const LONG_FILM_BEATS = [
  'Cold open and personal stakes', 'Ordinary life under pressure', 'First impossible evidence',
  'Investigation and false explanation', 'Midpoint rule revealed', 'Costly mistake and growing threat',
  'Clues converge and irreversible choice', 'Earned reversal and confrontation', 'Consequences and final disturbing image',
];
function filmLabels(minutes:number):string[] {
  return minutes >= 20 ? LONG_FILM_BEATS : minutes >= 7 ? LONG_FILM_BEATS.filter((_,i)=>[0,2,3,4,6,8].includes(i)) : SHORT_FILM_BEATS;
}

export async function generateOutline(idea: HorrorIdea, format: HorrorFormat, minutes: number, language: HorrorLanguage, ai: HorrorTextAI, signal?: AbortSignal): Promise<HorrorBeat[]> {
  const isSeries = format === 'series';
  const n = isSeries ? seriesPartCount(minutes) : filmLabels(minutes).length;
  const labels = isSeries ? Array.from({ length: n }, (_, i) => `PART ${i + 1}`) : filmLabels(minutes);
  const structure = isSeries
    ? `Split the story into ${n} micro-episodes of 60-90 seconds each. Each nonfinal episode ends on a compelling new consequence or unresolved decision; the finale resolves the central mystery and leaves an unsettling final image.`
    : `Write a single causally connected ${n}-beat outline with these labels in order: ${labels.map((b, i) => `${i + 1}) ${b}`).join('; ')}.`;
  const prompt = `Story idea: title "${idea.title}", hook "${idea.hook}", twist hint "${idea.twistHint}", sub-genre ${SUBGENRE_DESC[idea.subgenre]}.
Total length ${minutes} minutes. ${structure}
Each beat: 2-3 compact, concrete sentences in ${LANG_NAME[language]} with the actual events, specific setting, consistent names and physical objects. Establish a protagonist's goal and vulnerability. Decide the true explanation BEFORE writing the beats: plant at least two fair clues early, give them plausible innocent meanings, make each development a consequence of the previous choice, then pay off the same clues. Build a coherent supernatural rule or grounded mystery; never introduce an unrelated monster at the end. Specify the revealed truth in the final beats (this is a private writer's outline, NOT narration). Each beat needs a new discovery, decision or consequence, not a restart. Give each beat a visually distinguishable location or action where natural. The ending must answer the central question and leave a resonant unsettling image. Ban: ${BAN_PREMISES}. No gore, self-harm or suicide.
Return ONLY a JSON array of ${n} objects: [{"label":"${labels[0]}","text":"..."}, ...] using these labels in order: ${labels.join(' | ')}`;
  // Leave room for provider-side reasoning in addition to the final outline.
  const raw = await ai.json<unknown>(prompt, Math.min(6000, Math.max(4000, n*240+1800)), signal);
  const arr = Array.isArray(raw) ? raw : [];
  const beats: HorrorBeat[] = [];
  for (const item of arr) {
    if (!item || typeof item !== 'object') continue;
    const o = item as Record<string, unknown>;
    const text = str(o.text, 520);
    if (!text) continue;
    beats.push({ label: str(o.label, 60) || labels[beats.length] || `PART ${beats.length + 1}`, text });
  }
  if (beats.length !== n) throw new Error('Tanlangan AI syujet rejasini qaytarmadi. Qayta urinib ko‘ring.');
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

function cleanScript(text: string, isSeries: boolean, firstPart = 1): string {
  let t = text.replace(/```[a-z]*/gi, '').replace(/\[[^\]]*\]/g, '').replace(/\*\*/g, '').replace(/^#+\s*/gm, '').trim();
  t = t.replace(/^\s*(?:-{2,}|—)?\s*(?:PART|EPISODE)\s*(\d+)\s*(?:-{2,}|—)?\s*:?\s*$/gim, (_m, n) => isSeries ? `---PART ${n}---` : '');
  if (isSeries) {
    t = t.split(/\r?\n/).map(l => { const m = l.match(/^\s*-*\s*PART\s+(\d+)\s*-*\s*$/i); return m ? `---PART ${m[1]}---` : l; }).join('\n');
    if (!/^---PART \d+---/m.test(t)) t = `---PART ${firstPart}---\n${t}`;
  }
  return t.replace(/\n{3,}/g, '\n\n').trim();
}

export interface HorrorScriptOptions {
  /** Unique project identity; changed outline or duration invalidates saved chapters. */
  checkpointId?: string;
  restart?: boolean;
  onProgress?: (message: string) => void;
}
type SavedDraft = { signature: string; chapters: string[] };
const draftCache = new Map<string, SavedDraft>();
const draftKey = (id: string) => 'nurauto.horror.script-draft.v2.' + id;
function loadDraft(id: string, signature: string): string[] {
  let draft = draftCache.get(id);
  if (!draft) try { draft = JSON.parse(localStorage.getItem(draftKey(id)) || 'null') as SavedDraft | undefined; } catch { /* storage unavailable */ }
  return draft?.signature === signature && Array.isArray(draft.chapters) && draft.chapters.every(x => typeof x === 'string') ? [...draft.chapters] : [];
}
function saveDraft(id: string, signature: string, chapters: string[]) {
  const value = {signature, chapters: [...chapters]};
  draftCache.set(id, value);
  try { localStorage.setItem(draftKey(id), JSON.stringify(value)); } catch { /* in-memory resume still works */ }
}
function clearDraft(id: string) {
  draftCache.delete(id);
  try { localStorage.removeItem(draftKey(id)); } catch { /* storage unavailable */ }
}
function normalizedSentences(text:string): string[] {
  return scriptForVoice(text).toLowerCase().split(/[.!?।]+\s*|\n+/).map(x=>x.replace(/[^\p{L}\p{N} ]/gu,'').replace(/\s+/g,' ').trim()).filter(x=>countWords(x)>=5);
}
function chapterIssues(chapter:string, target:number, previous:string[], language:HorrorLanguage, expectedParts:number[]):string[] {
  const issues:string[]=[];
  const voice=scriptForVoice(chapter);
  const words=countWords(voice);
  if(words<target*.78) issues.push(`Too short: ${words} words, target ${target}. Add actual new plot developments, not filler.`);
  if(words>target*1.3) issues.push(`Too long: ${words} words, target ${target}. Tighten without sacrificing clues.`);
  if(!/[.!?।…]["'”’)]*$/.test(voice.trim())) issues.push('Narration ends mid-sentence; finish the last sentence.');
  const prev=new Set(previous.flatMap(normalizedSentences));
  const seen=new Set<string>();
  const sentences=normalizedSentences(chapter);
  let repeats=0;
  for(const sentence of sentences){if(seen.has(sentence)||prev.has(sentence))repeats++;seen.add(sentence);}
  if(repeats>=2 || repeats>sentences.length*.15) issues.push('Repeated narration from an earlier passage or chapter. Replace with new action.');
  const allLines=voice.toLowerCase().split(/[.!?।]+\s*|\n+/).map(s=>s.replace(/[^\p{L}\p{N} ]/gu,'').trim()).filter(s=>s.length>=10);
  if(allLines.length>8 && new Set(allLines).size/allLines.length<.75)issues.push('Too many identical short lines; vary dialogue and action.');
  const opening=voice.slice(0,180).toLowerCase();
  if(CLICHES[language].some(c=>opening.includes(c.toLowerCase()))) issues.push('Clichéd opening; begin with a specific action, discovery or immediate consequence.');
  if(expectedParts.length){
    const markers=Array.from(chapter.matchAll(/^---PART (\d+)---$/gm),m=>Number(m[1]));
    if(markers.join(',')!==expectedParts.join(',')) issues.push('Incorrect episode markers. Use exactly the requested PART numbers.');
  }
  return issues;
}

export async function generateHorrorScript(idea: HorrorIdea, outline: HorrorBeat[], minutes: number, language: HorrorLanguage, ai: HorrorTextAI, signal?: AbortSignal, options:HorrorScriptOptions={}): Promise<string> {
  if(!outline.length) throw new Error('Avval syujet rejasini yarating.');
  const isSeries = idea.format === 'series' || /^PART\s*\d+/i.test(outline[0]!.label);
  const target = Math.round(minutes * WORDS_PER_MINUTE);
  // Bundle only small beats; for long films each chapter remains below common free-model output limits.
  const beats=outline.filter(b=>!/^Title card/i.test(b.label));
  if(!beats.length)throw new Error('Rejada hikoya voqealari yo‘q.');
  const groupSize=isSeries?Math.max(1,Math.floor(430/(target/beats.length))):Math.max(1,Math.floor(460/(target/beats.length)));
  const groups:HorrorBeat[][]=[];
  for(let i=0;i<beats.length;i+=groupSize) groups.push(beats.slice(i,i+groupSize));
  const signature=JSON.stringify([idea,outline,minutes,language]);
  const id=options.checkpointId;
  const chapters=id&&!options.restart?loadDraft(id,signature):[];
  if(chapters.length>groups.length)chapters.length=0;
  if(id&&(options.restart||!chapters.length))clearDraft(id);
  let beatOffset=groups.slice(0,chapters.length).reduce((sum,g)=>sum+g.length,0);
  const storyBible=beats.map((b,i)=>`${i+1}. ${b.label.slice(0,80)}: ${b.text.slice(0,520)}`).join('\n');
  for(let i=chapters.length;i<groups.length;i++){
    if(signal?.aborted)throw new DOMException('Bekor qilindi','AbortError');
    const group=groups[i]!;
    const chapterTarget=Math.max(30,Math.round(target*group.length/beats.length));
    const last=i===groups.length-1;
    const first=i===0;
    const expectedParts=isSeries?group.map((_,j)=>beatOffset+j+1):[];
    const prompt=`You are an expert long-form horror screenwriter and ruthless story editor. Write only chapter ${i+1}/${groups.length} of "${idea.title}", in ${LANG_NAME[language]}. Target ${chapterTarget} spoken words for this chapter ONLY. Do not reveal your writing process.
STORY PROMISE: ${idea.hook}
CANONICAL STORY BIBLE (fixed facts, including spoilers; use only the current beats now):
${storyBible}
CURRENT BEATS: ${group.map(b=>b.label+': '+b.text).join(' | ')}
PREVIOUS NARRATION ENDING (continuity context, never repeat): ${scriptForVoice(chapters.at(-1)||'').slice(-1600)||'None; begin the story.'}
WRITING STANDARD:
- ${first?'Open in the first two sentences with a concrete impossible event connected to the protagonist. Give the viewer a specific question and real personal stakes, without revealing the answer.':'Resume from the previous ending; no recap, new introduction, repeated hook or resetting the scene.'}
- Show cause and effect through specific decisions, escalating consequences, discoverable clues and physical actions. Give the character understandable motives, flaws and a risk worth taking.
- Change the dramatic situation about every 65–90 spoken words: an unexpected discovery, costly choice, contradiction, clue, reversal or deadline, not random jump scares or rhetorical questions. Alternate mounting dread with brief relief.
- Make scenes physically observable and animatable: named people, clear practical locations, visible actions, specific props and short believable dialogue. Use vivid restrained sensory detail, not adjective piles.
- Keep names, relationships, geography, timeline, knowledge and rules consistent. Hint at the final truth through the planned clues; no spoilers before their designated reveal. Do not copy story elements from other works.
- Narrator-only natural spoken prose with varied sentence lengths, occasional pauses and brief dialogue quotes. No stage directions, headings, bracket tags, filler, disclaimers or generic YouTube talk. No gore, self-harm, suicide or child abuse. Avoid clichés and these premises: ${BAN_PREMISES}.
- ${last?'Resolve the central question using planted evidence, show the outcome of the protagonist’s choice and end on one memorable disturbing image. No dream reset, moral, arbitrary sequel bait or spoken CTA.':'End at a concrete turning point that naturally creates anticipation for the next chapter. DO NOT conclude, explain the final mystery, or add any CTA.'}
${isSeries?`Use exact markers on separate lines: ${expectedParts.map(p=>'---PART '+p+'---').join(', ')}. Each episode advances the same plot and ends on a fresh consequence.`:'Output only plain spoken narration.'}
Write the final narration directly; do not spend output on a separate plan, analysis or checklist.`;
    const maxTokens=Math.min(6000,Math.max(4000,Math.ceil(chapterTarget*(language==='hi'?5:3.4)+1800)));
    options.onProgress?.(`Ssenariy: ${i+1}/${groups.length}-bob yozilmoqda (tayyor ${chapters.length}).`);
    const request=async (requestPrompt:string) => {
      try { return await ai.text(requestPrompt,maxTokens,signal); }
      catch(error) {
        if(signal?.aborted)throw new DOMException('Bekor qilindi','AbortError');
        if(!chapters.length)throw error;
        throw new Error(`${error instanceof Error?error.message:String(error)} · ${chapters.length}/${groups.length} bob tayyor. Shu loyihada davom ettiring.`);
      }
    };
    let chapter=cleanScript(await request(prompt),isSeries,expectedParts[0]);
    let issues=chapterIssues(chapter,chapterTarget,chapters,language,expectedParts);
    if(issues.length){
      options.onProgress?.(`Ssenariy: ${i+1}-bobni tahrirlash va sifat tekshiruvi.`);
      // One focused editorial repair only. Network/rate-limit errors propagate; no retry storm.
      const repaired=cleanScript(await request(`${prompt}\nEDITORIAL REPAIR: rewrite this chapter to fix these concrete issues: ${issues.join(' | ')}. Keep strong original details and add no recap.\nDRAFT:\n${chapter.slice(0,6000)}`),isSeries,expectedParts[0]);
      const repairedIssues=chapterIssues(repaired,chapterTarget,chapters,language,expectedParts);
      if(repairedIssues.length<issues.length){chapter=repaired;issues=repairedIssues;}
    }
    if(issues.length)throw new Error(`${i+1}-bob sifat tekshiruvidan o‘tmadi: ${issues.join(' ')} Tayyor boblar saqlandi; qayta bosib davom eting.`);
    if(signal?.aborted)throw new DOMException('Bekor qilindi','AbortError');
    chapters.push(chapter);
    beatOffset+=group.length;
    if(id)saveDraft(id,signature,chapters);
    options.onProgress?.(`Ssenariy: ${chapters.length}/${groups.length} bob tekshirildi · ${countWords(scriptForVoice(chapters.join(' ')))} so‘z.`);
  }
  const script=chapters.join('\n\n');
  if(countWords(scriptForVoice(script))<target*.78)throw new Error('Ssenariy kerakli davomiylikka yetmadi.');
  if(id)clearDraft(id);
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



