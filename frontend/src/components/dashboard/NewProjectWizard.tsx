'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  X,
  Upload,
  Sparkles,
  Check,
  Youtube,
  Loader2,
  BarChart3,
  ArrowRight,
  AlertTriangle,
  RefreshCw,
  Lightbulb,
  Clock,
  PenLine,
  Wand2,
} from 'lucide-react';
import { useSettings } from '@/context/SettingsContext';
import { getUI } from '@/lib/i18n';
import { createProject, detectLanguage, saveProjects, loadProjects, type ProjectFormat } from '@/lib/projects';
import { youtubeApi, scriptApi } from '@/lib/api';
import type { ChannelAnalysisResult, WizardScript } from '@/types';

const FORMATS: Array<{ value: ProjectFormat; label: string; hint: string }> = [
  { value: '16:9', label: '16:9', hint: 'YouTube' },
  { value: '9:16', label: '9:16', hint: 'Shorts' },
  { value: '1:1', label: '1:1', hint: 'Kvadrat' },
  { value: '4:5', label: '4:5', hint: 'Portret' },
];

const GENRES = [
  'Tarixiy hujjatli film',
  'Qahramonlar hikoyasi',
  'True crime',
  'Ilmiy ommabop',
  'Biografiya',
  'Shorts',
  'Slayd-shou',
];

const STYLES = [
  { id: 'avto', label: 'Avto', prompt: '' },
  { id: 'fotorealizm', label: 'Fotorealizm', prompt: 'photorealistic, cinematic lighting, 8k' },
  { id: '2d', label: '2D illyustratsiya', prompt: '2D illustration, flat colors, clean lines' },
  { id: '3d', label: '3D illyustratsiya', prompt: '3D illustration, Pixar style, soft lighting' },
  { id: 'anime', label: 'Anime', prompt: 'anime style, vibrant colors, detailed' },
  { id: 'stikmen', label: 'Stikmen', prompt: 'stickman style, minimalist, black background' },
  { id: 'custom', label: "O'z uslubim", prompt: '' },
];

/** Video davomiyligi variantlari (textLength = kerakli belgi, ~100 belgi/daqiqa) */
/** 14 belgi/sekund ≈ 840 belgi/daqiqa (o'zbekcha ovoz uchun o'rtacha) */
const CHARS_PER_MINUTE = 840;

const DURATIONS = [
  { id: '1', label: '1 daqiqa', note: 'Shorts', minutes: 1, characters: 1 * CHARS_PER_MINUTE },
  { id: '3', label: '3 daqiqa', note: 'qisqa', minutes: 3, characters: 3 * CHARS_PER_MINUTE },
  { id: '5', label: '5 daqiqa', note: "o'rtacha", minutes: 5, characters: 5 * CHARS_PER_MINUTE },
  { id: '10', label: '10 daqiqa', note: 'klassik', minutes: 10, characters: 10 * CHARS_PER_MINUTE },
  { id: '20', label: '20 daqiqa', note: 'chuqur', minutes: 20, characters: 20 * CHARS_PER_MINUTE },
  { id: '30', label: '30 daqiqa', note: 'hujjatli', minutes: 30, characters: 30 * CHARS_PER_MINUTE },
  { id: '60', label: '1 soat', note: "to'liq film", minutes: 60, characters: 60 * CHARS_PER_MINUTE },
];

const SOURCE_LABEL: Record<string, string> = {
  analyze: 'Tahlil',
  auto: "O'zi yozdi",
  manual: "Qo'lda",
};

interface Props {
  open: boolean;
  onClose: () => void;
  onCreated: (projectId: string) => void;
}

export default function NewProjectWizard({ open, onClose, onCreated }: Props) {
  const { language, characters, addCharacter, workingFolder } = useSettings();
  const t = getUI(language);

  /** 1 — kanal tahlili, 2 — yo'nalish va davomiylik, 3 — matn va sozlamalar */
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Kanal tahlili
  const [analysis, setAnalysis] = useState<ChannelAnalysisResult | null>(null);
  const [channelName, setChannelName] = useState('');
  const [channelStats, setChannelStats] = useState<{ subs: number; avgViews: number; videos: number } | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  // Yo'nalish
  const [topic, setTopic] = useState('');
  const [genre, setGenre] = useState<string>(GENRES[0] ?? 'Tarixiy hujjatli film');
  const [duration, setDuration] = useState<string>('10');

  // Matn
  const [scriptText, setScriptText] = useState('');
  const [textSource, setTextSource] = useState<'analyze' | 'auto' | 'manual'>('manual');
  const [generatingScript, setGeneratingScript] = useState(false);
  const [aiScript, setAiScript] = useState<WizardScript | null>(null);
  const [detectedLang, setDetectedLang] = useState('');

  // Sozlamalar
  const [format, setFormat] = useState<ProjectFormat>('16:9');
  const [selectedStyles, setSelectedStyles] = useState<string[]>(['avto']);
  const [customStyle, setCustomStyle] = useState('');
  const [selectedCharacterId, setSelectedCharacterId] = useState<string | null>(null);
  const [charName, setCharName] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const DURATION_FALLBACK = { id: '10', label: '10 daqiqa', note: 'klassik', minutes: 10, characters: 10 * 840 };
  const selectedDuration = DURATIONS.find((d) => d.id === duration) ?? DURATION_FALLBACK;

  /* ───────── Kanal tahlili ───────── */
  const runAnalysis = useCallback(async () => {
    setAnalyzing(true);
    setAnalysisError(null);
    try {
      const res = await youtubeApi.analyzeChannel();
      setAnalysis(res.analysis);
      setChannelName(res.channel.channelName);
      setChannelStats({
        subs: res.channel.subscriberCount,
        avgViews: res.channel.averageViews,
        videos: res.channel.videoCount,
      });
      // Birinchi tavsiyani avto-tanlash
      const first = res.analysis.bestTopics[0];
      if (first) {
        setTopic(first.suggestedTitle || first.topic);
        if (res.analysis.recommendedDuration) {
          const rec = DURATIONS.find((d) => recMatch(res.analysis.recommendedDuration, d));
          setDuration(rec?.id ?? '10');
        }
      }
      toast.success('Kanal tahlil qilindi — yo\'nalishlar tayyor');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Tahlil amalga oshmadi';
      setAnalysisError(msg);
      toast.error(msg);
    } finally {
      setAnalyzing(false);
    }
  }, []);

  // Modal ochilganda tahlilni avtomatik boshlash
  useEffect(() => {
    if (open && step === 1 && !analysis && !analyzing && !analysisError) {
      runAnalysis();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  /* ───────── Ssenariy (demo generator) ───────── */
  /** Matnni AI yozadi (server: POST /script/wizard). Qolip faqat oflayn zaxira. */
  const generateScript = async (mode: 'analyze' | 'auto') => {
    const topicTitle = topic.trim() || 'Yangi mavzu';
    const target = selectedDuration.characters;
    const dir = analysis?.bestTopics.find((b) => topicTitle.includes(b.topic) || b.suggestedTitle === topicTitle);
    const matchedGenre = dir?.topic ? matchGenre(dir.topic) : genre;
    setGenre(matchedGenre);
    setDetectedLang(detectLanguage(topicTitle + ' ' + (analysis?.summary ?? '')));

    setGeneratingScript(true);
    toast.loading('AI ssenariy yozmoqda…', { id: 'wizard-script' });
    try {
      const result = await scriptApi.wizard({
        topic: topicTitle,
        genre: matchedGenre,
        durationMinutes: selectedDuration.minutes,
        language: language,
        styles: selectedStyles,
        format,
        channelSummary: analysis?.summary ?? null,
        bestTopics: analysis?.bestTopics?.map((b) => b.topic).slice(0, 8) ?? [],
        mode,
      });
      setScriptText(result.scriptText);
      setAiScript(result);
      setTextSource(mode);
      toast.success(
        `Ssenariy tayyor · ${result.wordCount} so'z · ~${result.estimatedMinutes} daqiqa`,
        { id: 'wizard-script' },
      );
    } catch (err) {
      // AI kaliti yo'q / server xatosi — mahalliy qolip bilan davom etamiz
      setScriptText(buildScript(topicTitle, matchedGenre, selectedDuration.minutes, mode, analysis, target));
      setAiScript(null);
      setTextSource(mode);
      toast.error(
        `${err instanceof Error ? err.message : 'AI yozolmadi'} — qolip bilan to'ldirildi`,
        { id: 'wizard-script', duration: 6000 },
      );
    } finally {
      setGeneratingScript(false);
    }
  };

  /* ───────── Personaj / uslub ───────── */
  const toggleStyle = (id: string) => {
    setSelectedStyles((prev) => (prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]));
  };

  const autoPickStyle = () => {
    const text = (topic + ' ' + scriptText).toLowerCase();
    let picked = 'avto';
    if (text.includes('jinoyat') || text.includes('crime') || text.includes('qotil') || text.includes('seyf')) picked = 'fotorealizm';
    else if (text.includes('tarix') || text.includes('history') || text.includes('imperiya') || text.includes('urush')) picked = 'fotorealizm';
    else if (text.includes('multfilm') || text.includes('anime') || text.includes('bolalar')) picked = 'anime';
    else if (text.includes('ilm') || text.includes('science') || text.includes('texnolog')) picked = '2d';
    setSelectedStyles([picked]);
    toast.success(`Uslub avtomatik tanlandi: ${STYLES.find((s) => s.id === picked)?.label}`);
  };

  const handleCharacterUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const name = charName.trim() || file.name.replace(/\.[^.]+$/, '');
      addCharacter({ name, imageDataUrl: dataUrl });
      setCharName('');
      toast.success('Personaj saqlandi — endi har safar qayta yuklash shart emas');
    };
    reader.readAsDataURL(file);
  };

  /* ───────── Yaratish ───────── */
  const handleCreate = () => {
    const finalText = scriptText.trim();
    if (finalText.length < 20) {
      toast.error("Matn juda qisqa — avval ssenariy yozing yoki qo'lda kiriting");
      setStep(3);
      return;
    }
    const project = createProject({
      title: topic.trim() || 'Nomsiz loyiha',
      topic: topic.trim(),
      scriptText: finalText,
      detectedLanguage: detectedLang || detectLanguage(finalText),
      format,
      genre,
      styles: selectedStyles,
      customStyle: customStyle.trim(),
      characterId: selectedCharacterId,
    });
    // Qo'shimcha meta
    const withMeta = {
      ...project,
      durationMinutes: selectedDuration.minutes,
      textSource,
      aiVisuals: aiScript?.visuals ?? [],
      aiOutline: aiScript?.outline ?? [],
      channelAnalysis: analysis ? { channelName, summary: analysis.summary } : null,
    };
    const all = loadProjects();
    saveProjects([withMeta as typeof project, ...all]);
    toast.success('Loyiha yaratildi!');
    reset();
    onCreated(project.id);
    onClose();
  };

  const reset = () => {
    setStep(1);
    setTopic('');
    setScriptText('');
    setDetectedLang('');
    setSelectedStyles(['avto']);
    setCustomStyle('');
    setAnalysis(null);
    setAnalysisError(null);
    setChannelName('');
    setChannelStats(null);
    setTextSource('manual');
  };

  const progress = useMemo(() => (step === 1 ? 34 : step === 2 ? 67 : 100), [step]);

  const goStep2 = () => {
    if (!topic.trim()) {
      toast.error('Mavzu nomini kiriting yoki tavsiyadan tanlang');
      return;
    }
    setStep(2);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="modal-overlay"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.98 }}
            className="modal-box"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-1 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="rounded-lg bg-[#facc15]/10 px-2 py-1 font-mono text-[11px] font-extrabold text-[#facc15]">
                  {step}/3
                </span>
                <h3 className="text-[17px] font-extrabold text-white">
                  {step === 1 && 'Kanal tahlili — avval YouTube kanalingizni tahlil qilamiz'}
                  {step === 2 && 'Yo\'nalish va davomiylik'}
                  {step === 3 && 'Matn va loyiha sozlamalari'}
                </h3>
              </div>
              <button type="button" onClick={onClose} className="icon-button" aria-label={t.cancel}>
                <X size={20} />
              </button>
            </div>
            <p className="mb-5 text-[11.5px] text-[var(--text-tertiary)]">
              {step === 1 && 'Kanalingiz videolari tahlil qilinadi: qaysi mavzular ishlaydi, qaysi davomiylik optimal.'}
              {step === 2 && "AI bergan yo'nalishlardan birini tanlang yoki o'z mavzuingizni yozing, keyin video davomiyligini belgilang."}
              {step === 3 && 'Ssenariyni tahlil asosida yozdiramiz, qo\'lda tahrirlash ham mumkin.'}
            </p>

            <div className="wizard-progress mb-6">
              <div className="wizard-progress-fill" style={{ width: `${progress}%` }} />
            </div>

            {/* ─────────── 1-QADAM: KANAL TAHLILI ─────────── */}
            {step === 1 && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#232329] bg-[#0c0c11] p-3">
                  <Youtube className="h-4 w-4 text-red-500" />
                  {channelName ? (
                    <span className="text-[12.5px] font-bold text-white">{channelName}</span>
                  ) : (
                    <span className="text-[12.5px] text-[var(--text-tertiary)]">YouTube kanal ulanmoqda…</span>
                  )}
                  {channelStats && (
                    <span className="ml-auto font-mono text-[11px] text-[#facc15]">
                      {fmtNum(channelStats.subs)} obunachi · {fmtNum(channelStats.avgViews)} o&apos;rt. ko&apos;rish ·{' '}
                      {channelStats.videos} video
                    </span>
                  )}
                </div>

                {analyzing && (
                  <div className="space-y-3 py-4 text-center">
                    <Loader2 className="mx-auto h-8 w-8 animate-spin text-[#facc15]" />
                    <p className="text-[13px] font-bold text-white">Kanal tahlil qilinmoqda…</p>
                    <p className="text-[11.5px] text-[var(--text-tertiary)]">
                      Oxirgi 20 video ko&apos;rilmoqda: sarlavha, ko&apos;rish, layk, izoh, davomiylik
                    </p>
                  </div>
                )}

                {analysisError && !analyzing && (
                  <div className="space-y-3 rounded-xl border border-red-500/25 bg-red-500/[0.07] p-4">
                    <p className="inline-flex items-start gap-2 text-[12px] font-semibold text-red-300">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      {analysisError}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={runAnalysis} className="btn-ghost-dark inline-flex items-center gap-2 !py-2">
                        <RefreshCw size={13} /> Qayta urinish
                      </button>
                      <button type="button" onClick={() => setStep(2)} className="btn-yellow inline-flex items-center gap-2 !py-2">
                        Tahlilsiz davom etish <ArrowRight size={13} />
                      </button>
                    </div>
                    <p className="text-[11px] text-[var(--text-tertiary)]">
                      Tahlil uchun YouTube kanal ulangan bo&apos;lishi va AI kaliti (GEMINI_API_KEY) sozlangan bo&apos;lishi kerak.
                    </p>
                  </div>
                )}

                {analysis && (
                  <div className="space-y-3">
                    <div className="rounded-xl border border-[#facc15]/20 bg-[#facc15]/[0.05] p-3">
                      <p className="mb-1 inline-flex items-center gap-1.5 text-[10.5px] font-extrabold uppercase tracking-widest text-[#facc15]">
                        <BarChart3 className="h-3 w-3" /> Xulosa
                      </p>
                      <p className="text-[12px] leading-relaxed text-[var(--text-secondary)]">{analysis.summary}</p>
                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[var(--text-tertiary)]">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" /> Tavsiya: <b className="text-white">{analysis.recommendedDuration}</b>
                        </span>
                        {analysis.audience && <span className="truncate">Auditoriya: {analysis.audience.slice(0, 60)}</span>}
                      </div>
                    </div>

                    <div>
                      <p className="field-label inline-flex items-center gap-1.5">
                        <Lightbulb className="h-3 w-3" /> Tavsiya etilgan yo&apos;nalishlar
                      </p>
                      <div className="max-h-[300px] space-y-2 overflow-y-auto pr-1">
                        {analysis.bestTopics.map((b, i) => {
                          const activeTopic = topic === (b.suggestedTitle || b.topic);
                          return (
                            <button
                              key={`${b.topic}-${i}`}
                              type="button"
                              onClick={() => {
                                setTopic(b.suggestedTitle || b.topic);
                                setGenre(matchGenre(b.topic));
                              }}
                              className={`w-full rounded-xl border p-3 text-left transition ${
                                activeTopic
                                  ? 'border-[#facc15] bg-[#1a1603]'
                                  : 'border-[#27272d] bg-[#141417] hover:border-[#3a3408]'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <span className="text-[12.5px] font-bold text-white">
                                  {b.suggestedTitle || b.topic}
                                </span>
                                <span className="shrink-0 rounded-full bg-[#facc15]/15 px-2 py-0.5 text-[10px] font-extrabold text-[#facc15]">
                                  {Math.round(b.confidence * 100)}%
                                </span>
                              </div>
                              <p className="mt-1 text-[11px] text-[var(--text-tertiary)]">{b.reason}</p>
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-bold text-[var(--text-secondary)]">
                                  {b.topic}
                                </span>
                                {b.keywords.slice(0, 3).map((k) => (
                                  <span key={k} className="text-[10px] text-[var(--text-tertiary)]">
                                    #{k}
                                  </span>
                                ))}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid gap-2 sm:grid-cols-2">
                      <div className="rounded-xl border border-[#232329] p-3">
                        <p className="mb-1 text-[10.5px] font-extrabold uppercase tracking-widest text-emerald-400">
                          Ishlayotgan uslublar
                        </p>
                        <ul className="space-y-0.5 text-[11px] text-[var(--text-secondary)]">
                          {analysis.workingPatterns.slice(0, 4).map((w, i) => (
                            <li key={i}>• {w}</li>
                          ))}
                        </ul>
                      </div>
                      <div className="rounded-xl border border-[#232329] p-3">
                        <p className="mb-1 text-[10.5px] font-extrabold uppercase tracking-widest text-red-400">Zaif joylar</p>
                        <ul className="space-y-0.5 text-[11px] text-[var(--text-secondary)]">
                          {analysis.weakSpots.slice(0, 4).map((w, i) => (
                            <li key={i}>• {w}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                )}

                {!analysis && !analyzing && !analysisError && (
                  <div className="rounded-xl border border-[#232329] p-4 text-center">
                    <p className="text-[12px] text-[var(--text-tertiary)]">Tahlil hali boshlanmagan</p>
                    <button type="button" onClick={runAnalysis} className="btn-yellow mt-2 inline-flex items-center gap-2">
                      <Sparkles size={14} /> Kanalni tahlil qilish
                    </button>
                  </div>
                )}

                <div className="flex items-center justify-between gap-3 pt-2">
                  <button type="button" onClick={onClose} className="btn-ghost-dark">
                    {t.cancel}
                  </button>
                  <button
                    type="button"
                    onClick={goStep2}
                    disabled={analyzing}
                    className="btn-yellow inline-flex items-center gap-2 disabled:opacity-50"
                  >
                    {t.continueBtn} <ArrowRight size={15} />
                  </button>
                </div>
              </div>
            )}

            {/* ─────────── 2-QADAM: YO'NALISH + DAVOMIYLIK ─────────── */}
            {step === 2 && (
              <div className="space-y-4">
                <div>
                  <label className="field-label">{t.topicName}</label>
                  <input
                    type="text"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    placeholder={"Masalan: \"Amur Temir va Buyuk Ipak yo'li\""}
                    className="field-input"
                  />
                </div>

                <div>
                  <label className="field-label">{t.genre}</label>
                  <div className="chip-row">
                    {GENRES.map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setGenre(g)}
                        className={`genre-chip ${genre === g ? 'active' : ''}`}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="field-label inline-flex items-center gap-1.5">
                    <Clock className="h-3 w-3" /> Video davomiyligi
                  </label>
                  <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
                    {DURATIONS.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setDuration(d.id)}
                        className={`format-card !p-2 ${duration === d.id ? 'active' : ''}`}
                      >
                        <div className="text-[12px] font-extrabold text-white">{d.label}</div>
                        <div className="text-[9.5px] text-[var(--text-tertiary)]">{d.note}</div>
                      </button>
                    ))}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-tertiary)]">
                    <span>
                      Ssenariy hajmi: <b className="text-[#facc15]">~{selectedDuration.characters} belgi</b>
                    </span>
                    {analysis?.recommendedDuration && (
                      <span className="inline-flex items-center gap-1 text-emerald-400">
                        <Sparkles size={11} /> AI tavsiyasi: {analysis.recommendedDuration}
                      </span>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-[#232329] bg-[#0c0c11] p-3">
                  <p className="text-[11.5px] text-[var(--text-tertiary)]">
                    Keyingi qadamda AI shu yo&apos;nalish va davomiylikka mos <b className="text-white">ovoz matnini o&apos;zi yozadi</b>.
                    Xohlasangiz tahrirlab o&apos;zgartirasiz.
                  </p>
                </div>

                <div className="flex items-center justify-between gap-3 pt-2">
                  <button type="button" onClick={() => setStep(1)} className="btn-ghost-dark">
                    {t.back}
                  </button>
                  <button type="button" onClick={() => setStep(3)} className="btn-yellow inline-flex items-center gap-2">
                    {t.continueBtn} <ArrowRight size={15} />
                  </button>
                </div>
              </div>
            )}

            {/* ─────────── 3-QADAM: MATN + SOZLAMALAR ─────────── */}
            {step === 3 && (
              <div className="max-h-[70vh] space-y-5 overflow-y-auto pr-1">
                <div>
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <label className="field-label !mb-0 inline-flex items-center gap-1.5">
                      <PenLine className="h-3 w-3" /> {t.readyText}
                    </label>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => generateScript('analyze')}
                        disabled={generatingScript}
                        className="btn-yellow inline-flex items-center gap-1.5 !px-3 !py-1.5 text-[11.5px] disabled:opacity-60"
                      >
                        {generatingScript ? <Loader2 size={13} className="animate-spin" /> : <Wand2 size={13} />}
                        Tahlil asosida yoz
                      </button>
                      <button
                        type="button"
                        onClick={() => generateScript('auto')}
                        disabled={generatingScript}
                        className="btn-ghost-dark inline-flex items-center gap-1.5 !px-3 !py-1.5 text-[11.5px] disabled:opacity-60"
                      >
                        <Sparkles size={13} /> O&apos;zi yozsin
                      </button>
                    </div>
                  </div>
                  <textarea
                    rows={9}
                    value={scriptText}
                    onChange={(e) => {
                      setScriptText(e.target.value);
                      setTextSource('manual');
                    }}
                    placeholder="Ovozga aylantiriladigan to'liq ssenariyni shu yerga yozing yoki yuqoridagi tugma bilan yozdiring…"
                    className="field-input font-mono text-[12px] leading-[1.6]"
                  />
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--text-tertiary)]">
                    <span>{scriptText.length} belgi</span>
                    <span>≈ {Math.max(1, Math.round(scriptText.length / 840))} daqiqa ovoz</span>
                    {textSource !== 'manual' && (
                      <span className="rounded-full bg-[#facc15]/15 px-2 py-0.5 font-bold text-[#facc15]">
                        {SOURCE_LABEL[textSource]}
                      </span>
                    )}
                    {detectedLang && <span className="text-emerald-400">✓ {t.detectedLang}: {detectedLang}</span>}
                  </div>
                  <p className="mt-1 text-[10.5px] text-[var(--text-muted)]">{t.readyTextHint}</p>

                  {aiScript && (
                    <div className="mt-2 space-y-2 rounded-xl border border-[#facc15]/20 bg-[#facc15]/[0.05] p-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {aiScript.outline.map((o, i) => (
                          <span
                            key={`${o.label}-${i}`}
                            className="rounded-full bg-[#0c0c11] px-2 py-0.5 text-[10.5px] font-bold text-[#facc15]"
                            title={o.summary}
                          >
                            {o.label} · {o.approxSeconds}s
                          </span>
                        ))}
                        <span className="text-[10.5px] text-[var(--text-tertiary)]">
                          {aiScript.wordCount} so&apos;z · {aiScript.visuals.length} vizual
                        </span>
                      </div>
                      {aiScript.channelNotes.length > 0 && (
                        <ul className="space-y-0.5 text-[10.5px] text-[var(--text-secondary)]">
                          {aiScript.channelNotes.map((n, i) => (
                            <li key={i}>• {n}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <label className="field-label">{t.videoFormat}</label>
                  <div className="format-grid">
                    {FORMATS.map((f) => (
                      <button
                        key={f.value}
                        type="button"
                        onClick={() => setFormat(f.value)}
                        className={`format-card ${format === f.value ? 'active' : ''}`}
                      >
                        <div className="text-[16px] font-extrabold text-white">{f.label}</div>
                        <div className="text-[11px] text-[var(--text-tertiary)]">{f.hint}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="field-label">{t.addCharacter}</label>
                  <p className="mb-2 text-[11px] text-[var(--text-tertiary)]">{t.characterHint}</p>
                  {characters.length > 0 && (
                    <div className="mb-3 flex flex-wrap gap-2">
                      {characters.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setSelectedCharacterId(selectedCharacterId === c.id ? null : c.id)}
                          className={`relative overflow-hidden rounded-xl border-2 transition ${
                            selectedCharacterId === c.id ? 'border-[#facc15]' : 'border-transparent'
                          }`}
                          title={c.name}
                        >
                          <img src={c.imageDataUrl} alt={c.name} className="h-14 w-14 object-cover" />
                          {selectedCharacterId === c.id && (
                            <span className="absolute inset-0 grid place-items-center bg-black/40 text-[#facc15]">
                              <Check size={18} />
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={charName}
                      onChange={(e) => setCharName(e.target.value)}
                      placeholder="Personaj nomi"
                      className="field-input flex-1"
                    />
                    <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleCharacterUpload} />
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="btn-ghost-dark inline-flex items-center gap-2"
                    >
                      <Upload size={14} /> Rasm yuklash
                    </button>
                  </div>
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <label className="field-label !mb-0">{t.visualStyle}</label>
                    <button
                      type="button"
                      onClick={autoPickStyle}
                      className="btn-ghost-dark inline-flex items-center gap-1.5 !py-1.5 !px-3 text-[12px]"
                    >
                      <Sparkles size={13} /> {t.autoStyle}
                    </button>
                  </div>
                  <div className="style-grid">
                    {STYLES.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => toggleStyle(s.id)}
                        className={`style-card ${selectedStyles.includes(s.id) ? 'active' : ''}`}
                      >
                        <div className="text-[13px] font-bold text-white">{s.label}</div>
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 text-[11px] text-[var(--text-tertiary)]">Uslublarni aralashtirish mumkin (masalan 2D + true crime)</p>
                  {selectedStyles.includes('custom') && (
                    <textarea
                      rows={2}
                      value={customStyle}
                      onChange={(e) => setCustomStyle(e.target.value)}
                      placeholder={t.customStyle}
                      className="field-input mt-3"
                    />
                  )}
                </div>

                <p className="text-[10.5px] text-[var(--text-tertiary)]">
                  Natija saqlanadi: <span className="font-mono text-[#facc15]">{workingFolder || '/NurAuto/Loyihalar'}</span>
                </p>

                <div className="flex items-center justify-between gap-3 pt-2">
                  <button type="button" onClick={() => setStep(2)} className="btn-ghost-dark">
                    {t.back}
                  </button>
                  <div className="flex gap-2">
                    <button type="button" onClick={onClose} className="btn-ghost-dark">
                      {t.cancel}
                    </button>
                    <button type="button" onClick={handleCreate} className="btn-yellow">
                      {t.createProject}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ─────────── yordamchi funksiyalar ─────────── */

function fmtNum(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function matchGenre(topic: string): string {
  const s = topic.toLowerCase();
  if (s.includes('crime') || s.includes('jinoyat') || s.includes('tergov')) return 'True crime';
  if (s.includes('biograf') || s.includes('hayot') || s.includes('qahramon')) return 'Qahramonlar hikoyasi';
  if (s.includes('ilm') || s.includes('fan') || s.includes('science')) return 'Ilmiy ommabop';
  if (s.includes('short')) return 'Shorts';
  if (s.includes('sir') || s.includes('afsona')) return 'Tarixiy hujjatli film';
  return 'Tarixiy hujjatli film';
}

/** AI tavsiya qilgan davomiylik matnidan variant topish */
function recMatch(text: string, d: { minutes: number }): boolean {
  const nums = text.match(/\d+/g)?.map(Number) ?? [];
  return nums.some((n) => Math.abs(n - d.minutes) <= 2);
}

/**
 * Demo ssenariy generatori — tahlil natijasi, janr va davomiylikka mos toza matn.
 * Ovoz matni uchun yoziladi: qavs/teglar yo'q, faqat o'qiladigan hikoya.
 */
function buildScript(
  topic: string,
  genre: string,
  minutes: number,
  mode: 'analyze' | 'auto',
  analysis: ChannelAnalysisResult | null,
  targetChars: number,
): string {
  const place = pick(topic, ['Markaziy Osiyo', 'Ipak yo\'li bo\'yidagi shahar', 'cho\'l yoqasidagi qishloq', 'qadimiy qal\'a']);
  const time = pick(topic, ['o\'tgan asrning boshlarida', 'yetti yuz yil avval', 'urush yillarida', 'mustaqillik arafasida']);
  const hero = pick(topic, ['savdogar', 'yosh mirzo', 'kampir', 'chegara qo\'riqchisi', 'mahalliy ustoz']);

  const opening = `${topic}. Bu voqea ${time} ${place}da sodir bo\'lgan va uzoq vaqt hech kimga aytilmagan. Bugun biz shu hikoyani boshidan oxirigacha ko\'rib chiqamiz. ${
    analysis?.summary ? analysis.summary.split('.')[0] + '.' : 'Sababi oddiy: tafsilotlar juda ko\'p va ular bir-biriga zid.'
  }`;

  const actTitles = [
    { t: 'Boshlanish', b: `Hammasi ${hero}ning oddiy bir kuni bilan boshlandi. Ertalab u ${place} bozoriga yo\'l oldi va yo\'lda g\'alati bir narsaga ko\'zi tushdi.` },
    { t: 'Birinchi belgi', b: `Keyingi kunlarda voqealar tezlasha bordi. Odamlar ${topic} haqida gapira boshladi, lekin hech kim aniq bir gapni aytmasdi.` },
    { t: 'Qarama-qarshilik', b: `Ikki tomon — hokimiyat va oddiy xalq — bir xil voqeani butunlay boshqacha tushuntirdi. Shu sababli hujjatlar yopildi va guvohlar jim bo\'ldi.` },
    { t: 'Burilish nuqtasi', b: `Yillar o\'tib, arxivdan bitta varaq topildi. Unda ${topic} bo\'yicha eng muhim sana va ism yozilgan edi. Bu hujjat butun hikoyani o\'zgartirdi.` },
    { t: 'Ochilish', b: `Endi biz bilamiz: ${place}dagi bu voqea tasodif emas edi. U ${time} boshlangan katta jarayonning bir qismi. Tafsilotlar esa hali ham to\'liq o\'rganilmagan.` },
    { t: 'Oqibat', b: `Voqea yakunlandi, lekin savollar qoldi. Bugun ${place}da o\'sha davrni eslatadigan bir necha belgi saqlanib qolgan — eski devor, quduq va bir necha ism.` },
  ];

  const paragraphs: string[] = [opening];
  const blocks = Math.max(3, Math.min(12, Math.round(minutes / 1.5)));
  for (let i = 0; i < blocks; i++) {
    const a = actTitles[i % actTitles.length]!;
    paragraphs.push(`${a.t}. ${a.b} ${detail(i, topic, genre, place, hero)}`);
  }

  const closing = `Agar bu hikoya sizga qiziqarli bo\'lgan bo\'lsa, izohda fikringizni yozing va kanalga obuna bo\'ling. Keyingi videoda shu davrning yana bir yopiq sahifasini ochamiz.`;
  paragraphs.push(closing);

  // Belgilar sonini davomiylikka moslash — mazmunli qo'shimcha paragraflar bilan
  let text = paragraphs.join('\n\n');
  let extra = 0;
  while (text.length < targetChars * 0.9 && extra < 60) {
    const a = actTitles[extra % actTitles.length]!;
    text += `\n\n${detail(extra + 7, topic, genre, place, hero)}`;
    extra++;
  }
  return `${mode === 'analyze' ? '// Kanal tahlili asosida yozildi' : '// AI ssenariysi'}\n\n${text}`;
}

function pick(seed: string, options: string[]): string {
  const h = seed.split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  return options[h % options.length] ?? options[0]!;
}

/** Mazmunli, takrorlanmaydigan tafsilot jumlalari */
function detail(i: number, topic: string, genre: string, place: string, hero: string): string {
  const pool = [
    `Kadrda ${place}ning umumiy ko\'rinishi, keyin asta yaqinlashib ${hero}ning yuziga o\'tamiz.`,
    `Arxiv hujjatlari bo\'yicha sana va joy aniq: ${place}, ${1900 + (i % 90)}-yil.`,
    `Guvohlarning aytishicha, o\'sha kuni ob-havo ham g\'alati bo\'lgan — chang bo\'roni butun yo\'lni to\'sgan.`,
    `${topic} bo\'yicha eng ko\'p uchraydigan savol: nima uchun bu voqea yashirilgan?`,
    `${genre} uslubida aytganda, bu hikoyada hujjat, guvoh va bir dona dalil yetarli.`,
    `Keyingi qadam: xaritani ochib, ${place}dan qo\'shni hududgacha bo\'lgan masofani ko\'ramiz.`,
    `Tadqiqotchilar ${1900 + (i % 90)}-yilda yozilgan hisobotda bir necha nomni o\'chirib tashlaganini payqashgan.`,
    `Tomoshabin uchun eng muhim jihat — voqea bugungi kunga qanday ta\'sir qilgani.`,
    `Mahalliy aholi orasida ${hero} haqidagi rivoyat hanuzgacha og\'izdan og\'izga o\'tadi.`,
    `Bu qismda musiqa sekinlashadi va diqqat faqat bitta detalga qaratiladi.`,
  ];
  return pool[i % pool.length]!;
}
