'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { usePipeline } from '@/context/PipelineContext';
import { useSettings } from '@/context/SettingsContext';
import { getUI } from '@/lib/i18n';
import { loadProjects, saveProjects, formatTag, statusLabel, progressPercent, type Project, type ProjectStatus } from '@/lib/projects';
import NewProjectWizard from '@/components/dashboard/NewProjectWizard';
import { motion } from 'framer-motion';
import {
  Video,
  Search,
  Lightbulb,
  FileText,
  BrainCircuit,
  ImageIcon,
  AudioLines,
  Camera,
  Clapperboard,
  UploadCloud,
  ChevronRight,
  Check,
  Sparkles,
  CircleHelp,
  Plus,
  Trash2,
  Film,
} from 'lucide-react';
import type { ComponentType } from 'react';
import { uz } from '@/lib/translations';

const tDash = uz.dashboard;

const STEPS: Array<{
  id: string;
  href: string;
  label: string;
  desc: string;
  color: string;
  icon: ComponentType<{ size?: number | string; className?: string }>;
}> = [
  { id: 'youtube', href: '/dashboard/youtube', label: tDash.steps.youtube, desc: tDash.steps.youtubeDesc, color: 'pink', icon: Video },
  { id: 'research', href: '/dashboard/research', label: tDash.steps.research, desc: tDash.steps.researchDesc, color: 'cyan', icon: Search },
  { id: 'analysis', href: '/dashboard/analysis', label: tDash.steps.analysis, desc: tDash.steps.analysisDesc, color: 'violet', icon: BrainCircuit },
  { id: 'ideas', href: '/dashboard/ideas', label: tDash.steps.ideas, desc: tDash.steps.ideasDesc, color: 'amber', icon: Lightbulb },
  { id: 'script', href: '/dashboard/script', label: tDash.steps.script, desc: tDash.steps.scriptDesc, color: 'green', icon: FileText },
  { id: 'thumbnail', href: '/dashboard/thumbnail', label: tDash.steps.thumbnail, desc: tDash.steps.thumbnailDesc, color: 'pink', icon: ImageIcon },
  { id: 'audio', href: '/dashboard/audio', label: tDash.steps.audio, desc: tDash.steps.audioDesc, color: 'cyan', icon: AudioLines },
  { id: 'image', href: '/dashboard/image', label: tDash.steps.image, desc: tDash.steps.imageDesc, color: 'violet', icon: Camera },
  { id: 'video', href: '/dashboard/video', label: tDash.steps.video, desc: tDash.steps.videoDesc, color: 'pink', icon: Clapperboard },
  { id: 'upload', href: '/dashboard/upload', label: tDash.steps.upload, desc: tDash.steps.uploadDesc, color: 'red', icon: UploadCloud },
];

const completionChecks: Record<string, (p: ReturnType<typeof usePipeline>) => boolean> = {
  youtube: (p) => !!p.youtubeChannel,
  research: (p) => !!p.research,
  analysis: (p) => !!p.analysis,
  ideas: (p) => !!p.ideas,
  script: (p) => !!p.script,
  thumbnail: (p) => !!p.thumbnail,
  audio: (p) => !!p.voiceover,
  image: (p) => !!p.image,
  video: (p) => !!p.video,
  upload: (p) => !!p.upload,
};

type Filter = 'all' | 'video' | 'plan' | 'ready' | 'published';

export default function DashboardPage() {
  const router = useRouter();
  const pipeline = usePipeline();
  const { language } = useSettings();
  const t = getUI(language);

  const [projects, setProjects] = useState<Project[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [wizardOpen, setWizardOpen] = useState(false);

  useEffect(() => {
    setProjects(loadProjects());
  }, []);

  const counts = useMemo(() => {
    return {
      all: projects.length,
      video: projects.filter((p) => p.format === '16:9' || p.format === '9:16').length,
      plan: projects.filter((p) => p.status === 'plan').length,
      ready: projects.filter((p) => p.status === 'ready').length,
      published: projects.filter((p) => p.status === 'published').length,
    };
  }, [projects]);

  const filtered = useMemo(() => {
    let list = projects;
    if (filter === 'video') list = list.filter((p) => p.format === '16:9' || p.format === '9:16');
    if (filter === 'plan') list = list.filter((p) => p.status === 'plan');
    if (filter === 'ready') list = list.filter((p) => p.status === 'ready');
    if (filter === 'published') list = list.filter((p) => p.status === 'published');
    if (query.trim()) {
      const q = query.toLowerCase();
      list = list.filter((p) => p.title.toLowerCase().includes(q) || p.topic.toLowerCase().includes(q));
    }
    return list;
  }, [projects, filter, query]);

  const openProject = (p: Project, target: 'scenes' | 'montage' = 'scenes') => {
    // Pipeline snapshotni sessionStorage'ga yozish (PipelineContext o'qiydi)
    if (p.pipelineSnapshot) {
      Object.entries(p.pipelineSnapshot).forEach(([key, value]) => {
        try {
          sessionStorage.setItem(`nurauto_pipeline_${key}`, JSON.stringify(value));
        } catch {}
      });
    }
    // Matnni sahna sahifasiga uzatish
    try {
      sessionStorage.setItem('nurauto_project_text', p.scriptText);
      sessionStorage.setItem('nurauto_project_title', p.title);
      sessionStorage.setItem('nurauto_project_id', p.id);
    } catch {}
    router.push(target === 'montage' ? '/dashboard/montage' : '/dashboard/scenes');
  };

  const deleteProject = (id: string) => {
    const next = projects.filter((p) => p.id !== id);
    setProjects(next);
    saveProjects(next);
  };

  const completedCount = STEPS.filter((s) => completionChecks[s.id]?.(pipeline)).length;
  const progress = Math.round((completedCount / STEPS.length) * 100);
  const nextIndex = STEPS.findIndex((s) => !completionChecks[s.id]?.(pipeline));
  const nextStep = nextIndex >= 0 ? STEPS[nextIndex] : null;

  const filterChips: Array<{ id: Filter; label: string; count: number }> = [
    { id: 'all', label: t.all, count: counts.all },
    { id: 'video', label: t.video, count: counts.video },
    { id: 'plan', label: t.hasPlan, count: counts.plan },
    { id: 'ready', label: t.ready, count: counts.ready },
    { id: 'published', label: t.published, count: counts.published },
  ];

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
      {/* ── Loyihalar sarlavhasi + qidiruv + Yangi loyiha ── */}
      <section className="mb-5 flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <div className="eyebrow">{t.projects}</div>
          <h2 className="mt-1 text-[24px] font-extrabold tracking-tight text-white">{t.projects}</h2>
        </div>
        <div className="relative">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.search}
            className="field-input !w-[220px] !pl-9"
          />
        </div>
        <button type="button" onClick={() => setWizardOpen(true)} className="btn-yellow inline-flex items-center gap-2">
          <Plus size={16} /> {t.newProject}
        </button>
      </section>

      <Link href="/dashboard/studio" className="card mb-5 flex items-center justify-between gap-4 border-yellow-400/30 bg-yellow-400/5 transition-colors hover:border-yellow-400/60">
        <div><p className="text-xs font-bold tracking-widest text-yellow-400">YANGI · YAGONA ISH JOYI</p><h2 className="mt-1 text-lg font-bold text-white">Videoni bir joyda yarating</h2><p className="mt-1 text-sm text-gray-400">Nisha, g‘oya, ovoz, rasmlar va MP4 — bir jarayonda.</p></div>
        <ChevronRight className="shrink-0 text-yellow-400" size={20} />
      </Link>

      {/* ── Filtr chiplar ── */}
      <div className="filter-chips mb-5">
        {filterChips.map((chip) => (
          <button
            key={chip.id}
            type="button"
            onClick={() => setFilter(chip.id)}
            className={`filter-chip ${filter === chip.id ? 'active' : ''}`}
          >
            {chip.label}
            <span className="count">{chip.count}</span>
          </button>
        ))}
      </div>

      {/* ── Loyihalar grid (3 ustun) ── */}
      {filtered.length === 0 ? (
        <div className="card py-16 text-center">
          <Film size={36} className="mx-auto mb-3 text-[var(--text-muted)]" />
          <p className="text-[14px] text-[var(--text-secondary)]">{t.emptyProjects}</p>
        </div>
      ) : (
        <div className="projects-grid">
          {filtered.map((p) => {
            const pct = progressPercent(p);
            const isReady = p.status === 'ready' || p.status === 'published';
            return (
              <article key={p.id} className="project-card">
                <div className="project-thumb">
                  <Film size={28} className="text-[#facc15]/40" />
                  <span className="project-format">{p.format}</span>
                  <span className="project-tag">{formatTag(p.format)}</span>
                </div>
                <div className="min-w-0">
                  <h3 className="truncate text-[14px] font-bold text-white">{p.title}</h3>
                  <p className="mt-0.5 truncate text-[11px] text-[var(--text-tertiary)]">{p.genre} · {p.detectedLanguage}</p>
                </div>
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-emerald-400">{p.doneScenes}/{p.totalScenes} {t.scenes}</span>
                    <span className="text-[var(--text-tertiary)]">{statusLabel(p.status)}</span>
                  </div>
                  <div className="progress-track">
                    <div className="progress-fill" style={{ width: `${pct}%` }} />
                  </div>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => openProject(p, isReady ? 'montage' : 'scenes')} className={`project-cta ${isReady ? 'secondary' : ''}`}>
                    {isReady ? t.redo : t.goMontage}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteProject(p.id)}
                    aria-label="O'chirish"
                    className="grid w-10 shrink-0 place-items-center rounded-[10px] border border-white/[0.08] text-[var(--text-tertiary)] transition hover:text-red-400"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* ── Ishlab chiqarish tizimi (mavjud 10 bosqich — saqlangan) ── */}
      <section className="section-block workflow-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">{tDash.pipelineSteps}</span>
            <p>{tDash.pipelineStepsDesc}</p>
          </div>
          <div className="workflow-meta">
            <Sparkles /> {completedCount}/10 bosqich
          </div>
        </div>
        <div className="workflow-grid">
          {STEPS.map((step, i) => {
            const isComplete = completionChecks[step.id]?.(pipeline);
            const isNext = nextIndex === i;
            return (
              <Link key={step.id} href={step.href} className={`workflow-card ${isNext ? 'selected' : ''}`}>
                <span className="workflow-number">{String(i + 1).padStart(2, '0')}</span>
                <div className={`workflow-icon ${step.color}`}>
                  <step.icon />
                </div>
                <div className="workflow-text">
                  <strong>{step.label}</strong>
                  {isNext && <span className="next-badge">{tDash.stepNext}</span>}
                  {isComplete && (
                    <span className="next-badge" style={{ borderColor: '#1f8a5f', color: '#4ade80', background: '#0f2b1f' }}>
                      ✓ {tDash.stepDone}
                    </span>
                  )}
                  <p>{step.desc}</p>
                </div>
                <div className="workflow-footer">
                  <span>{isNext ? tDash.startBtn : tDash.stepOpen}</span>
                  <ChevronRight />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* ── Keyingi qadam ── */}
      {nextStep && (
        <div className="card mt-6 flex flex-wrap items-center gap-4">
          <div className="onboarding-icon">
            <nextStep.icon />
          </div>
          <div className="min-w-0 flex-1">
            <strong className="text-[15px] text-white">
              <span className="text-[var(--text-muted)]">{String(nextIndex + 1).padStart(2, '0')}</span> · {nextStep.label}
            </strong>
            <small className="mt-1 block text-[12px] text-[var(--text-tertiary)]">{nextStep.desc}</small>
          </div>
          <button type="button" className="primary-button" onClick={() => router.push(nextStep.href)}>
            {completedCount === 0 ? tDash.startBtn : tDash.continueBtn}
            <ChevronRight />
          </button>
        </div>
      )}

      <footer className="dashboard-footer">
        <span>NurAuto Studio · AI bilan yaratilgan kontent</span>
        <span>
          <CircleHelp /> Yordam markazi
        </span>
      </footer>

      <NewProjectWizard open={wizardOpen} onClose={() => setWizardOpen(false)} onCreated={() => setProjects(loadProjects())} />
    </motion.div>
  );
}
