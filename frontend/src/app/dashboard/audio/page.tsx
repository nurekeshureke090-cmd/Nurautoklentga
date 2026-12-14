'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  AudioLines,
  Camera,
  Check,
  ChevronDown,
  Download,
  Gauge,
  Loader2,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  Waves,
} from 'lucide-react';
import { audioApi, audioFileUrl, jobsApi, waitForJob } from '@/lib/api';
import { geminiStyleForNiche, defaultGeminiVoiceId } from '@/lib/gemini-tts';
import { aiStudioBridgeMessage, aiStudioBridgeReady } from '@/lib/aistudio-tts';
import { pingExtension } from '@/lib/flow-extension';
import { researchNicheId } from '@/lib/research-niche';
import type { VoiceoverResponse } from '@/types';
import type {
  AudioLanguageCode,
  AudioLanguages,
  AudioVoice,
  ScriptPart,
  VoiceSettings,
  VoiceoverPart,
} from '@/types';
import { usePipeline } from '@/context/PipelineContext';
import { loadProjects, loadScenes } from '@/lib/projects';
import type { Script } from '@/types';
import StepHeader from '@/components/dashboard/StepHeader';
import NextStepCard from '@/components/dashboard/NextStepCard';
import { ACCENTS } from '@/components/dashboard/accents';
import AudioLoader, { Equalizer } from '@/components/animations/AudioLoader';
import { uz } from '@/lib/translations';

const t = uz.audio;
const CYAN = ACCENTS.cyan;
const EASE = [0.22, 1, 0.36, 1] as [number, number, number, number];

const DEFAULT_SETTINGS: VoiceSettings = {
  voice: defaultGeminiVoiceId(),
  language: 'uz',
  rate: 0,
  volume: 0,
  pitch: 0,
};

const LANGUAGE_TABS: Array<{ code: AudioLanguageCode; label: string; flag: string }> = [
  { code: 'uz', label: "O'zbekcha", flag: '🇺🇿' },
  { code: 'en', label: 'English', flag: '🇺🇸' },
  { code: 'ru', label: 'Русский', flag: '🇷🇺' },
  { code: 'es', label: 'Español', flag: '🇪🇸' },
];

const PROSODY_CONTROLS: Array<{
  key: 'rate' | 'pitch' | 'volume';
  label: string;
  unit: string;
  icon: typeof Gauge;
}> = [
  { key: 'rate', label: t.rate, unit: '%', icon: Gauge },
  { key: 'pitch', label: t.pitch, unit: 'Hz', icon: Waves },
  { key: 'volume', label: t.volume, unit: '%', icon: Volume2 },
];

const partLabels: Record<string, string> = {
  intro: uz.script.parts.intro,
  story_1: uz.script.parts.story_1,
  story_2: uz.script.parts.story_2,
  story_3: uz.script.parts.story_3,
  conclusion: uz.script.parts.conclusion,
  outro: uz.script.parts.outro,
};

function formatSize(bytes: number): string {
  if (!bytes) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatStamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('uz-UZ', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function signed(value: number, unit: string): string {
  return `${value > 0 ? '+' : ''}${value}${unit}`;
}

/** Prosody slider with a live value chip */
function ProsodySlider({
  id,
  label,
  icon: Icon,
  value,
  unit,
  onChange,
}: {
  id: string;
  label: string;
  icon: typeof Gauge;
  value: number;
  unit: string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="flex items-center gap-2 text-[12px] font-semibold text-[var(--text-secondary)]">
          <Icon size={14} style={{ color: CYAN }} />
          {label}
        </label>
        <output
          htmlFor={id}
          className="badge badge-neutral tabular text-[11px]"
          style={value !== 0 ? { color: CYAN, borderColor: `${CYAN}33` } : undefined}
        >
          {signed(value, unit)}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={-50}
        max={50}
        step={1}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/10 accent-cyan-400"
      />
    </div>
  );
}

export default function AudioPage() {
  const { script: pipelineScript, voiceover, setVoiceover, research } = usePipeline();
  const speechStyle = geminiStyleForNiche(research?.niche ? researchNicheId(research.niche) : null);
  const [sceneScript, setSceneScript] = useState<Script | null>(null);
  const [sceneProjectId, setSceneProjectId] = useState('');
  const [useSceneScript, setUseSceneScript] = useState(false);
  const script = useSceneScript || !pipelineScript ? sceneScript : pipelineScript;
  useEffect(() => {
    let id = '';
    try { id = sessionStorage.getItem('nurauto_project_id') || ''; } catch {}
    const project = loadProjects().find((p) => p.id === id);
    if (!project) return;
    const scenes = loadScenes(id);
    if (!scenes.length) return;
    setSceneProjectId(id);
    setSceneScript({
      title: project.title, hook: '',
      structure: scenes.map((scene, i) => ({ part: i + 1, type: 'scene', timecode: '', content: scene.voiceText, audio: scene.voiceText, visual: scene.visualDesc, tone: '' })),
      metadata: { totalDuration: '', wordCount: 0, estimatedWordsPerMinute: 0, tone: '', difficulty: 'Medium', productionTips: [] },
    });
    if (new URLSearchParams(window.location.search).get('scenes') === '1') setUseSceneScript(true);
  }, []);

  const [languages, setLanguages] = useState<AudioLanguages | null>(null);
  const [loadingLanguages, setLoadingLanguages] = useState(true);
  const [settings, setSettings] = useState<VoiceSettings>(DEFAULT_SETTINGS);
  const [previewText, setPreviewText] = useState('');
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [previewLoading, setPreviewLoading] = useState<string | null>(null);
  const [playingVoice, setPlayingVoice] = useState<string | null>(null);
  const [playingPart, setPlayingPart] = useState<number | null>(null);
  const [generating, setGenerating] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState<number | null>(null);

  const previewRef = useRef<HTMLAudioElement | null>(null);

  // ── Voice library ──
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const data = await audioApi.getLanguages();
        if (!alive) return;
        setLanguages(data);
        setSettings((prev) => {
          const list = data[prev.language]?.voices ?? [];
          if (list.some((voice) => voice.id === prev.voice)) return prev;
          const first = list[0];
          return first ? { ...prev, voice: first.id } : prev;
        });
      } catch (err) {
        if (!alive) return;
        const message = err instanceof Error ? err.message : uz.errors.voicesFailed;
        setError(message);
      } finally {
        if (alive) setLoadingLanguages(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const voices: AudioVoice[] = languages?.[settings.language]?.voices ?? [];
  const selectedVoice = voices.find((voice) => voice.id === settings.voice);

  const switchLanguage = useCallback(
    (code: AudioLanguageCode) => {
      const first = languages?.[code]?.voices?.[0];
      setSettings((prev) => ({ ...prev, language: code, voice: first?.id ?? prev.voice }));
      setPlayingVoice(null);
    },
    [languages]
  );

  const updateSettings = useCallback((patch: Partial<VoiceSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const resetSettings = useCallback(() => {
    const first = languages?.[settings.language]?.voices?.[0];
    setSettings((prev) => ({
      ...DEFAULT_SETTINGS,
      language: prev.language,
      voice: first?.id ?? DEFAULT_SETTINGS.voice,
    }));
  }, [languages, settings.language]);

  // ── Voice sample preview ──
  const handlePreview = useCallback(
    async (voice: AudioVoice) => {
      if (playingVoice === voice.id) {
        previewRef.current?.pause();
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
        }
        setPlayingVoice(null);
        return;
      }

      const cacheKey = `${voice.id}:${previewText.trim()}:${settings.rate}:${settings.pitch}`;
      let url = previews[cacheKey];
      if (!url) {
        setPreviewLoading(voice.id);
        try {
          await pingExtension(2500);
          if (!aiStudioBridgeReady()) throw new Error(aiStudioBridgeMessage());
          const demo = await audioApi.generateDemo(voice.id, settings.language, previewText, settings, speechStyle);
          const generatedUrl = audioFileUrl(demo.audioUrl);
          setPreviews((prev) => ({ ...prev, [cacheKey]: generatedUrl }));
          url = generatedUrl;
        } catch (err) {
          toast.error(err instanceof Error ? err.message : uz.errors.demoFailed);
          return;
        } finally {
          setPreviewLoading(null);
        }
      }

      if (!url) return;

      const audio = previewRef.current;
      if (!audio) return;
      audio.src = url;
      audio.currentTime = 0;
      // Speed / pitch / volume are already in the AI Studio style instruction.
      audio.playbackRate = 1;
      audio.volume = 1;
      setPlayingVoice(voice.id);
      try {
        await audio.play();
      } catch {
        setPlayingVoice(null);
      }
    },
    [playingVoice, previewText, previews, settings, speechStyle]
  );

  // ── Voiceover generation (Google AI Studio website via the Chrome extension) ──
  const handleGenerate = useCallback(async () => {
    if (!script) {
      setError(t.noScript);
      return;
    }
    if (script.structure.some((part) => !(part.audio || part.content || '').trim())) {
      setError('Bo‘sh matnli qism bor. Ovozdan oldin matnni to‘ldiring.');
      return;
    }
    setGenerating(true);
    setError('');
    const toastId = toast.loading('Google AI Studio ochilmoqda…');
    try {
      await pingExtension(2500);
      if (!aiStudioBridgeReady()) throw new Error(aiStudioBridgeMessage());
      const result = await audioApi.generateVoiceover(script, settings, (done, total) => {
        if (total > 0) {
          toast.loading(`Google AI Studio ovozi (${done}/${total})`, { id: toastId });
        }
      }, { style: speechStyle, onStatus: (msg) => { if (msg) toast.loading(msg, { id: toastId }); } });
      setVoiceover(useSceneScript || !pipelineScript ? { ...result, sceneProjectId } : result);
      toast.success(`${result.totalParts} ${t.partsCount} · ${formatSize(result.totalSize)}`, { id: toastId });
    } catch (err) {
      const message = err instanceof Error ? err.message : uz.errors.audioFailed;
      setError(message);
      toast.error(message, { id: toastId });
    } finally {
      setGenerating(false);
    }
  }, [script, settings, setVoiceover, useSceneScript, sceneProjectId, pipelineScript, speechStyle]);

  // ── Downloads ──
  const downloadPart = useCallback((part: VoiceoverPart) => {
    const url = audioFileUrl(part.audioUrl);
    if (!url) return;
    const link = document.createElement('a');
    link.href = url;
    link.download = `nurauto-ovoz-qism-${part.part}.mp3`;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
  }, []);

  const downloadAll = useCallback(async () => {
    if (!voiceover?.parts?.length) return;
    setDownloading(true);
    try {
      for (const part of voiceover.parts) {
        downloadPart(part);
        await new Promise((resolve) => setTimeout(resolve, 450));
      }
      toast.success(t.downloadAll);
    } finally {
      setDownloading(false);
    }
  }, [downloadPart, voiceover, t.downloadAll]);

  const partMeta = useMemo(() => {
    const map = new Map<number, ScriptPart>();
    script?.structure.forEach((part) => map.set(part.part, part));
    return map;
  }, [script]);

  if (generating) {
    return <AudioLoader title={t.generating} desc={t.generatingDesc} parts={script?.structure.length ?? 0} />;
  }

  // ── Result: generated voiceover ──
  if (voiceover && voiceover.parts?.length > 0) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-4xl space-y-6"
      >
        <StepHeader
          kicker={`${t.step7} · ${t.generated}`}
          step="07"
          color={CYAN}
          title={script?.title ?? t.studioTitle}
          desc={`${voiceover.totalParts ?? voiceover.parts.length} ${t.partsCount} · ${formatSize(voiceover.totalSize ?? 0)}${voiceover.generatedAt ? ` · ${formatStamp(voiceover.generatedAt)}` : ''}`}
          actions={
            <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
              <motion.button
                onClick={downloadAll}
                whileTap={{ scale: 0.95 }}
                className="btn btn-secondary btn-sm"
                disabled={downloading}
              >
                {downloading ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                {t.downloadAll}
              </motion.button>
              <button onClick={() => setVoiceover(null)} className="btn btn-ghost btn-sm">
                ← {t.newVoiceover}
              </button>
            </div>
          }
        />

        {voiceover.sceneProjectId !== (useSceneScript ? sceneProjectId : undefined) && (
          <p className="rounded-lg border border-amber-500/30 p-3 text-sm text-amber-200">Bu ovoz boshqa manbaga tegishli. Yangi ovoz kerak bo‘lsa avval «Yangi ovoz»ni bosing; mavjud ovozni yo‘qotmaslik uchun yuklab oling.</p>
        )}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08 }}
          className="card card-gradient-border"
        >
          <div className="flex items-center justify-between gap-4">
            <p className="section-eyebrow mb-0">{t.generated}</p>
            <Equalizer bars={9} color={CYAN} height={18} />
          </div>

          <div className="mt-4 grid grid-cols-2 gap-4 text-center sm:grid-cols-4">
            {[
              { value: String(voiceover.totalParts ?? voiceover.parts.length), label: t.statParts },
              { value: formatSize(voiceover.totalSize ?? 0), label: t.statSize },
              { value: (voiceover.language ?? '').toUpperCase() || '—', label: t.statLanguage },
              { value: voiceover.generatedAt ? formatStamp(voiceover.generatedAt) : '—', label: t.statGeneratedAt },
            ].map((stat) => (
              <div key={stat.label}>
                <p className="tabular text-[18px] font-[800] text-white">{stat.value}</p>
                <p className="stat-label">{stat.label}</p>
              </div>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap gap-2 border-t border-white/[0.05] pt-4">
            <span className="badge badge-purple text-[10px]">
              <Mic size={11} /> {voiceover.parts[0]?.voice ?? settings.voice}
            </span>
            <span className="badge badge-info text-[10px]">mp3 · 44.1 kHz</span>
            <span className="badge badge-neutral text-[10px]">
              {t.settingsSummary}: {signed(settings.rate, '%')} · {signed(settings.pitch, 'Hz')} · {signed(settings.volume, '%')}
            </span>
          </div>
        </motion.div>

        <div className="space-y-3">
          <p className="section-eyebrow">{t.partsTitle}</p>
          {voiceover.parts.map((part, index) => {
            const meta = partMeta.get(part.part);
            const label = meta ? (partLabels[meta.type] ?? `${t.partLabel} ${part.part}`) : `${t.partLabel} ${part.part}`;
            const isPlaying = playingPart === part.part;
            const isOpen = expanded === part.part;
            const sizeLabel = part.size != null ? formatSize(part.size) : '—';

            return (
              <motion.div
                key={part.part}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.12 + index * 0.04, ease: EASE }}
                className="card"
                style={isPlaying ? { borderColor: `${CYAN}3d` } : undefined}
              >
                <div className="flex flex-wrap items-center gap-3">
                  <span
                    className="step-num"
                    style={{ background: `${CYAN}1f`, color: CYAN, border: `1px solid ${CYAN}38` }}
                  >
                    {String(part.part).padStart(2, '0')}
                  </span>

                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-white">{label}</p>
                    <p className="font-mono text-[11px] text-[var(--text-muted)]">
                      {meta?.timecode ? `${meta.timecode} · ` : ''}
                      {sizeLabel}
                      {part.chunks ? ` · ${part.chunks} ${t.chunks}` : ''}
                    </p>
                  </div>

                  {isPlaying && <Equalizer bars={6} color={CYAN} height={16} />}

                  <div className="ml-auto flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setExpanded(isOpen ? null : part.part)}
                      aria-label={isOpen ? 'Yopish' : 'Matnni ko\'rish'}
                      aria-expanded={isOpen}
                      className="btn btn-ghost btn-sm"
                    >
                      <ChevronDown size={14} className={`transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
                    </button>
                    <button type="button" onClick={() => downloadPart(part)} className="btn btn-secondary btn-sm">
                      <Download size={14} /> {t.download}
                    </button>
                  </div>
                </div>

                <audio
                  controls
                  preload="none"
                  src={audioFileUrl(part.audioUrl)}
                  onPlay={(e) => {
                    e.currentTarget.playbackRate = Math.max(0.5, Math.min(2.0, 1 + settings.rate / 100));
                    e.currentTarget.volume = Math.max(0.1, Math.min(1.0, 1 + settings.volume / 100));
                    setPlayingPart(part.part);
                  }}
                  onPause={() => setPlayingPart(null)}
                  onEnded={() => setPlayingPart(null)}
                  className="mt-3 h-10 w-full"
                  style={{ colorScheme: 'dark', borderRadius: 10 }}
                />

                <p
                  className={`mt-3 whitespace-pre-wrap text-[13px] leading-[1.7] text-[var(--text-secondary)] ${
                    isOpen ? '' : 'line-clamp-2'
                  }`}
                >
                  {part.text}
                </p>

                <AnimatePresence>
                  {isOpen && meta && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.25, ease: EASE }}
                      className="overflow-hidden"
                    >
                      <div className="mt-3 grid grid-cols-1 gap-3 border-t border-white/[0.05] pt-3 sm:grid-cols-3">
                        {[
                          { label: uz.script.visual, value: meta.visual },
                          { label: uz.script.audio, value: meta.audio },
                          { label: uz.script.toneLabel, value: meta.tone },
                        ].map((item) => (
                          <div key={item.label} className="rounded-xl bg-white/[0.02] p-3">
                            <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--text-muted)]">
                              {item.label}
                            </p>
                            <p className="text-[13px] leading-[1.5] text-[var(--text-secondary)]">{item.value}</p>
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            );
          })}
        </div>

        <NextStepCard
          color={ACCENTS.violet}
          icon={<Camera size={19} />}
          title={`${t.nextStep} 🎙️`}
          desc={t.nextStepDesc}
          cta={t.visualStudio}
          href="/dashboard/image"
          delay={0.35}
        />
      </motion.div>
    );
  }

  // ── No script yet ──
  if (!script) {
    return (
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="max-w-3xl space-y-6">
        <StepHeader
          kicker={`${t.step7} · ${t.studio}`}
          step="07"
          color={CYAN}
          title={t.studioTitle}
          desc={t.selectDesc}
        />
        <div className="card py-16 text-center">
          <div className="mb-4 text-4xl">🎙️</div>
          <p className="mb-4 text-[14px] text-[var(--text-secondary)]">{t.noScript}</p>
          <Link href="/dashboard/script" className="btn btn-primary">
            📝 {t.goScript}
          </Link>
        </div>
      </motion.div>
    );
  }

  // ── Setup: voice + prosody ──
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="max-w-5xl space-y-6">
      <StepHeader
        kicker={`${t.step7} · ${t.studio}`}
        step="07"
        color={CYAN}
        title={t.studioTitle}
        desc={t.selectDesc}
      />

      {sceneScript && (
        <div className="card flex flex-wrap items-center gap-3 text-sm">
          <span>Ovoz manbasi:</span>
          {pipelineScript && <button type="button" className="btn btn-secondary btn-sm" onClick={() => setUseSceneScript(false)}>Ssenariy {useSceneScript || !pipelineScript ? '' : '✓'}</button>}
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setUseSceneScript(true)}>Sahnalar uchun ovoz {useSceneScript || !pipelineScript ? '✓' : ''}</button>
          <span className="text-[var(--text-muted)]">Montaj uchun sahna matnlari o‘qiladi.</span>
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-500/15 bg-red-500/[0.06] px-4 py-3 text-[13px] text-red-300">
          {error}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-5 lg:items-start">
        {/* Voice library */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.06 }}
          className="card lg:col-span-3"
        >
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <p className="section-eyebrow mb-0">{t.voiceLibrary}</p>
              <p className="mt-1 text-[12px] text-[var(--text-tertiary)]">{t.voiceLibraryDesc}</p>
            </div>
            <span className="badge badge-neutral text-[10px]">{voices.length} {t.voicesCount}</span>
          </div>

          <div className="mb-5 grid grid-cols-2 sm:grid-cols-4 gap-2">
            {LANGUAGE_TABS.map(({ code, label, flag }) => {
              const active = settings.language === code;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => switchLanguage(code)}
                  aria-pressed={active}
                  className="btn btn-sm justify-center"
                  style={
                    active
                      ? { background: `${CYAN}14`, border: `1px solid ${CYAN}55`, color: '#fff' }
                      : { background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', color: 'var(--text-secondary)' }
                  }
                >
                  <span aria-hidden="true">{flag}</span>
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </div>

          {loadingLanguages ? (
            <div className="space-y-3">
              {[0, 1, 2].map((row) => (
                <div key={row} className="skeleton h-[74px] w-full" />
              ))}
              <p className="text-center text-[12px] text-[var(--text-muted)]">{t.loadingVoices}</p>
            </div>
          ) : voices.length === 0 ? (
            <p className="py-8 text-center text-[13px] text-[var(--text-muted)]">{t.voicesEmpty}</p>
          ) : (
            <div className="space-y-3">
              {voices.map((voice, index) => {
                const active = settings.voice === voice.id;
                const isLoadingPreview = previewLoading === voice.id;
                const isPlaying = playingVoice === voice.id;

                return (
                  <motion.div
                    key={voice.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.08 + index * 0.05 }}
                    className="rounded-2xl border p-4 transition-all"
                    style={
                      active
                        ? { borderColor: `${CYAN}55`, background: `${CYAN}0d` }
                        : { borderColor: 'rgba(255,255,255,0.06)', background: 'rgba(255,255,255,0.02)' }
                    }
                  >
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => updateSettings({ voice: voice.id, language: settings.language })}
                        aria-pressed={active}
                        className="group min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className="icon-chip"
                            style={{
                              width: 36,
                              height: 36,
                              background: `${CYAN}14`,
                              border: `1px solid ${CYAN}2e`,
                              color: CYAN,
                            }}
                          >
                            {active ? <Check size={16} /> : <Mic size={16} />}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-[14px] font-semibold text-white">{voice.name}</p>
                            <p className="truncate text-[11px] text-[var(--text-muted)]">{voice.description}</p>
                          </div>
                        </div>

                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                          <span className={`badge text-[10px] ${voice.gender === 'Female' ? 'badge-purple' : 'badge-info'}`}>
                            {voice.gender === 'Female' ? `♀ ${t.female}` : `♂ ${t.male}`}
                          </span>
                          {active && (
                            <span className="badge text-[10px]" style={{ background: `${CYAN}1a`, border: `1px solid ${CYAN}33`, color: CYAN }}>
                              ✓ {uz.dashboard.steps.audio}
                            </span>
                          )}
                          {active && isPlaying && <Equalizer bars={5} color={CYAN} height={12} />}
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => handlePreview(voice)}
                        aria-label={`${t.preview}: ${voice.name}`}
                        className="btn btn-secondary btn-sm shrink-0"
                      >
                        {isLoadingPreview ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : isPlaying ? (
                          <Pause size={14} />
                        ) : (
                          <Play size={14} />
                        )}
                        <span className="hidden sm:inline">
                          {isLoadingPreview ? t.previewLoading : isPlaying ? t.previewPlaying : t.preview}
                        </span>
                      </button>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}

          {/* Hidden shared <audio> element drives the voice previews */}
          <audio ref={previewRef} onEnded={() => setPlayingVoice(null)} className="hidden" />
          <p className="mt-4 text-[11px] text-[var(--text-muted)]">{t.demoNote}</p>
        </motion.div>

        {/* Voice settings */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.12 }}
          className="card space-y-5 lg:sticky lg:top-4 lg:col-span-2"
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="section-eyebrow mb-0">{t.settings}</p>
              <p className="mt-1 text-[12px] text-[var(--text-tertiary)]">{t.settingsDesc}</p>
            </div>
            <button type="button" onClick={resetSettings} className="btn btn-ghost btn-sm shrink-0" aria-label={t.reset}>
              <RotateCcw size={13} />
            </button>
          </div>

          <div className="space-y-4">
            {PROSODY_CONTROLS.map((control) => (
              <ProsodySlider
                key={control.key}
                id={`prosody-${control.key}`}
                label={control.label}
                icon={control.icon}
                unit={control.unit}
                value={settings[control.key]}
                onChange={(value) => updateSettings({ [control.key]: value } as Partial<VoiceSettings>)}
              />
            ))}
          </div>

          <div className="border-t border-white/[0.05] pt-4">
            <label
              htmlFor="preview-text"
              className="text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--text-muted)]"
            >
              {t.previewText}
            </label>
            <textarea
              id="preview-text"
              rows={3}
              maxLength={600}
              value={previewText}
              onChange={(event) => setPreviewText(event.target.value)}
              placeholder={t.previewTextPlaceholder}
              className="input mt-2 text-[13px]"
            />
            <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">{t.previewTextHint}</p>
          </div>
        </motion.div>
      </div>

      {/* Script summary + generate */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.18 }}
        className="card card-gradient-border"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="section-eyebrow mb-1">{t.scriptReady}</p>
            <h4 className="truncate text-[15px] font-semibold text-white">{script.title}</h4>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <span className="badge badge-neutral text-[10px]">{script.structure.length} {t.partsCount}</span>
              <span className="badge badge-neutral text-[10px]">{script.metadata.wordCount} {t.wordsCount}</span>
              <span className="badge badge-neutral text-[10px]">{t.duration}: {script.metadata.totalDuration}</span>
              <span
                className="badge text-[10px]"
                style={{ background: `${CYAN}14`, border: `1px solid ${CYAN}33`, color: CYAN }}
              >
                🎙️ {selectedVoice?.name ?? settings.voice}
              </span>
              <span className="badge badge-neutral text-[10px] uppercase">{settings.language}</span>
            </div>
          </div>

          <motion.button
            onClick={handleGenerate}
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.98 }}
            className="btn btn-primary min-h-[48px] w-full sm:w-auto"
          >
            <AudioLines size={17} /> {t.generate}
          </motion.button>
        </div>
        <p className="mt-3 text-[11px] text-[var(--text-muted)]">{t.generatingDesc}</p>
      </motion.div>
    </motion.div>
  );
}
