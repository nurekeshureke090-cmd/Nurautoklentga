'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { usePipeline } from '@/context/PipelineContext';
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
  Settings2,
} from 'lucide-react';
import type { ComponentType } from 'react';
import { uz } from '@/lib/translations';

const t = uz.dashboard;

const STEPS: Array<{
  id: string;
  href: string;
  label: string;
  desc: string;
  color: string;
  icon: ComponentType<{ size?: number | string; className?: string }>;
}> = [
  { id: 'youtube', href: '/dashboard/youtube', label: t.steps.youtube, desc: t.steps.youtubeDesc, color: 'pink', icon: Video },
  { id: 'research', href: '/dashboard/research', label: t.steps.research, desc: t.steps.researchDesc, color: 'cyan', icon: Search },
  { id: 'analysis', href: '/dashboard/analysis', label: t.steps.analysis, desc: t.steps.analysisDesc, color: 'violet', icon: BrainCircuit },
  { id: 'ideas', href: '/dashboard/ideas', label: t.steps.ideas, desc: t.steps.ideasDesc, color: 'amber', icon: Lightbulb },
  { id: 'script', href: '/dashboard/script', label: t.steps.script, desc: t.steps.scriptDesc, color: 'green', icon: FileText },
  { id: 'thumbnail', href: '/dashboard/thumbnail', label: t.steps.thumbnail, desc: t.steps.thumbnailDesc, color: 'pink', icon: ImageIcon },
  { id: 'audio', href: '/dashboard/audio', label: t.steps.audio, desc: t.steps.audioDesc, color: 'cyan', icon: AudioLines },
  { id: 'image', href: '/dashboard/image', label: t.steps.image, desc: t.steps.imageDesc, color: 'violet', icon: Camera },
  { id: 'video', href: '/dashboard/video', label: t.steps.video, desc: t.steps.videoDesc, color: 'pink', icon: Clapperboard },
  { id: 'upload', href: '/dashboard/upload', label: t.steps.upload, desc: t.steps.uploadDesc, color: 'red', icon: UploadCloud },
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

export default function DashboardPage() {
  const router = useRouter();
  const { user } = useAuth();
  const pipeline = usePipeline();

  const completedCount = STEPS.filter((s) => completionChecks[s.id]?.(pipeline)).length;
  const progress = Math.round((completedCount / STEPS.length) * 100);
  const firstName = user?.name?.split(' ')[0] ?? '';
  const nextIndex = STEPS.findIndex((s) => !completionChecks[s.id]?.(pipeline));
  const nextStep = nextIndex >= 0 ? STEPS[nextIndex] : null;

  const statTiles = [
    {
      label: t.channels,
      value: pipeline.youtubeChannel ? '1' : '0',
      icon: <Video />,
      color: 'pink',
      sub: pipeline.youtubeChannel ? pipeline.youtubeChannel.channelName : undefined,
    },
    {
      label: t.videosAnalyzed,
      value: pipeline.research ? pipeline.research.videoCount : 0,
      icon: <Search />,
      color: 'cyan',
    },
    {
      label: t.ideasGenerated,
      value: pipeline.ideas ? pipeline.ideas.ideas.length : 0,
      icon: <Lightbulb />,
      color: 'amber',
    },
    {
      label: t.scriptsWritten,
      value: pipeline.script ? '1' : '0',
      icon: <FileText />,
      color: 'green',
    },
  ];

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
      {/* ── Xush kelibsiz ── */}
      <section className="welcome-card">
        <div className="welcome-copy">
          <div className="eyebrow">{t.welcomeBack}</div>
          <h2>
            {t.welcome} <em>{firstName || 'NurAuto'}</em>
          </h2>
          <p>{t.subtitle}</p>

          {nextStep ? (
            <div className="onboarding-row">
              <div className="onboarding-icon">
                <nextStep.icon />
              </div>
              <div>
                <strong>
                  <span>{String(nextIndex + 1).padStart(2, '0')}</span> · {nextStep.label}
                </strong>
                <small>{nextStep.desc}</small>
              </div>
              <button type="button" className="primary-button" onClick={() => router.push(nextStep.href)}>
                {completedCount === 0 ? t.startBtn : t.continueBtn}
                <ChevronRight />
              </button>
            </div>
          ) : (
            <div className="onboarding-row">
              <div className="onboarding-icon">
                <Check />
              </div>
              <div>
                <strong>{t.allDone}</strong>
                <small>{t.allDoneDesc}</small>
              </div>
            </div>
          )}
        </div>

        <div className="progress-ring" aria-label={`Jarayon ${progress} foiz`}>
          <div>
            <strong>{progress}%</strong>
            <span>{t.progressPct}</span>
          </div>
        </div>
      </section>

      {/* ── Tezkor ko'rish ── */}
      <section className="section-block">
        <div className="section-heading">
          <div>
            <span className="eyebrow">{t.quickOverview}</span>
            <p>{t.quickOverviewDesc}</p>
          </div>
          <button type="button" className="ghost-button">
            <Settings2 /> Sozlamalar
          </button>
        </div>
        <div className="stats-grid">
          {statTiles.map((stat) => (
            <article className="stat-card min-w-0" key={stat.label}>
              <div className="min-w-0">
                <strong className="truncate">{stat.value}</strong>
                {stat.sub ? (
                  <span className="line-clamp-1 break-all text-[12px]" title={stat.sub}>
                    {stat.sub}
                  </span>
                ) : null}
                <span className="line-clamp-1">{stat.label}</span>
              </div>
              <div className={`stat-icon ${stat.color} shrink-0`}>{stat.icon}</div>
            </article>
          ))}
        </div>
      </section>

      {/* ── Ishlab chiqarish tizimi ── */}
      <section className="section-block workflow-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">{t.pipelineSteps}</span>
            <p>{t.pipelineStepsDesc}</p>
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
                  {isNext && <span className="next-badge">{t.stepNext}</span>}
                  {isComplete && (
                    <span className="next-badge" style={{ borderColor: '#1f8a5f', color: '#4ade80', background: '#0f2b1f' }}>
                      ✓ {t.stepDone}
                    </span>
                  )}
                  <p>{step.desc}</p>
                </div>
                <div className="workflow-footer">
                  <span>{isNext ? t.startBtn : t.stepOpen}</span>
                  <ChevronRight />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* ── Footer ── */}
      <footer className="dashboard-footer">
        <span>NurAuto Studio · AI bilan yaratilgan kontent</span>
        <span>
          <CircleHelp /> Yordam markazi
        </span>
      </footer>
    </motion.div>
  );
}