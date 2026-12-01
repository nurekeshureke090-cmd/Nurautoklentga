'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Clapperboard,
  Check,
  ChevronDown,
  Copy,
  Download,
  ImageOff,
  Loader2,
  Maximize2,
  Video,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import { imageApi, imageFileUrl, researchApi, aiApi, jobsApi, waitForJob } from '@/lib/api';
import type { ImageGenerationResponse, ImagePart, ScriptPart } from '@/types';
import { usePipeline } from '@/context/PipelineContext';
import StepHeader from '@/components/dashboard/StepHeader';
import NextStepCard from '@/components/dashboard/NextStepCard';
import FlowExtensionCard from '@/components/dashboard/FlowExtensionCard';
import { ACCENTS } from '@/components/dashboard/accents';
import ImageLoader from '@/components/animations/ImageLoader';
import {
  runFlow,
  pingExtension,
  extensionVersion,
  cleanSceneDescription,
  DEFAULT_FLOW_HEADER,
  DEFAULT_FLOW_STYLE,
  DEFAULT_FLOW_BATCH_RULE,
  type FlowItem,
  type FlowProgress,
  type FlowMedia,
} from '@/lib/flow-extension';
import {
  HISTORY_EXPLAINER_SCENES_TEXT,
  buildScenesTextFromScript,
  parseScenesFromTemplateText,
  assembleFlowMasterPrompt,
} from '@/lib/flow-template-preset';
import { uz } from '@/lib/translations';

const t = uz.image;
const VIOLET = ACCENTS.violet;
const EASE = [0.22, 1, 0.36, 1] as [number, number, number, number];

/** Veo video qilib yaratiladigan boshlang'ich kadrlar soni */
const VEO_LEAD_COUNT = 3;
/** Serverga bir marta yuboriladigan media soni */
const UPLOAD_BATCH = 8;

const partLabels: Record<string, string> = {
  intro: uz.script.parts.intro,
  story_1: uz.script.parts.story_1,
  story_2: uz.script.parts.story_2,
  story_3: uz.script.parts.story_3,
  conclusion: uz.script.parts.conclusion,
  outro: uz.script.parts.outro,
};

function buildPrompt(visual: string, num = 1): string {
  const clean = cleanSceneDescription(visual) || visual;
  return `#${String(num).padStart(2, '0')} ${clean}`;
}

function extensionFor(src: string): string {
  const match = /^data:image\/([a-z0-9+.-]+)[;,]/i.exec(src);
  if (match) {
    const type = match[1]!.toLowerCase();
    if (type === 'svg+xml') return 'svg';
    if (type === 'jpeg') return 'jpg';
    return type;
  }
  const pathMatch = /\.([a-z0-9]+)(?:\?|#|$)/i.exec(src);
  return pathMatch ? pathMatch[1]!.toLowerCase() : 'png';
}

function shotsOf(part: ImagePart): string[] {
  if (part.shots?.length) return part.shots;
  return part.imageUrl ? [part.imageUrl] : [];
}

const SHOT_DENSITY_OPTIONS = [0, 6, 12, 20];

type GenMode = 'flow' | 'server';
type ExtStatus = 'checking' | 'ready' | 'missing';

export default function ImageStudioPage() {
  const {
    script,
    image,
    setImage,
    research: pipelineResearch,
    analysis: pipelineAnalysis,
    selectedIdea,
  } = usePipeline();

  const [generating, setGenerating] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState<number | null>(null);
  const [shotsPerPart, setShotsPerPart] = useState(0);
  const [activeShot, setActiveShot] = useState<Record<number, number>>({});
  const [copiedPart, setCopiedPart] = useState<number | null>(null);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [brokenIds, setBrokenIds] = useState<Set<number>>(new Set());

  const [genMode, setGenMode] = useState<GenMode>('flow');
  const [extStatus, setExtStatus] = useState<ExtStatus>('checking');
  const [extVersion, setExtVersion] = useState<string | null>(null);
  const [flowProgress, setFlowProgress] = useState<FlowProgress | null>(null);
  const [enableVeo, setEnableVeo] = useState(false);

  // ── Flow Master Shablon (#01..#NN + Har 6 ta rasmda "continue") ──
  const [templateHeader, setTemplateHeader] = useState(DEFAULT_FLOW_HEADER);
  const [templateStyle, setTemplateStyle] = useState(DEFAULT_FLOW_STYLE);
  const [templateBatchRule, setTemplateBatchRule] = useState(DEFAULT_FLOW_BATCH_RULE);
  const [scenesText, setScenesText] = useState(() => buildScenesTextFromScript(script, 0));
  const [useCustomScenes, setUseCustomScenes] = useState(!script);
  const [showFullPreview, setShowFullPreview] = useState(false);

  useEffect(() => {
    if (script && !useCustomScenes) {
      setScenesText(buildScenesTextFromScript(script, shotsPerPart));
    }
  }, [script, shotsPerPart, useCustomScenes]);

  // Sahna rejasidan "Flow'ga o'tish" bosilganda kadrlarni avtomatik yuklash
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('flow') !== '1') return;
    let frames = '';
    let count = '';
    let style = '';
    try {
      frames = sessionStorage.getItem('nurauto_flow_frames') ?? '';
      count = sessionStorage.getItem('nurauto_flow_frame_count') ?? '';
      style = sessionStorage.getItem('nurauto_flow_style') ?? '';
    } catch {}
    if (!frames) return;
    setScenesText(frames);
    setUseCustomScenes(true);
    if (style) setTemplateStyle(style);
    setShowFullPreview(true);
    window.history.replaceState({}, '', '/dashboard/image');
    toast.success(`Sahna rejasidan ${count || 'kadrlar'} rasm yuklandi — "Barchasini yaratish" bosing`, { duration: 6000 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const parsedScenes = useMemo(() => parseScenesFromTemplateText(scenesText), [scenesText]);

  const assembledMasterPrompt = useMemo(
    () =>
      assembleFlowMasterPrompt({
        header: templateHeader,
        style: templateStyle,
        batchRule: templateBatchRule,
        scenesText,
      }),
    [templateHeader, templateStyle, templateBatchRule, scenesText]
  );

  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelRef = useRef<(() => void) | null>(null);

  // ── Kengaytmani tekshirish ──
  const checkExtension = useCallback(async () => {
    setExtStatus('checking');
    const alive = await pingExtension();
    setExtStatus(alive ? 'ready' : 'missing');
    setExtVersion(extensionVersion());
  }, []);

  useEffect(() => {
    checkExtension();
  }, [checkExtension]);

  const partMeta = useMemo(() => {
    const map = new Map<number, ScriptPart>();
    script?.structure.forEach((part) => map.set(part.part, part));
    return map;
  }, [script]);

  const estimatedShots = useMemo(() => {
    if (!script) return 0;
    return script.structure.reduce((sum, part) => {
      if (shotsPerPart > 0) return sum + shotsPerPart;
      const seconds = part.durationSeconds ?? 30;
      return sum + Math.min(Math.max(Math.ceil(seconds / 6), 2), 24);
    }, 0);
  }, [script, shotsPerPart]);

  const labelFor = useCallback(
    (part: number, meta?: ScriptPart) =>
      (meta && partLabels[meta.type]) || `${t.partLabel} ${String(part).padStart(2, '0')}`,
    []
  );

  /** Ensure research + analysis are available */
  const ensureContext = useCallback(async () => {
    let research = pipelineResearch;
    let analysis = pipelineAnalysis?.analysis;

    if (!research) {
      toast.loading("Tadqiqot ma'lumotlari olinmoqda...", { id: 'image-research' });
      research = await researchApi.analyzeNiche(selectedIdea?.contentGapUsed || 'horror');
      toast.success('Tadqiqot tayyor', { id: 'image-research' });
    }
    if (!analysis) {
      toast.loading('AI tahlil bajarilmoqda...', { id: 'image-ai' });
      analysis = (await aiApi.analyze(research)).analysis;
      toast.success('Tahlil tayyor', { id: 'image-ai' });
    }

    return { research, analysis };
  }, [pipelineResearch, pipelineAnalysis, selectedIdea]);

  // ── Kengaytmasiz to'g'ridan-to'g'ri 16:9 AI kadrlar yaratish (/api/image-gen) ──
  const handleDirectAiGenerate = useCallback(async () => {
    if (!script) { setError(t.noScript); return; }

    setGenerating(true);
    setError('');
    const totalParts = script.structure.length;
    const shotsCount = shotsPerPart > 0 ? Math.min(shotsPerPart, 3) : 2;
    const totalShots = totalParts * shotsCount;

    setFlowProgress({
      phase: 'generating',
      current: 0,
      total: totalShots,
      batchSize: shotsCount,
      message: `16:9 kadrlar yaratilmoqda (0/${totalShots})...`,
    });
    toast.loading(`16:9 kadrlar yaratilmoqda (0/${totalShots})...`, { id: 'image-gen' });

    try {
      const imageParts: ImagePart[] = [];
      let doneShots = 0;

      for (const part of script.structure) {
        const basePrompt = buildPrompt(part.visual || part.content.slice(0, 120));
        const partShots: string[] = [];
        const partPrompts: string[] = [];

        for (let s = 0; s < shotsCount; s++) {
          const angleHint =
            s === 0
              ? 'wide establishing cinematic shot'
              : s === 1
                ? 'dramatic close-up detail shot, shallow depth of field'
                : 'low angle suspenseful perspective';
          const shotPrompt = `${basePrompt}, ${angleHint}`;
          partPrompts.push(shotPrompt);

          const res = await fetch('/api/image-gen', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              prompt: shotPrompt,
              seed: part.part * 1000 + s * 137 + Date.now() % 1000,
            }),
          });
          const json = await res.json().catch(() => null);
          if (res.ok && json?.success && json?.data?.imageUrl) {
            partShots.push(json.data.imageUrl);
          }

          doneShots += 1;
          setFlowProgress({
            phase: 'generating',
            current: doneShots,
            total: totalShots,
            batchSize: shotsCount,
            message: `Kadr yaratildi (${doneShots}/${totalShots})`,
          });
          toast.loading(`Kadr yaratilmoqda (${doneShots}/${totalShots})...`, { id: 'image-gen' });
        }

        if (partShots.length > 0) {
          imageParts.push({
            ...part,
            imagePrompt: partPrompts[0] ?? basePrompt,
            imageUrl: partShots[0],
            shots: partShots,
            shotPrompts: partPrompts,
          });
        }
      }

      if (imageParts.length === 0) {
        throw new Error('Kadrlar yaratilmadi, qayta urinib ko\'ring');
      }

      const finalCount = imageParts.reduce((sum, p) => sum + (p.shots?.length ?? 0), 0);
      setImage({ images: imageParts, totalImages: finalCount });
      setActiveShot({});
      toast.success(`${imageParts.length} ${t.partsCount} · ${finalCount} ${t.shotsCount}`, { id: 'image-gen' });
    } catch (err) {
      const message = err instanceof Error ? err.message : uz.errors.imageFailed;
      setError(message);
      toast.error(message, { id: 'image-gen' });
    } finally {
      setGenerating(false);
      setFlowProgress(null);
    }
  }, [script, shotsPerPart, setImage]);

  // ── Flow (kengaytma) yoki Avtomatik AI orqali generatsiya ──
  const handleFlowGenerate = useCallback(async () => {
    const alive = await pingExtension(1200);
    if (!alive) {
      setExtStatus('missing');
      if (script) {
        await handleDirectAiGenerate();
      } else {
        setError('Tampermonkey skriptini yangilang yoki Flow oynasini oching.');
      }
      return;
    }
    setExtStatus('ready');

    setGenerating(true);
    setError('');
    setFlowProgress(null);

    try {
      let items: FlowItem[] = [];
      let finalMasterPrompt = assembledMasterPrompt;

      if (useCustomScenes || !script) {
        const scenes = parseScenesFromTemplateText(scenesText);
        if (scenes.length === 0) {
          throw new Error('#01, #02 formatdagi sahnalar topilmadi');
        }
        items = scenes.map((sc, idx) => ({
          id: `${Math.floor(idx / 6) + 1}-${idx % 6}`,
          prompt: sc.fullLine,
          mode: enableVeo && idx < VEO_LEAD_COUNT ? 'video' : 'image',
        }));
      } else {
        const { research, analysis } = await ensureContext();

        toast.loading('Prompt rejasi olinmoqda...', { id: 'image-gen' });
        const { prompts } = await imageApi.getPrompts(
          script,
          research,
          analysis,
          shotsPerPart > 0 ? shotsPerPart : undefined
        );

        if (prompts.length === 0) {
          throw new Error("Promptlar bo'sh — skriptni tekshiring");
        }

        items = prompts.map((p, idx) => {
          const num = String(idx + 1).padStart(2, '0');
          const clean = cleanSceneDescription(p.prompt) || p.prompt;
          return {
            id: `${p.partNumber}-${p.shotIndex}`,
            prompt: `#${num} ${clean}`,
            mode: enableVeo && idx < VEO_LEAD_COUNT ? 'video' : 'image',
          };
        });

        finalMasterPrompt = assembleFlowMasterPrompt({
          header: templateHeader,
          style: templateStyle,
          batchRule: templateBatchRule,
          scenesText: items.map((it) => it.prompt).join('\n\n'),
        });
      }

      const promptById = new Map(items.map((it) => [it.id, it.prompt]));

      // Natijalarni oqim tarzida yig'ib, to'planganini serverga yuklaymiz
      const pendingImages: FlowMedia[] = [];
      const pendingVideos: FlowMedia[] = [];
      const uploadedImages: Array<{ partNumber: number; shotIndex: number; url: string }> = [];
      const uploadedVideos: Array<{ partNumber: number; shotIndex: number; url: string }> = [];

      const parseId = (id: string) => {
        const [p, s] = id.split('-').map(Number);
        return { partNumber: p!, shotIndex: s! };
      };

      const flushImages = async (force = false) => {
        while (pendingImages.length >= (force ? 1 : UPLOAD_BATCH)) {
          const batch = pendingImages.splice(0, UPLOAD_BATCH);
          const res = await imageApi.uploadImages(
            batch.map((m) => ({ ...parseId(m.id), mimeType: m.mimeType, data: m.base64 }))
          );
          uploadedImages.push(...res.uploaded);
        }
      };

      const flushVideos = async (force = false) => {
        while (pendingVideos.length >= (force ? 1 : 2)) {
          const batch = pendingVideos.splice(0, 2);
          const res = await imageApi.uploadVideos(
            batch.map((m) => ({ ...parseId(m.id), data: m.base64 }))
          );
          uploadedVideos.push(...res.uploaded);
        }
      };

      // Yuklashlar ketma-ket bajarilsin: onMedia bir vaqtda bir necha marta
      // chaqirilishi mumkin, navbatsiz bo'lsa bitta rasm ikki marta ketardi.
      let uploadChain: Promise<void> = Promise.resolve();
      const queueFlush = () => {
        uploadChain = uploadChain
          .then(() => flushVideos())
          .then(() => flushImages())
          .catch(() => {
            // bitta bo'lak yuklanmadi — qolganini to'xtatmaymiz
          });
      };

      const { promise, cancel } = runFlow(items, {
        masterPrompt: finalMasterPrompt,
        onProgress: (p) => {
          setFlowProgress(p);
          if (p.message) toast.loading(p.message, { id: 'image-gen' });
        },
        onMedia: (m) => {
          if (m.isVideo) pendingVideos.push(m);
          else pendingImages.push(m);
          // Tayyor bo'lgani darhol serverga ketadi: uzoq generatsiya
          // o'rtasida xato chiqsa ham qilingan ish yo'qolmaydi.
          queueFlush();
        },
      });

      cancelRef.current = cancel;

      // Xato bo'lsa ham qo'lda bor narsani saqlab qolamiz
      let flowErrors: Array<{ id: string; error: string }> = [];
      let flowFailure: string | null = null;

      try {
        const result = await promise;
        flowErrors = result.errors;
      } catch (err) {
        flowFailure = err instanceof Error ? err.message : 'Flow uzildi';
      } finally {
        cancelRef.current = null;
      }

      setFlowProgress({
        phase: 'uploading',
        current: uploadedImages.length,
        total: uploadedImages.length + pendingImages.length,
        batchSize: UPLOAD_BATCH,
        message: 'Natijalar serverga yuklanmoqda...',
      });
      toast.loading('Natijalar serverga yuklanmoqda...', { id: 'image-gen' });

      await uploadChain;
      await flushVideos(true);
      await flushImages(true);

      if (uploadedImages.length === 0 && uploadedVideos.length === 0) {
        const first = flowFailure ?? flowErrors[0]?.error;
        throw new Error(
          first
            ? `Hech narsa yaratilmadi: ${first}`
            : 'Hech narsa yaratilmadi — Flow oynasini tekshiring'
        );
      }

      // ── ImagePart[] ni qurish ──
      const shotsByPart = new Map<number, string[]>();

      for (const v of uploadedVideos) {
        const shots = shotsByPart.get(v.partNumber) ?? [];
        shots[v.shotIndex] = v.url;
        shotsByPart.set(v.partNumber, shots);
      }
      for (const img of uploadedImages) {
        const shots = shotsByPart.get(img.partNumber) ?? [];
        shots[img.shotIndex] = img.url;
        shotsByPart.set(img.partNumber, shots);
      }

      const imageParts: ImagePart[] = [];
      const partNumbers = script
        ? script.structure.map((p) => p.part)
        : Array.from(shotsByPart.keys()).sort((a, b) => a - b);

      for (const partNum of partNumbers) {
        const shots = (shotsByPart.get(partNum) ?? []).filter(Boolean);
        if (shots.length === 0) continue;

        const partPrompts = items
          .filter((it) => parseId(it.id).partNumber === partNum)
          .map((it) => promptById.get(it.id) ?? '');

        const existingPart = script?.structure.find((p) => p.part === partNum);

        imageParts.push({
          part: partNum,
          type: existingPart?.type ?? 'story_1',
          timecode: existingPart?.timecode ?? `0${partNum - 1}:00 - 0${partNum}:00`,
          durationSeconds: existingPart?.durationSeconds ?? 30,
          content: existingPart?.content ?? (partPrompts[0] ?? ''),
          visual: existingPart?.visual ?? (partPrompts[0] ?? ''),
          audio: existingPart?.audio ?? (partPrompts[0] ?? ''),
          tone: existingPart?.tone ?? 'informative',
          imagePrompt: partPrompts[0] ?? '',
          imageUrl: shots[0],
          shots,
          shotPrompts: partPrompts,
        });
      }

      const totalShots = imageParts.reduce((sum, p) => sum + (p.shots?.length ?? 0), 0);

      setImage({ images: imageParts, totalImages: totalShots });
      setActiveShot({});

      const failed = flowErrors.length;
      const summary =
        `${imageParts.length} ${t.partsCount} · ${totalShots} ${t.shotsCount}` +
        (uploadedVideos.length > 0 ? ` · ${uploadedVideos.length} Veo video` : '') +
        (failed > 0 ? ` · ${failed} xato` : '');

      if (flowFailure) {
        // Generatsiya yarmida uzildi, lekin tayyor bo'lganlari saqlandi
        setError(
          `Generatsiya tugamadi (${flowFailure}). ${totalShots} kadr saqlandi — ` +
          'qolganini qayta generatsiya qilishingiz mumkin.'
        );
        toast.success(`${summary} · qisman`, { id: 'image-gen' });
      } else {
        toast.success(summary, { id: 'image-gen' });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : uz.errors.imageFailed;
      setError(message);
      toast.error(message, { id: 'image-gen' });
    } finally {
      cancelRef.current = null;
      setGenerating(false);
      setFlowProgress(null);
    }
  }, [
    script,
    useCustomScenes,
    scenesText,
    assembledMasterPrompt,
    templateHeader,
    templateStyle,
    templateBatchRule,
    ensureContext,
    setImage,
    shotsPerPart,
    enableVeo,
    handleDirectAiGenerate,
  ]);

  // ── Server AI (to'g'ridan-to'g'ri 16:9 kadrlar) ──
  const handleServerGenerate = useCallback(async () => {
    await handleDirectAiGenerate();
  }, [handleDirectAiGenerate]);

  const handleGenerate = useCallback(() => {
    if (genMode === 'flow') handleFlowGenerate();
    else handleServerGenerate();
  }, [genMode, handleFlowGenerate, handleServerGenerate]);

  // ── Downloads ──
  const downloadShot = useCallback((part: ImagePart, shotIndex: number) => {
    const shots = shotsOf(part);
    const raw = shots[shotIndex] ?? shots[0];
    if (!raw) return;
    const src = imageFileUrl(raw);
    if (!src) return;
    const link = document.createElement('a');
    link.href = src;
    link.download = `nurauto-kadr-${String(part.part).padStart(2, '0')}-${shotIndex + 1}.${extensionFor(src)}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }, []);

  const downloadAll = useCallback(async () => {
    if (!image) return;
    setDownloading(true);
    try {
      for (const part of image.images) {
        const shots = shotsOf(part);
        for (let shot = 0; shot < shots.length; shot += 1) {
          downloadShot(part, shot);
          await new Promise((resolve) => setTimeout(resolve, 400));
        }
      }
      toast.success(t.allDownloaded);
    } finally {
      setDownloading(false);
    }
  }, [image, downloadShot]);

  const copyPrompt = useCallback(async (part: ImagePart) => {
    try {
      await navigator.clipboard.writeText(part.imagePrompt);
      setCopiedPart(part.part);
      toast.success(t.promptCopied);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopiedPart(null), 2000);
    } catch {
      toast.error(uz.errors.unknown);
    }
  }, []);

  useEffect(() => () => {
    if (copyTimer.current) clearTimeout(copyTimer.current);
  }, []);

  // ── Lightbox ──
  const totalImages = image?.images.length ?? 0;

  const stepLightbox = useCallback(
    (delta: number) => {
      setLightbox((current) => {
        if (current === null || totalImages === 0) return current;
        return (current + delta + totalImages) % totalImages;
      });
    },
    [totalImages]
  );

  useEffect(() => {
    if (lightbox === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setLightbox(null);
      if (event.key === 'ArrowRight') stepLightbox(1);
      if (event.key === 'ArrowLeft') stepLightbox(-1);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [lightbox, stepLightbox]);

  // ── Generatsiya holati ──
  if (generating) {
    const pct = flowProgress && flowProgress.total > 0
      ? Math.min(100, (flowProgress.current / flowProgress.total) * 100)
      : 0;

    return (
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="max-w-3xl space-y-6">
        <ImageLoader
          title={genMode === 'flow' ? 'Flow generatsiya qilmoqda' : t.generating}
          desc={flowProgress?.message || t.generatingDesc}
          parts={script?.structure.length ?? 0}
        />

        {flowProgress && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="card">
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="text-[12px] text-[var(--text-secondary)]">
                {flowProgress.phase === 'preparing' && 'Flow ochilmoqda'}
                {flowProgress.phase === 'generating' && 'Kadrlar yaratilmoqda'}
                {flowProgress.phase === 'uploading' && 'Serverga yuklanmoqda'}
                {flowProgress.phase === 'done' && 'Tayyor'}
              </span>
              <span className="badge badge-neutral shrink-0 text-[10px]">
                Batch: {flowProgress.batchSize}
              </span>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.06]">
              <motion.div
                className="h-full rounded-full"
                style={{ background: `linear-gradient(90deg, ${VIOLET}, #a78bfa)` }}
                initial={{ width: 0 }}
                animate={{ width: `${pct}%` }}
                transition={{ duration: 0.3 }}
              />
            </div>

            <div className="mt-2 flex items-center justify-between gap-3">
              <p className="text-[11px] text-[var(--text-muted)]">
                {flowProgress.current}/{flowProgress.total} · {flowProgress.message}
              </p>
              {cancelRef.current && (
                <button
                  type="button"
                  onClick={() => cancelRef.current?.()}
                  className="btn btn-ghost btn-sm shrink-0"
                >
                  To&apos;xtatish
                </button>
              )}
            </div>

            <p className="mt-3 border-t border-white/[0.05] pt-2.5 text-[11px] leading-[1.5] text-[var(--text-muted)]">
              Flow oynasini yopmang — generatsiya shu oynada ketmoqda.
            </p>
          </motion.div>
        )}
      </motion.div>
    );
  }

  // ── Natija ──
  if (image) {
    const activeImage = lightbox !== null ? image.images[lightbox] : undefined;

    return (
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="max-w-4xl space-y-6">
        <StepHeader
          kicker={`${t.step8} · ${t.resultTitle}`}
          step="08"
          color={VIOLET}
          title={script?.title ?? t.studioTitle}
          desc={`${image.totalImages} ${t.imagesCount} · ${t.promptTemplate}`}
          actions={
            <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
              <motion.button onClick={downloadAll} whileTap={{ scale: 0.95 }} className="btn btn-secondary btn-sm" disabled={downloading}>
                {downloading ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                {t.downloadAll}
              </motion.button>
              <button onClick={() => setImage(null)} className="btn btn-ghost btn-sm">
                ← {t.newImages}
              </button>
            </div>
          }
        />

        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }} className="card card-gradient-border">
          <p className="section-eyebrow">{t.resultDesc}</p>
          <div className="mt-4 grid grid-cols-2 gap-4 text-center sm:grid-cols-4">
            {[
              { value: String(image.totalImages), label: t.shotsCount },
              { value: '16:9', label: 'Aspect' },
              { value: genMode === 'flow' ? 'Flow' : 'Gemini', label: 'Model' },
              { value: t.ready, label: t.statReady },
            ].map((stat) => (
              <div key={stat.label}>
                <p className="tabular text-[18px] font-[800] text-white">{stat.value}</p>
                <p className="stat-label">{stat.label}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 border-t border-white/[0.05] pt-3 text-[11px] text-[var(--text-muted)]">
            {t.zoomHint}
          </p>
        </motion.div>

        <div className="space-y-4">
          <p className="section-eyebrow">{t.partsTitle}</p>
          <div className="grid gap-5 sm:grid-cols-2">
            {image.images.map((part, index) => {
              const meta = partMeta.get(part.part);
              const shots = shotsOf(part);
              const shotIndex = Math.min(activeShot[part.part] ?? 0, Math.max(shots.length - 1, 0));
              const raw = shots[shotIndex];
              const src = imageFileUrl(raw);
              const isVideoShot = Boolean(raw?.includes('/storage/videos/'));
              const isOpen = expanded === part.part;
              const broken = brokenIds.has(part.part);

              return (
                <motion.div
                  key={part.part}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.12 + index * 0.05, ease: EASE }}
                  className="card overflow-hidden"
                >
                  <div className="mb-3 flex items-center gap-2.5">
                    <span className="step-num" style={{ background: `${VIOLET}1f`, color: VIOLET, border: `1px solid ${VIOLET}38` }}>
                      {String(part.part).padStart(2, '0')}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-semibold text-white">{labelFor(part.part, meta)}</p>
                      <p className="font-mono text-[11px] text-[var(--text-muted)]">{part.timecode}</p>
                    </div>
                    <span className="badge badge-neutral ml-auto shrink-0 text-[10px]">
                      {shots.length} {t.shotsCount}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => src && !isVideoShot && setLightbox(index)}
                    aria-label={`${t.zoom}: ${labelFor(part.part, meta)}`}
                    className="group relative block w-full overflow-hidden rounded-xl border border-white/[0.07] bg-white/[0.02]"
                  >
                    {!src ? (
                      <span className="grid aspect-video w-full place-items-center text-[var(--text-muted)]">
                        <span className="flex flex-col items-center gap-2 text-[12px]">
                          <ImageOff size={20} />
                          {uz.errors.imageFailed}
                        </span>
                      </span>
                    ) : isVideoShot ? (
                      <>
                        <video
                          src={src}
                          muted
                          loop
                          playsInline
                          preload="metadata"
                          onMouseEnter={(e) => e.currentTarget.play().catch(() => {})}
                          onMouseLeave={(e) => { e.currentTarget.pause(); e.currentTarget.currentTime = 0; }}
                          className="aspect-video w-full object-cover"
                        />
                        <span
                          className="absolute left-2 top-2 badge text-[10px]"
                          style={{ background: 'rgba(0,0,0,0.6)', border: `1px solid ${VIOLET}55`, color: '#fff' }}
                        >
                          <Video size={10} /> Veo
                        </span>
                      </>
                    ) : (
                      <>
                        <img
                          src={src}
                          alt={part.visual}
                          loading="lazy"
                          decoding="async"
                          onError={() => setBrokenIds((prev) => new Set(prev).add(part.part))}
                          className={broken ? 'hidden' : 'aspect-video w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]'}
                        />
                        {broken && (
                          <div className="grid aspect-video w-full place-items-center bg-white/[0.02]">
                            <ImageOff size={22} className="text-[var(--text-muted)]" />
                          </div>
                        )}
                        <span className="absolute inset-0 grid place-items-center bg-black/45 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                          <span className="badge badge-neutral text-[11px]">
                            <Maximize2 size={12} /> {t.zoom}
                          </span>
                        </span>
                      </>
                    )}
                  </button>

                  {shots.length > 1 && (
                    <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
                      {shots.map((shot, idx) => {
                        const thumbIsVideo = shot.includes('/storage/videos/');
                        return (
                          <button
                            key={shot}
                            type="button"
                            onClick={() => setActiveShot((prev) => ({ ...prev, [part.part]: idx }))}
                            aria-label={`${t.shotsCount} ${idx + 1}`}
                            aria-pressed={idx === shotIndex}
                            className="relative h-12 w-20 shrink-0 overflow-hidden rounded-lg border transition-all"
                            style={
                              idx === shotIndex
                                ? { borderColor: `${VIOLET}88`, boxShadow: `0 0 0 1px ${VIOLET}55` }
                                : { borderColor: 'rgba(255,255,255,0.08)', opacity: 0.72 }
                            }
                          >
                            {thumbIsVideo ? (
                              <video src={imageFileUrl(shot)} muted preload="metadata" className="h-full w-full object-cover" />
                            ) : (
                              <img src={imageFileUrl(shot)} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                            )}
                            <span className="absolute bottom-0 right-0 rounded-tl-md bg-black/70 px-1 font-mono text-[9px] text-white">
                              {thumbIsVideo ? '▶' : idx + 1}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <p className="mt-3 line-clamp-2 text-[13px] leading-[1.6] text-[var(--text-secondary)]">{part.visual}</p>

                  <div className="mt-3 flex items-center gap-2">
                    <button type="button" onClick={() => setExpanded(isOpen ? null : part.part)} aria-expanded={isOpen} className="btn btn-ghost btn-sm">
                      <ChevronDown size={14} className={`transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
                      {t.promptLabel}
                    </button>
                    <div className="ml-auto flex items-center gap-2">
                      <button type="button" onClick={() => copyPrompt(part)} aria-label={t.copyPrompt} className="btn btn-ghost btn-sm">
                        {copiedPart === part.part ? <Check size={14} /> : <Copy size={14} />}
                      </button>
                      <button type="button" onClick={() => downloadShot(part, shotIndex)} className="btn btn-secondary btn-sm">
                        <Download size={14} /> {t.download}
                      </button>
                    </div>
                  </div>

                  <AnimatePresence>
                    {isOpen && (
                      <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25, ease: EASE }} className="overflow-hidden">
                        <p className="mt-3 rounded-xl border border-white/[0.05] bg-white/[0.02] p-3 text-[12px] leading-[1.6] text-[var(--text-tertiary)]">{part.imagePrompt}</p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              );
            })}
          </div>
        </div>

        <NextStepCard
          color={ACCENTS.pink}
          icon={<Clapperboard size={19} />}
          title={t.nextStep}
          desc={t.nextStepDesc}
          cta={t.videoStudio}
          href="/dashboard/video"
          delay={0.35}
        />

        <AnimatePresence>
          {activeImage && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex flex-col bg-black/85 backdrop-blur-sm"
              role="dialog"
              aria-modal="true"
              aria-label={labelFor(activeImage.part, partMeta.get(activeImage.part))}
            >
              <div className="flex items-center gap-3 p-4 sm:p-6">
                <span className="step-num" style={{ background: `${VIOLET}1f`, color: VIOLET, border: `1px solid ${VIOLET}38` }}>
                  {String(activeImage.part).padStart(2, '0')}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-semibold text-white">{labelFor(activeImage.part, partMeta.get(activeImage.part))}</p>
                  <p className="truncate text-[12px] text-[var(--text-muted)]">{activeImage.timecode} · {lightbox! + 1}/{totalImages} {t.imageOf}</p>
                </div>
                <div className="ml-auto flex items-center gap-2">
                  <button type="button" onClick={() => downloadShot(activeImage, activeShot[activeImage.part] ?? 0)} className="btn btn-secondary btn-sm">
                    <Download size={14} /> <span className="hidden sm:inline">{t.download}</span>
                  </button>
                  <button type="button" onClick={() => setLightbox(null)} aria-label={t.close} className="btn btn-secondary btn-sm"><X size={15} /></button>
                </div>
              </div>

              <div className="flex flex-1 items-center justify-center gap-3 px-4 pb-4 sm:px-6">
                <button type="button" onClick={() => stepLightbox(-1)} aria-label={t.prev} className="btn btn-secondary shrink-0"><ArrowLeft size={16} /></button>
                <div className="flex min-w-0 flex-1 items-center justify-center">
                  <motion.img
                    key={activeImage.part}
                    initial={{ opacity: 0, scale: 0.985 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.25, ease: EASE }}
                    src={imageFileUrl(shotsOf(activeImage)[activeShot[activeImage.part] ?? 0] ?? activeImage.imageUrl)}
                    alt={activeImage.visual}
                    className="max-h-[70vh] w-auto max-w-full rounded-2xl border border-white/10 object-contain shadow-2xl"
                  />
                </div>
                <button type="button" onClick={() => stepLightbox(1)} aria-label={t.next} className="btn btn-secondary shrink-0"><ArrowRight size={16} /></button>
              </div>

              <p className="mx-auto max-w-3xl px-6 pb-6 text-center text-[12px] leading-[1.6] text-[var(--text-tertiary)]">{activeImage.visual}</p>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    );
  }

  // ── Sozlash ──
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="max-w-4xl space-y-6">
      <StepHeader kicker={`${t.step8} · ${t.studio}`} step="08" color={VIOLET} title={t.studioTitle} desc={t.studioDesc} />

      {!script && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/20 bg-amber-500/[0.06] px-4 py-3 text-[12px] text-amber-200">
          <span>
            Ssenariy tanlanmagan — quyidagi tayyor <b>#01..#90 Flow Master Shablon</b> orqali to&apos;g&apos;ridan-to&apos;g&apos;ri generatsiya qilishingiz yoki avval ssenariy yaratishingiz mumkin.
          </span>
          <Link href="/dashboard/script" className="btn btn-secondary btn-sm shrink-0">
            {t.goScript}
          </Link>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-500/15 bg-red-500/[0.06] px-4 py-3 text-[13px] text-red-300">{error}</div>
      )}

      {/* Generatsiya usuli */}
      <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.04 }} className="card">
        <div className="mb-4 flex items-center gap-2.5">
          <Zap size={16} style={{ color: VIOLET }} />
          <div>
            <p className="section-eyebrow mb-0">GENERATSIYA USULI</p>
            <p className="mt-1 text-[12px] text-[var(--text-tertiary)]">Kadrlar qanday yaratilishini tanlang</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setGenMode('flow')}
            aria-pressed={genMode === 'flow'}
            className="rounded-xl border p-4 text-left transition-all"
            style={genMode === 'flow' ? { borderColor: `${VIOLET}55`, background: `${VIOLET}0f` } : { borderColor: 'rgba(255,255,255,0.06)', background: 'rgba(255,255,255,0.02)' }}
          >
            <div className="mb-2 flex items-center gap-2">
              <Video size={16} style={{ color: VIOLET }} />
              <span className="text-[13px] font-semibold text-white">Google Flow (#01..#NN Shablon + Auto &quot;continue&quot;)</span>
              {genMode === 'flow' && <Check size={13} style={{ color: VIOLET }} className="ml-auto shrink-0" />}
            </div>
            <p className="text-[11px] leading-[1.5] text-[var(--text-tertiary)]">
              flow.google.com&apos;da barcha #01..#NN sahnalarni bitta shablonda yuboradi va har 6 ta rasmdan so&apos;ng avtomatik &quot;continue&quot; yozadi
            </p>
          </button>

          <button
            type="button"
            onClick={() => setGenMode('server')}
            aria-pressed={genMode === 'server'}
            className="rounded-xl border p-4 text-left transition-all"
            style={genMode === 'server' ? { borderColor: `${VIOLET}55`, background: `${VIOLET}0f` } : { borderColor: 'rgba(255,255,255,0.06)', background: 'rgba(255,255,255,0.02)' }}
          >
            <div className="mb-2 flex items-center gap-2">
              <Camera size={16} className="text-[var(--text-muted)]" />
              <span className="text-[13px] font-semibold text-white">Server Gemini</span>
              {genMode === 'server' && <Check size={13} style={{ color: VIOLET }} className="ml-auto shrink-0" />}
            </div>
            <p className="text-[11px] leading-[1.5] text-[var(--text-tertiary)]">
              Server kaliti bilan — faqat rasm, limit bor
            </p>
          </button>
        </div>

        {genMode === 'flow' && (
          <div className="mt-4 space-y-3">
            <FlowExtensionCard
              status={extStatus}
              version={extVersion}
              onRecheck={checkExtension}
              accent={VIOLET}
            />
          </div>
        )}
      </motion.div>

      {/* FLOW MASTER SHABLON (#01..#NN + Har 6 ta rasmda "continue") */}
      <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }} className="card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="section-eyebrow mb-0">FLOW MASTER SHABLON (HAR 6 TA RASMDA &quot;CONTINUE&quot;)</p>
            <p className="mt-1 text-[12px] text-[var(--text-tertiary)]">
              Flow&apos;ga aynan shu shablon bitta xabarda yuboriladi va har 6 ta rasm tayyor bo&apos;lgach avtomatik <code className="text-violet-300">continue</code> yoziladi
            </p>
          </div>
          <span className="badge text-[10px]" style={{ background: `${VIOLET}18`, border: `1px solid ${VIOLET}40`, color: VIOLET }}>
            {parsedScenes.length} ta sahna (#01..#{String(parsedScenes.length).padStart(2, '0')})
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          {script && (
            <button
              type="button"
              onClick={() => {
                setUseCustomScenes(false);
                setScenesText(buildScenesTextFromScript(script, shotsPerPart));
                toast.success('Ssenariydan #01..#NN sahnalar tuzildi');
              }}
              className="btn btn-secondary btn-sm"
            >
              <Wand2 size={13} /> Ssenariydan (#01–#NN) tuzish
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setUseCustomScenes(true);
              setTemplateHeader(DEFAULT_FLOW_HEADER);
              setTemplateStyle(DEFAULT_FLOW_STYLE);
              setTemplateBatchRule(DEFAULT_FLOW_BATCH_RULE);
              setScenesText(HISTORY_EXPLAINER_SCENES_TEXT);
              toast.success('Tarixiy Explainer (#01–#90) shabloni yuklandi');
            }}
            className="btn btn-secondary btn-sm"
          >
            📜 Tarixiy Explainer (#01–#90) namunasini yuklash
          </button>
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(assembledMasterPrompt);
                toast.success("To'liq Flow shabloni nusxalandi!");
              } catch {
                toast.error('Nusxalab bo‘lmadi');
              }
            }}
            className="btn btn-ghost btn-sm ml-auto"
          >
            <Copy size={13} /> To&apos;liq shablonni nusxalash
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              1. Kirish ko&apos;rsatmasi (Header)
            </label>
            <input
              type="text"
              value={templateHeader}
              onChange={(e) => setTemplateHeader(e.target.value)}
              className="w-full rounded-xl border border-white/[0.08] bg-black/30 px-3 py-2 text-[12px] text-white outline-none focus:border-violet-500/50"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              2. Barcha rasmlar uchun yagona STYLE (STYLE for EVERY image)
            </label>
            <textarea
              rows={3}
              value={templateStyle}
              onChange={(e) => setTemplateStyle(e.target.value)}
              className="w-full rounded-xl border border-white/[0.08] bg-black/30 p-3 text-[12px] leading-[1.55] text-white outline-none focus:border-violet-500/50"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              3. Tartib va 6 talik Batch qoidasi (6 ta rasmdan keyin &quot;continue&quot; kutish)
            </label>
            <input
              type="text"
              value={templateBatchRule}
              onChange={(e) => setTemplateBatchRule(e.target.value)}
              className="w-full rounded-xl border border-white/[0.08] bg-black/30 px-3 py-2 text-[12px] text-white outline-none focus:border-violet-500/50"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                4. Sahnalar ro&apos;yxati (#01, #02, #03 ...)
              </label>
              <span className="text-[11px] text-[var(--text-muted)]">
                Har bir qatorni <code className="text-violet-300">#01 Sahna tavsifi</code> ko&apos;rinishida yozing
              </span>
            </div>
            <textarea
              rows={10}
              value={scenesText}
              onChange={(e) => {
                setUseCustomScenes(true);
                setScenesText(e.target.value);
              }}
              className="w-full rounded-xl border border-white/[0.08] bg-black/30 p-3 font-mono text-[11.5px] leading-[1.6] text-white outline-none focus:border-violet-500/50"
            />
          </div>
        </div>

        <div className="pt-1">
          <button
            type="button"
            onClick={() => setShowFullPreview((v) => !v)}
            className="btn btn-ghost btn-sm"
          >
            <ChevronDown size={14} className={`transition-transform ${showFullPreview ? 'rotate-180' : ''}`} />
            Flow&apos;ga yuboriladigan to&apos;liq matnni ko&apos;rish
          </button>
          {showFullPreview && (
            <pre className="mt-2 max-h-72 overflow-y-auto whitespace-pre-wrap rounded-xl border border-white/[0.06] bg-black/40 p-3.5 font-mono text-[11px] leading-[1.6] text-[var(--text-secondary)]">
              {assembledMasterPrompt}
            </pre>
          )}
        </div>
      </motion.div>

      {/* Kadr rejasi (agar ssenariy bo'lsa) */}
      {script && (
        <div className="card">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="section-eyebrow mb-0">{t.plan}</p>
              <p className="mt-1 text-[12px] text-[var(--text-tertiary)]">{t.planDesc}</p>
            </div>
            <span className="badge badge-neutral shrink-0 text-[10px]">{script.structure.length} {t.imagesCount}</span>
          </div>

          <div className="mt-4 space-y-3">
            {script.structure.map((part, index) => (
              <motion.div
                key={part.part}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.05 + index * 0.04 }}
                className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4"
              >
                <div className="flex items-center gap-2.5">
                  <span className="step-num" style={{ background: `${VIOLET}1f`, color: VIOLET, border: `1px solid ${VIOLET}38` }}>
                    {String(part.part).padStart(2, '0')}
                  </span>
                  <p className="text-[13px] font-semibold text-white">{labelFor(part.part, part)}</p>
                  <span className="font-mono text-[11px] text-[var(--text-muted)]">{part.timecode}</span>
                  <Camera size={14} className="ml-auto shrink-0 text-[var(--text-muted)]" />
                </div>
                <p className="mt-2.5 text-[13px] leading-[1.6] text-[var(--text-secondary)]">{part.visual}</p>
                <p className="mt-2.5 rounded-xl border border-white/[0.05] bg-black/20 p-3 font-mono text-[11px] leading-[1.6] text-[var(--text-tertiary)]">
                  {buildPrompt(part.visual, index + 1)}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      )}

      {/* Kadr zichligi */}
      {script && (
        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }} className="card">
          <div className="flex items-center gap-2.5">
            <Camera size={16} style={{ color: VIOLET }} />
            <div>
              <p className="section-eyebrow mb-0">{t.density}</p>
              <p className="mt-1 text-[12px] text-[var(--text-tertiary)]">{t.densityDesc}</p>
            </div>
            <span className="badge ml-auto shrink-0 text-[10px]" style={{ background: `${VIOLET}14`, border: `1px solid ${VIOLET}33`, color: VIOLET }}>
              {estimatedShots} {t.shotsCount}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {SHOT_DENSITY_OPTIONS.map((value) => {
              const active = shotsPerPart === value;
              const label = value === 0 ? t.densityAuto : `${value} ${t.shotsPerPartLabel}`;
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => {
                    setShotsPerPart(value);
                    setUseCustomScenes(false);
                  }}
                  aria-pressed={active}
                  className="rounded-xl border p-3 text-left transition-all"
                  style={active ? { borderColor: `${VIOLET}55`, background: `${VIOLET}0f` } : { borderColor: 'rgba(255,255,255,0.06)', background: 'rgba(255,255,255,0.02)' }}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] font-semibold text-white">{label}</span>
                    {active && <Check size={13} style={{ color: VIOLET }} />}
                  </div>
                  <p className="mt-1 text-[11px] leading-[1.45] text-[var(--text-tertiary)]">
                    {value === 0 ? t.densityAutoHint : t.densityFixedHint}
                  </p>
                </button>
              );
            })}
          </div>
        </motion.div>
      )}

      {/* Boshlash */}
      <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.16 }} className="card card-gradient-border">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="section-eyebrow mb-1">{t.scriptReady}</p>
            <h4 className="truncate text-[15px] font-semibold text-white">
              {script?.title ?? `Flow Master Shablon (${parsedScenes.length} ta #01..#NN kadr)`}
            </h4>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <span className="badge badge-neutral text-[10px]">{parsedScenes.length} ta sahna</span>
              <span className="badge badge-neutral text-[10px]">Batch: 6 tadan (&quot;continue&quot;)</span>
              <span className="badge text-[10px]" style={{ background: `${VIOLET}14`, border: `1px solid ${VIOLET}33`, color: VIOLET }}>
                <Wand2 size={11} /> {genMode === 'flow' ? 'Google Flow' : 'Gemini'}
              </span>
            </div>
          </div>

          <motion.button
            onClick={handleGenerate}
            disabled={generating}
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.98 }}
            className="btn btn-primary min-h-[48px] w-full disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto"
          >
            {genMode === 'flow' ? <Video size={17} /> : <Camera size={17} />}
            {t.generate}
          </motion.button>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[var(--text-muted)]">
          <span>
            {genMode === 'flow'
              ? 'Flow oynasi ochiladi, #01..#NN shablon yuboriladi va har 6 ta rasmdan keyin avtomatik "continue" yoziladi'
              : t.generatingDesc}
          </span>
          <span className="inline-flex items-center gap-1.5"><ArrowRight size={11} /> {t.needData}</span>
        </div>
      </motion.div>
    </motion.div>
  );
}
