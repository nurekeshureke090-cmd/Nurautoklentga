'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { authApi } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { usePipeline } from '@/context/PipelineContext';
import { useSettings } from '@/context/SettingsContext';
import { getUI } from '@/lib/i18n';
import {
  X,
  Check,
  Play,
  ArrowUpRight,
  FolderKanban,
  Clapperboard,
  Settings,
  FileText,
  Camera,
  AudioLines,
  ImageIcon,
  Video,
  Search,
  BrainCircuit,
  Lightbulb,
  UploadCloud,
  Crown,
  Layers,
  Film,
  BarChart3,
  Radar,
  Sparkles,
} from 'lucide-react';

type CheckKey = 'youtube' | 'research' | 'analysis' | 'ideas' | 'script' | 'thumbnail' | 'voiceover' | 'image' | 'video' | 'upload';

interface NavItem {
  href: string;
  label: string;
  icon: typeof FolderKanban;
  checkKey?: CheckKey;
}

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
  const { user, logout, login } = useAuth();
  const [googleReady, setGoogleReady] = useState(false);
  useEffect(() => { let active=true; void authApi.capabilities().then(c => { if(active) setGoogleReady(c?.googleLogin === true); }); return () => { active=false; }; }, []);
  const pipeline = usePipeline();
  const { language } = useSettings();
  const t = getUI(language);

  const groups: Array<{ title: string; items: NavItem[] }> = [
    {
      title: t.projects,
      items: [
        { href: '/dashboard', label: t.projects, icon: FolderKanban },
        { href: '/dashboard/studio', label: 'Yagona ish joyi', icon: Sparkles },
      ],
    },
    {
      title: t.scenePlan,
      items: [
        { href: '/dashboard/scenes', label: t.scenePlan, icon: Layers },
        { href: '/dashboard/script', label: 'Ssenariy', icon: FileText, checkKey: 'script' },
        { href: '/dashboard/image', label: 'Vizual studiya', icon: Camera, checkKey: 'image' },
        { href: '/dashboard/voices', label: 'Ovoz yaratish', icon: AudioLines },
        { href: '/dashboard/audio', label: 'Ovoz studiyasi', icon: AudioLines, checkKey: 'voiceover' },
        { href: '/dashboard/thumbnail', label: 'Miniatyura', icon: ImageIcon, checkKey: 'thumbnail' },
      ],
    },
    {
      title: t.montage,
      items: [
        { href: '/dashboard/montage', label: t.montage, icon: Clapperboard },
        { href: '/dashboard/video', label: 'Video generatsiya', icon: Film, checkKey: 'video' },
        { href: '/dashboard/upload', label: "YouTube'ga yuklash", icon: UploadCloud, checkKey: 'upload' },
      ],
    },
    {
      title: 'Tadqiqot',
      items: [
        { href: '/dashboard/youtube', label: 'YouTube', icon: Video, checkKey: 'youtube' },
        { href: '/dashboard/research', label: 'Tadqiqot', icon: Search, checkKey: 'research' },
        { href: '/dashboard/insights', label: 'Kanal tahlili', icon: BarChart3 },
        { href: '/dashboard/radar', label: 'Nisha radari', icon: Radar },
        { href: '/dashboard/analysis', label: 'AI Tahlil', icon: BrainCircuit, checkKey: 'analysis' },
        { href: '/dashboard/ideas', label: "Video g'oyalar", icon: Lightbulb, checkKey: 'ideas' },
      ],
    },
    {
      title: t.settings,
      items: [{ href: '/dashboard/settings', label: t.settings, icon: Settings }],
    },
  ];

  return (
    <aside aria-label="Asosiy navigatsiya" className={`sidebar ${isOpen ? 'sidebar-open' : ''}`}>
      <div className="sidebar-top">
        <Link href="/dashboard" className="brand" onClick={onClose}>
          <div className="logo-mark">
            <Play className="w-4 h-4 fill-current" />
          </div>
          <span>NurAuto</span>
        </Link>
        <button type="button" onClick={onClose} aria-label="Menyuni yopish" className="icon-button mobile-close">
          <X />
        </button>
      </div>

      <div className="overflow-y-auto flex-1">
        {groups.map((group) => (
          <div key={group.title}>
            <div className="sidebar-section-label">{group.title}</div>
            <nav className="nav-list" aria-label={group.title}>
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = pathname === item.href || (item.href === '/dashboard' && pathname === '/dashboard');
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
                  </Link>
                );
              })}
            </nav>
          </div>
        ))}
      </div>

      <div className="p-3">
        <Link
          href="/dashboard/settings"
          onClick={onClose}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#facc15] px-4 py-3 text-[13px] font-extrabold text-[#0c0c11] transition hover:brightness-110"
        >
          <Crown size={16} />
          {t.tariff}
        </Link>
      </div>

      {user?.googleId === 'guest-user' && googleReady && <button type="button" className="mx-3 mb-2 rounded-lg border border-white/20 px-3 py-2 text-sm text-white" onClick={login}>Google orqali shaxsiy hisobga kirish</button>}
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
