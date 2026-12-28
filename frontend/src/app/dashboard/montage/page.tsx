'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import Link from 'next/link';
import toast from 'react-hot-toast';
import {
  Play,
  Pause,
  Loader2,
  Music,
  UploadCloud,
  Film,
  Volume2,
  Captions,
  ArrowUpRight,
  Download,
  Clock,
  X,
  CheckCircle2,
  AlertTriangle,
  Youtube,
} from 'lucide-react';
import StepHeader from '@/components/dashboard/StepHeader';
import { ACCENTS } from '@/components/dashboard/accents';
import { useSettings } from '@/context/SettingsContext';
import { usePipeline } from '@/context/PipelineContext';
import { imageFileUrl, audioFileUrl } from '@/lib/api';
import { buildSceneTimeline, measureAudioDuration, type SyncTimeline } from '@/lib/synchronized-timeline';
import { getUI } from '@/lib/i18n';
import { applyFilmLook } from '@/lib/archival-film';
import { applyHistoryDocumentaryPreset } from '@/lib/history-documentary';
import { loadDocuPlan, type DocuPlan } from '@/lib/docu/plan';
import { loadProjects, loadScenes, totalDuration, totalFrames, FRAME_SECONDS, buildFramePromptList, type Project, type Scene } from '@/lib/projects';
import RemotionPreview, { type MontageFrameItem } from '@/components/montage/RemotionPreview';
import { useMp4Export, saveBlobToFolder, formatBytes, formatEta } from '@/components/montage/useMp4Export';
import HuashuMotionPanel from '@/components/montage/HuashuMotionPanel';

const YELLOW = ACCENTS.violet;

type Tab = 'scenes' | 'audio' | 'subtitles' | 'huashu' | 'export';

function fmt(sec: number) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default function MontagePage() {
  const { language, workingFolder, musicEnabled, setMusicEnabled, musicFileName, setMusicFileName, subscribeReminder, setSubscribeReminder } =
    useSettings();
  const t = getUI(language);
  const { image: flowImages, voiceover } = usePipeline();
  const [sync, setSync] = useState<SyncTimeline | null>(null);
  const [syncError, setSyncError] = useState('');
  const [syncLoading, setSyncLoading] = useState(false);

  const [tab, setTab] = useState<Tab>('scenes');
  const [project, setProject] = useState<Project | null>(null);
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [time, setTime] = useState(0);
  const [building, setBuilding] = useState(false);
  const [built, setBuilt] = useState(false);
  const [filmLook, setFilmLook] = useState(false);
  const [historyDocumentary, setHistoryDocumentary] = useState(false);
  const [docuPlan, setDocuPlan] = useState<DocuPlan | null>(null);
  useEffect(() => {
    const plan = loadDocuPlan();
    setDocuPlan(plan);
    if (plan) setHistoryDocumentary(true);
  }, []);
  const [savingToFolder, setSavingToFolder] = useState(false);
  const mp4 = useMp4Export();

  useEffect(() => {
    const list = loadProjects();
    let id = '';
    try {
      id = sessionStorage.getItem('nurauto_project_id') ?? '';
    } catch {}
    const p = list.find((x) => x.id === id) ?? list[0] ?? null;
    setProject(p);
    if (p) setScenes(loadScenes(p.id));
  }, []);

  /** Har 6 sekundda bitta kadr — sahna davomiyligi shu qoidadan */
  const total = sync?.durationSec ?? totalDuration(scenes);
  const framesTotal = useMemo(() => totalFrames(scenes), [scenes]);

  /** Vaqt → sahna indeksi (sahnalar davomiyligi turlicha) */
  const sceneRanges = useMemo(() => {
    let acc = 0;
    return scenes.map((sc) => {
      const dur = sync ? sync.audio.filter((a) => a.part === sc.num).reduce((sum, a) => sum + a.durationSec, 0) : (sc.durationSec || FRAME_SECONDS);
      const range = { start: acc, end: acc + dur };
      acc += dur;
      return range;
    });
  }, [scenes, sync]);

  const sceneDur = FRAME_SECONDS;

  const matchingFlowFrames = useMemo(() => {
    if (!project || !flowImages?.sceneFrames || flowImages.sceneProjectId !== project.id) return null;
    return flowImages.scenePromptList === buildFramePromptList(scenes) ? flowImages.sceneFrames : null;
  }, [project, scenes, flowImages]);

  useEffect(() => {
    let cancelled = false;
    setSync(null);
    setSyncError('');
    setSyncLoading(false);
    if (!project || !scenes.length || !matchingFlowFrames) return;
    if (!flowImages?.orderVerified) {
      setSyncError('Rasm tartibi tasdiqlanmagan. Rasm studiyasida kadrlarni tekshirib, kerak bo‘lsa almashtiring.');
      return;
    }
    if (!voiceover || voiceover.sceneProjectId !== project.id) {
      setSyncError('Bu sahna rejasi uchun ovoz kerak. Ovoz studiyasida «Sahnalar uchun ovoz»ni yarating.');
      return;
    }
    setSyncLoading(true);
    void buildSceneTimeline(scenes, voiceover, matchingFlowFrames, measureAudioDuration, audioFileUrl, imageFileUrl)
      .then((result) => { if (!cancelled) setSync(result); })
      .catch((err) => { if (!cancelled) setSyncError(err instanceof Error ? err.message : String(err)); })
      .finally(() => { if (!cancelled) setSyncLoading(false); });
    return () => { cancelled = true; };
  }, [project, scenes, matchingFlowFrames, flowImages?.orderVerified, voiceover]);

  /** Preview uchun kadrlar (har 6s) */
  const montageFrames: MontageFrameItem[] = useMemo(() => {
    if (docuPlan && docuPlan.images.length) {
      let acc = 0;
      let num = 1;
      const placed = docuPlan.slots.filter((slot) => slot.sec > 0).map((slot) => {
        const src = slot.imageIndex != null ? docuPlan.images[slot.imageIndex] ?? null : null;
        const item: MontageFrameItem = {
          num,
          prompt: slot.prompt ?? slot.caption ?? slot.role,
          voiceText: '',
          src,
          startSec: acc,
          durationSec: slot.sec || 4,
          sceneNum: num,
          act: slot.sub || slot.role,
          look: 'archival-film',
          label: slot.date,
          ...(slot.role === 'chapter' ? { chapterCard: { eyebrow: slot.sub || 'CHAPTER', title: slot.title || docuPlan.title } } : {}),
          ...(slot.role === 'map' ? { mapOverlay: { title: docuPlan.title, routeLabel: slot.date || 'HISTORICAL MAP' } } : {}),
          ...(slot.role === 'polaroid' && src ? { polaroid: { caption: slot.caption || docuPlan.title, side: 'left' as const } } : {}),
          ...(slot.id === 'portrait-1' ? { portraitLayers: docuPlan.slots.filter((s) => s.role === 'portrait').map((s, i) => ({ src: docuPlan.images[s.imageIndex ?? -1] || '', name: `Figure ${i + 1}`, x: 12 + i * 16 })).filter((l) => l.src) } : {}),
          transition: slot.role === 'chapter' ? 'ink-flash' : 'dissolve',
        };
        acc += item.durationSec;
        num += 1;
        return item;
      });
      return applyFilmLook<MontageFrameItem>(placed, 'archival-film');
    }
    const items: MontageFrameItem[] = [];
    let acc = 0;
    let globalNum = 1;
    for (const sc of scenes) {
      for (const f of sc.frames ?? []) {
        items.push({
          num: globalNum,
          prompt: f.prompt,
          voiceText: sc.voiceText,
          src: imageFileUrl(matchingFlowFrames?.[globalNum - 1] ?? undefined) || null,
          startSec: acc,
          durationSec: FRAME_SECONDS,
          sceneNum: sc.num,
          act: sc.act,
        });
        acc += FRAME_SECONDS;
        globalNum += 1;
      }
    }
    const synced = (sync?.frames ?? items).map((frame) => ({
      ...frame,
      act: scenes.find((scene) => scene.num === frame.sceneNum)?.act,
    }));
    const documentary = historyDocumentary
      ? applyHistoryDocumentaryPreset(synced, project?.title)
      : synced;
    return applyFilmLook<MontageFrameItem>(documentary, filmLook || historyDocumentary ? 'archival-film' : undefined);
  }, [scenes, matchingFlowFrames, sync, filmLook, historyDocumentary, project?.title, docuPlan]);

  /** Subscribe eslatma vaqtlari — video o'rtasida ikki marta */
  const reminderTimes = useMemo(() => {
    if (total <= 0) return [];
    return [Math.round(total * 0.42), Math.round(total * 0.68)];
  }, [total]);

  const activeSceneIndex = useMemo(() => {
    if (total <= 0) return 0;
    const idx = sceneRanges.findIndex((r) => time >= r.start && time < r.end);
    return idx >= 0 ? idx : Math.max(scenes.length - 1, 0);
  }, [time, sceneRanges, total, scenes.length]);
  const activeScene = scenes[activeSceneIndex] ?? null;
  const activeFrameNum = useMemo(() => {
    return montageFrames.find((f) => time >= f.startSec && time < f.startSec + f.durationSec)?.num ?? montageFrames[montageFrames.length - 1]?.num ?? 1;
  }, [time, montageFrames]);

  const aspectRatio = (project?.format ?? '16:9') as '16:9' | '9:16' | '1:1' | '4:5';

  /** Haqiqiy MP4 — brauzerda Remotion web-renderer bilan kodlanadi */
  const buildVideo = useCallback(async () => {
    if (montageFrames.length === 0 || (scenes.length === 0 && !docuPlan)) {
      toast.error('Sahnalar yo\'q — avval sahna rejasini tuzing');
      return;
    }
    if (!sync && !docuPlan) {
      toast.error(syncError || 'Ovoz va Flow rasmlarini shu sahna rejasiga ulang.');
      return;
    }
    setBuilding(true);
    const result = await mp4.start({
      frames: montageFrames,
      audioTracks: sync?.audio ?? [],
      aspectRatio,
      subscribeReminder,
      subtitles: false,
      title: project?.title,
    });
    setBuilding(false);
    if (result) {
      setBuilt(true);
      toast.success(`MP4 tayyor — ${formatBytes(result.blob.size)}`, { duration: 5000 });
    } else {
      setBuilt(false);
    }
  }, [mp4, montageFrames, aspectRatio, subscribeReminder, project?.title, scenes.length, sync, syncError]);

  const saveToFolder = useCallback(async () => {
    if (!mp4.url || !mp4.fileName) return;
    setSavingToFolder(true);
    try {
      const blob = await fetch(mp4.url).then((r) => r.blob());
      const where = await saveBlobToFolder(blob, mp4.fileName);
      toast.success(
        where === 'saved'
          ? `Saqlandi → ${workingFolder || 'ishchi papka'}`
          : 'Yuklab olish boshlandi (Ishchi papka → Sozlamalar)',
      );
    } catch {
      toast.error('Saqlash amalga oshmadi');
    } finally {
      setSavingToFolder(false);
    }
  }, [mp4.url, mp4.fileName, workingFolder]);

  const tabs: Array<{ id: Tab; label: string }> = [
    { id: 'scenes', label: t.sceneList },
    { id: 'audio', label: t.audio },
    { id: 'subtitles', label: t.subtitles },
    { id: 'huashu', label: 'huashu-motion' },
    { id: 'export', label: t.exportTab },
  ];

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
      <StepHeader
        kicker="MONTAJ"
        step="04"
        color={YELLOW}
        title={project?.title ?? 'Montaj'}
        desc="Timeline montaj: sahnalar, ovoz, musiqa, SFX va subtitrlar bir joyda."
        actions={
          <button type="button" onClick={() => setTab('export')} className="btn-yellow inline-flex items-center gap-2">
            {t.toExport} <ArrowUpRight className="h-4 w-4" />
          </button>
        }
      />

      <div className="timeline-tabs">
        {tabs.map((tb) => (
          <button key={tb.id} type="button" onClick={() => setTab(tb.id)} className={`timeline-tab ${tab === tb.id ? 'active' : ''}`}>
            {tb.label}
          </button>
        ))}
      </div>

      {matchingFlowFrames && (
        <p className="rounded-lg border border-violet-500/30 p-3 text-sm text-violet-200">
          Flow: {matchingFlowFrames.filter(Boolean).length}/{matchingFlowFrames.length} kadr shu brauzerdan ulandi. Eksportdan oldin kadrlarni tekshiring.
        </p>
      )}
      {syncLoading && <p className="text-sm text-violet-200">Sahna ovozlari davomiyligi tekshirilmoqda…</p>}
      {syncError && <p role="alert" className="rounded-lg border border-amber-500/30 p-3 text-sm text-amber-200">{syncError} <Link href="/dashboard/image" className="underline">Rasm studiyasiga o‘tish</Link></p>}
      {!matchingFlowFrames && <p className="rounded-lg border border-amber-500/30 p-3 text-sm text-amber-200">Shu sahna rejasidan Flow’ga o‘tib olingan rasmlar talab qilinadi. Eksportdan oldin kadrlar tartibini tekshiring.</p>}
      {sync && <p className="text-sm text-violet-200">Ovoz va sahnalar ulandi. Har sahnadagi kadrlar shu sahna ovozi davomiyligiga teng taqsimlanadi.</p>}
      {/* ── Preview ── */}
      <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
        <div className="card p-4">
          <RemotionPreview
            frames={montageFrames}
            audioTracks={sync?.audio}
            aspectRatio={aspectRatio}
            subscribeReminder={subscribeReminder}
            musicFileName={musicFileName}
            musicEnabled={musicEnabled}
            subtitles={false}
            title={project?.title}
            onTimeUpdate={(sec) => setTime(sec)}
          />

          <p className="mt-3 font-mono text-xs text-[var(--text-secondary)]">{fmt(time)} / {fmt(total)} · ijro uchun yuqoridagi tugmalardan foydalaning</p>
        </div>

        {/* O'ng: musiqa / eksport sozlamalari */}
        <div className="space-y-4">
          <div className="card space-y-3">
            <p className="field-label inline-flex items-center gap-1.5">
              <Music className="h-3 w-3" /> {t.music}
            </p>
            <p className="text-[11.5px] text-[var(--text-tertiary)]">
              {musicFileName ? `${musicFileName} — MP4 ga qo‘shilmaydi` : 'Fon musiqasi hali eksportga ulanmagan'}
            </p>
            <div className="flex items-center gap-2">
              <label className="btn-ghost-dark inline-flex flex-1 cursor-pointer items-center justify-center gap-2 text-[12px]">
                <UploadCloud className="h-3.5 w-3.5" /> {t.enableMusic}
                <input
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setMusicFileName(f.name);
                      setMusicEnabled(true);
                      toast('Musiqa nomi saqlandi, lekin hozir MP4 ga qo‘shilmaydi.', { duration: 6000 });
                    }
                  }}
                />
              </label>
              <button
                type="button"
                onClick={() => setMusicEnabled(!musicEnabled)}
                className={`toggle ${musicEnabled ? 'on' : ''}`}
                aria-label="Musiqa yoqish"
              />
            </div>
            <p className="text-[10.5px] text-[var(--text-tertiary)]">{t.musicHint}</p>
          </div>

          <div className="card flex items-center justify-between gap-3">
            <div>
              <p className="text-[12px] font-bold text-white">{t.subscribeReminder}</p>
              <p className="text-[10.5px] text-[var(--text-tertiary)]">{t.subscribeHint}</p>
              {subscribeReminder && reminderTimes.length > 0 && (
                <p className="mt-1 font-mono text-[10.5px] text-[#facc15]">
                  {fmt(reminderTimes[0] ?? 0)} va {fmt(reminderTimes[1] ?? 0)}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSubscribeReminder(!subscribeReminder)}
              className={`toggle ${subscribeReminder ? 'on' : ''}`}
              aria-label="Obuna eslatmasi"
            />
          </div>
          <div className="card flex items-center justify-between gap-3">
            <div>
              <p className="text-[12px] font-bold text-white">History Documentary montaji</p>
              <p className="text-[10.5px] text-[var(--text-tertiary)]">Bob title-cardlari, sxematik xarita yo‘nalishlari, arxiv Polaroid kartalari va kino o‘tishlari</p>
            </div>
            <button
              type="button"
              onClick={() => { setHistoryDocumentary(!historyDocumentary); setBuilt(false); }}
              className={`toggle ${historyDocumentary ? 'on' : ''}`}
              aria-label="History Documentary montaji"
            />
          </div>
          <div className="card flex items-center justify-between gap-3">
            <div>
              <p className="text-[12px] font-bold text-white">Hujjatli film effekti (VFX)</p>
              <p className="text-[10.5px] text-[var(--text-tertiary)]">Ken Burns harakati, sepiya, eski film donadorligi, chiziqlar va vinyetka</p>
            </div>
            <button
              type="button"
              onClick={() => { setFilmLook(!filmLook); setBuilt(false); }}
              className={`toggle ${filmLook ? 'on' : ''}`}
              aria-label="Hujjatli film effekti"
            />
          </div>
        </div>
      </div>

      {/* ── Timeline ── */}
      <div className="card overflow-x-auto">
        <div className="timeline-track min-w-[640px]">
          <div className="relative pl-[98px]">
            <div className="playhead" style={{ left: `${98 + (total ? (time / total) * (100 - 100 * (98 / 640)) : 0)}px` }} />
            {/* vaqt belgilari */}
            <div className="flex justify-between pb-2 text-[10px] font-mono text-[var(--text-tertiary)]">
              {[0, 0.25, 0.5, 0.75, 1].map((p) => (
                <span key={p}>{fmt(total * p)}</span>
              ))}
            </div>

            {/* Sahnalar */}
            <div className="timeline-row">
              <div className="timeline-label">Sahnalar</div>
              <div className="timeline-blocks">
                {montageFrames.length === 0 && <div className="timeline-block flex-1">—</div>}
                {montageFrames.map((f, i) => (
                  <div
                    key={`${f.num}-${i}`}
                    className={`timeline-block cursor-pointer ${
                      f.num === activeFrameNum ? '!border-[#facc15] !text-[#facc15]' : ''
                    }`}
                    style={{ flex: f.durationSec }}
                    title={`Sahna ${f.sceneNum} · kadr #${String(f.num).padStart(2, '0')} · ${f.durationSec.toFixed(1)}s`}
                  >
                    {f.num}
                  </div>
                ))}
              </div>
            </div>

            {/* Ovoz */}
            <div className="timeline-row">
              <div className="timeline-label inline-flex items-center gap-1">
                <Volume2 className="h-3 w-3" /> Ovoz
              </div>
              <div className="timeline-blocks">
                {montageFrames.length === 0 && <div className="timeline-block voice flex-1">—</div>}
                {scenes.map((s) => (
                  <div
                    key={s.id}
                    className="timeline-block voice flex-1"
                    style={{
                      backgroundImage:
                        'repeating-linear-gradient(90deg, rgba(250,204,21,0.55) 0 2px, transparent 2px 5px)',
                      backgroundSize: '100% 55%',
                      backgroundPosition: 'center',
                      backgroundRepeat: 'no-repeat',
                    }}
                    title={s.voiceText.slice(0, 80)}
                  >
                    〰
                  </div>
                ))}
              </div>
            </div>

            {/* Musiqa */}
            <div className="timeline-row">
              <div className="timeline-label inline-flex items-center gap-1">
                <Music className="h-3 w-3" /> Musiqa
              </div>
              <div className="timeline-blocks">
                {musicEnabled && musicFileName ? (
                  <div className="timeline-block music flex-1">🎵 {musicFileName}</div>
                ) : (
                  <div className="timeline-block flex-1 opacity-50">bo&apos;sh</div>
                )}
              </div>
            </div>

            {/* SFX */}
            <div className="timeline-row">
              <div className="timeline-label">SFX</div>
              <div className="timeline-blocks">
                {scenes.length > 0 ? (
                  scenes.slice(0, 4).map((s) => (
                    <div key={s.id} className="timeline-block flex-1 opacity-70">
                      fx
                    </div>
                  ))
                ) : (
                  <div className="timeline-block flex-1 opacity-50">—</div>
                )}
              </div>
            </div>

            {/* Subtitrlar */}
            <div className="timeline-row border-b-0">
              <div className="timeline-label inline-flex items-center gap-1">
                <Captions className="h-3 w-3" /> Subtitr
              </div>
              <div className="timeline-blocks">
                {scenes.length === 0 && <div className="timeline-block sub flex-1">—</div>}
                {scenes.map((s) => (
                  <div key={s.id} className="timeline-block sub flex-1 truncate px-2 text-[10px]" title={s.voiceText}>
                    {s.voiceText.slice(0, 26) || '—'}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── Tab kontenti ── */}
      {tab === 'audio' && (
        <div className="card space-y-3">
          <p className="text-[13px] font-bold text-white">Audio trek</p>
          <p className="text-[12px] text-[var(--text-tertiary)]">
            Ovoz har sahna uchun alohida yoziladi va bo&apos;lak-bo&apos;lak generatsiya qilinadi. Ovoz yaratishni Ovoz studiyasida bajaring.
          </p>
          <button
            type="button"
            onClick={() => {
              window.location.href = '/dashboard/audio?scenes=1';
            }}
            className="btn btn-secondary inline-flex items-center gap-2"
          >
            Ovoz studiyasi <ArrowUpRight className="h-4 w-4" />
          </button>
        </div>
      )}

      {tab === 'subtitles' && (
        <div className="card space-y-2">
          <p className="text-[13px] font-bold text-white">Avtomatik subtitrlar</p>
          <p className="text-[12px] text-[var(--text-tertiary)]">
Quyidagi sahna matnlari tekshirish uchun ko‘rsatilgan. Eksportga subtitr hozircha qo‘shilmaydi.
          </p>
          <div className="max-h-56 space-y-1 overflow-y-auto rounded-xl bg-[#0c0c11] p-3 font-mono text-[11px] text-[var(--text-secondary)]">
            {scenes.length === 0 && <p className="text-[var(--text-tertiary)]">Subtitrlar yo&apos;q</p>}
            {scenes.map((s) => (
              <p key={s.id}>
                <span className="text-[#facc15]">
                  {fmt(sceneRanges[s.num - 1]?.start ?? 0)} → {fmt(sceneRanges[s.num - 1]?.end ?? 0)}
                </span>{' '}
                {s.voiceText.slice(0, 90)}
              </p>
            ))}
          </div>
        </div>
      )}

      {tab === 'huashu' && (
        <div className="card space-y-4">
          <HuashuMotionPanel
            title={project?.title ?? 'NurAuto film'}
            format={aspectRatio}
            frames={montageFrames.map((f) => ({
              num: f.num,
              prompt: f.prompt,
              startSec: f.startSec,
              durationSec: f.durationSec,
              act: f.act,
              voiceText: f.voiceText,
            }))}
            scriptText={project?.scriptText}
            subscribeReminder={subscribeReminder}
            channel="NurAuto"
          />
        </div>
      )}

      {tab === 'export' && (
        <div className="card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-widest text-[var(--text-tertiary)]">{t.totalDuration}</p>
              <p className="font-mono text-[26px] font-extrabold text-white inline-flex items-center gap-2">
                <Clock className="h-5 w-5 text-[#facc15]" /> {fmt(total)}
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--text-tertiary)]">
                {framesTotal} kadr · {sync ? 'ovoz vaqtiga mos' : 'vaqtlar taxminiy'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {building && (
                <button type="button" onClick={mp4.cancel} className="btn-ghost-dark inline-flex items-center gap-1.5">
                  <X className="h-3.5 w-3.5" /> Bekor qilish
                </button>
              )}
              <button
                type="button"
                onClick={buildVideo}
                disabled={building || !sync}
                className="btn-yellow inline-flex items-center gap-2 disabled:opacity-60"
              >
                {building ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                {building ? 'Render qilinmoqda…' : t.assembleVideo}
              </button>
            </div>
          </div>

          {/* Render jarayoni */}
          {(mp4.state.stage === 'checking' || mp4.state.stage === 'rendering' || mp4.state.stage === 'encoding') && (
            <div className="space-y-2 rounded-xl border border-[#facc15]/30 bg-[#facc15]/[0.05] p-3">
              <div className="flex items-center justify-between text-[11.5px]">
                <span className="font-semibold text-white">{mp4.state.message}</span>
                <span className="font-mono text-[#facc15]">{Math.round(mp4.state.progress * 100)}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-[#232329]">
                <motion.div
                  className="h-full rounded-full bg-[#facc15]"
                  style={{ width: `${Math.max(mp4.state.progress * 100, 2)}%` }}
                  transition={{ duration: 0.2 }}
                />
              </div>
              <p className="font-mono text-[10.5px] text-[var(--text-tertiary)]">
                {mp4.state.renderedFrames}/{mp4.state.totalFrames} kadr · qolgan vaqt ≈ {formatEta(mp4.state.etaSec)}
              </p>
            </div>
          )}

          {mp4.state.stage === 'error' && (
            <div className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-[11.5px] text-red-300">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {mp4.state.message}
            </div>
          )}
          <div className="rounded-xl border border-[#232329] bg-[#0c0c11] p-3 text-[11.5px] text-[var(--text-tertiary)]">
            {t.savedToFolder}: <span className="font-mono text-[#facc15]">{workingFolder || '/NurAuto/Loyihalar'}</span>
            <br />
            Render brauzerda (WebCodecs) bajariladi — hech qanday fayl serverga chiqmaydi.
            <br />
            Qolganini YouTube&apos;ga yuklash mumkin.
          </div>
          {built && mp4.url && (
            <div className="space-y-3 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.08] p-3">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] font-bold text-emerald-300">
                    MP4 tayyor · {formatBytes(mp4.sizeBytes)} · {fmt(total)}
                  </p>
                  <p className="truncate font-mono text-[10.5px] text-[var(--text-tertiary)]">{mp4.fileName}</p>
                  <p className="mt-0.5 text-[10.5px] text-[var(--text-tertiary)]">
                    {scenes.length} sahna · {mp4.state.totalFrames} video freym · ovoz vaqtiga mos
                    {subscribeReminder
                      ? ` · subscribe eslatmasi ${fmt(reminderTimes[0] ?? 0)} va ${fmt(reminderTimes[1] ?? 0)}`
                      : ''}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <a href={mp4.url} download={mp4.fileName} className="btn-yellow inline-flex items-center gap-1.5 !py-1.5 text-[11.5px]">
                  <Download className="h-3.5 w-3.5" /> Yuklab olish
                </a>
                <button
                  type="button"
                  onClick={saveToFolder}
                  disabled={savingToFolder}
                  className="btn-ghost-dark inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  {savingToFolder ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Film className="h-3.5 w-3.5" />}
                  Ishchi papkaga saqlash
                </button>
                <button
                  type="button"
                  onClick={() => {
                    mp4.reset();
                    setBuilt(false);
                  }}
                  className="btn-ghost-dark inline-flex items-center gap-1.5"
                >
                  Qayta render
                </button>
                <a
                  href="https://studio.youtube.com"
                  target="_blank"
                  rel="noreferrer"
                  className="btn-ghost-dark inline-flex items-center gap-1.5"
                >
                  <Youtube className="h-3.5 w-3.5" /> YouTube Studio
                </a>
              </div>
              <video src={mp4.url} controls className="w-full rounded-lg border border-[#232329]" style={{ maxHeight: 220 }} />
            </div>
          )}
          <label className="flex items-center justify-between gap-3 rounded-xl border border-[#232329] p-3">
            <div>
              <p className="text-[12px] font-bold text-white">{t.subscribeReminder}</p>
              <p className="text-[10.5px] text-[var(--text-tertiary)]">{t.subscribeHint}</p>
            </div>
            <button
              type="button"
              onClick={() => setSubscribeReminder(!subscribeReminder)}
              className={`toggle ${subscribeReminder ? 'on' : ''}`}
              aria-label="Obuna eslatmasi"
            />
          </label>
        </div>
      )}
    </motion.div>
  );
}
