'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { usePipeline } from '@/context/PipelineContext';
import {
  X,
  Check,
  Play,
  ArrowUpRight,
  BarChart3,
  Video,
  Search,
  BrainCircuit,
  Lightbulb,
  FileText,
  ImageIcon,
  AudioLines,
  Camera,
  Clapperboard,
  UploadCloud,
  Settings,
} from 'lucide-react';
import { uz } from '@/lib/translations';

const navItems: Array<{
  href: string;
  label: string;
  icon: typeof BarChart3;
  badge?: boolean;
  checkKey?: 'youtube' | 'research' | 'analysis' | 'ideas' | 'script' | 'thumbnail' | 'voiceover' | 'image' | 'video' | 'upload';
}> = [
  { href: '/dashboard', label: 'Boshqaruv paneli', icon: BarChart3 },
  { href: '/dashboard/youtube', label: 'YouTube', icon: Video, badge: true, checkKey: 'youtube' },
  { href: '/dashboard/research', label: 'Tadqiqot', icon: Search, checkKey: 'research' },
  { href: '/dashboard/analysis', label: 'AI Tahlil', icon: BrainCircuit, checkKey: 'analysis' },
  { href: '/dashboard/ideas', label: "Video g'oyalar", icon: Lightbulb, checkKey: 'ideas' },
  { href: '/dashboard/script', label: 'Ssenariy', icon: FileText, checkKey: 'script' },
  { href: '/dashboard/thumbnail', label: 'Miniatyura', icon: ImageIcon, checkKey: 'thumbnail' },
  { href: '/dashboard/audio', label: 'Ovoz studiyasi', icon: AudioLines, checkKey: 'voiceover' },
  { href: '/dashboard/image', label: 'Vizual studiya', icon: Camera, checkKey: 'image' },
  { href: '/dashboard/video', label: 'Video studiya', icon: Clapperboard, checkKey: 'video' },
  { href: '/dashboard/upload', label: "YouTube'ga yuklash", icon: UploadCloud, checkKey: 'upload' },
  { href: '/dashboard/settings', label: 'Model sozlamalari', icon: Settings },
];

const stepComplete: Record<string, (p: ReturnType<typeof usePipeline>) => boolean> = {
  youtube: (p) => !!p.youtubeChannel,
  research: (p) => !!p.research,
  analysis: (p) => !!p.analysis,
  ideas: (p) => !!p.ideas,
  script: (p) => !!p.script,
  thumbnail: (p) => !!p.thumbnail,
  voiceover: (p) => !!p.voiceover,
  image: (p) => !!p.image,
  video: (p) => !!p.video,
  upload: (p) => !!p.upload,
};

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function Sidebar({ isOpen, onClose }: SidebarProps) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const pipeline = usePipeline();

  const doneCount = navItems.filter((s) => s.checkKey && stepComplete[s.checkKey]?.(pipeline)).length;

  return (
    <aside aria-label="Asosiy navigatsiya" className={`sidebar ${isOpen ? 'sidebar-open' : ''}`}>
      <div className="sidebar-top">
        <Link href="/dashboard" className="brand" onClick={onClose}>
          <div className="logo-mark">
            <Play className="w-4 h-4 fill-current" />
          </div>
          <span>{uz.common.appName}</span>
        </Link>
        <button type="button" onClick={onClose} aria-label="Menyuni yopish" className="icon-button mobile-close">
          <X />
        </button>
      </div>

      <div className="sidebar-section-label">{uz.sidebar.nav}</div>
      <nav className="nav-list" aria-label={uz.sidebar.nav}>
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.href;
          const isComplete = item.checkKey ? stepComplete[item.checkKey]?.(pipeline) : false;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onClose}
              aria-current={isActive ? 'page' : undefined}
              className={`nav-item ${isActive ? 'active' : ''}`}
            >
              {item.checkKey && isComplete ? <Check className="!text-emerald-400" /> : <Icon />}
              <span>{item.label}</span>
              {item.badge && <small>{doneCount}/10</small>}
            </Link>
          );
        })}
      </nav>

      <div className="sidebar-bottom">
        {user?.avatar ? (
          <img src={user.avatar} alt="" className="user-avatar object-cover" />
        ) : (
          <div className="user-avatar">{user?.name?.charAt(0)?.toUpperCase() ?? 'N'}</div>
        )}
        <div className="user-details">
          <strong>{user?.name}</strong>
          <span>{user?.email}</span>
        </div>
        <button onClick={() => logout()} className="logout-button" title="Chiqish" aria-label="Chiqish">
          <ArrowUpRight />
        </button>
      </div>
    </aside>
  );
}