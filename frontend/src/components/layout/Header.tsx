'use client';

import { Bell, Menu } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { usePipeline } from '@/context/PipelineContext';
import { uz } from '@/lib/translations';

import { formatUzDate } from '@/lib/date';

const routeNames: Record<string, string> = {
  dashboard: 'Boshqaruv paneli',
  youtube: 'YouTube ulash',
  research: 'Tadqiqot',
  analysis: 'AI Tahlil',
  ideas: 'Video g\'oyalar',
  script: 'Ssenariy generatori',
  thumbnail: 'Miniatyura loyihachi',
  audio: 'Ovoz studiyasi',
  image: 'Vizual studiya',
  video: 'Video studiya',
  upload: "YouTube'ga yuklash",
};

const STEP_CHECKS: Array<(p: ReturnType<typeof usePipeline>) => boolean> = [
  (p) => !!p.youtubeChannel,
  (p) => !!p.research,
  (p) => !!p.analysis,
  (p) => !!p.ideas,
  (p) => !!p.script,
  (p) => !!p.thumbnail,
  (p) => !!p.voiceover,
  (p) => !!p.image,
  (p) => !!p.video,
  (p) => !!p.upload,
];

export default function Header({ onMenuToggle, isMenuOpen = false }: { onMenuToggle: () => void; isMenuOpen?: boolean }) {
  const pathname = usePathname();
  const pipeline = usePipeline();

  const segments = pathname.split('/').filter(Boolean);
  const currentSection = segments[segments.length - 1] ?? 'dashboard';
  const pageTitle = routeNames[currentSection] ?? 'Boshqaruv paneli';
  const doneCount = STEP_CHECKS.filter((check) => check(pipeline)).length;

  return (
    <header className="topbar">
      <div className="topbar-title">
        <span>{uz.header.studio}</span>
        <h1>{pageTitle}</h1>
      </div>

      <div className="topbar-actions">
        <div className="status-pill" title={uz.header.progress}>
          <span className="status-dot" />
          <span>{uz.header.progress}</span>
          <b>{doneCount}/10</b>
        </div>
        <time>{formatUzDate(new Date())}</time>
        <button type="button" className="notification-button" aria-label="Bildirishnomalar">
          <Bell />
        </button>
        <button
          type="button"
          onClick={onMenuToggle}
          aria-label="Menyuni ochish"
          aria-expanded={isMenuOpen}
          className="mobile-menu icon-button"
        >
          <Menu />
        </button>
      </div>
    </header>
  );
}