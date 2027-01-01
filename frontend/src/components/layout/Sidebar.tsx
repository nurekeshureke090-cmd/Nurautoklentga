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
  PartyPopper,
  Gamepad2,
  Ghost,
  Map,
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
  // null = hali bilmaymiz; tugma baribir ko'rinadi, faqat bosilganda tekshiriladi
  const [googleReady, setGoogleReady] = useState<boolean | null>(null);
  const [googleHint, setGoogleHint] = useState(false);
  useEffect(() => {
    let active = true;
    void authApi.capabilities().then((c) => {
      if (active && c) setGoogleReady(c.googleLogin === true);
    });
    return () => { active = false; };
  }, []);
  const pipeline = usePipeline();
  const { language } = useSettings();
  const t = getUI(language);

  const groups: Array<{ title: string; items: NavItem[] }> = [
    {
      title: t.projects,
      items: [
        { href: '/dashboard', label: t.projects, icon: FolderKanban },
        { href: '/dashboard/studio', label: 'Yagona ish joyi', icon: Sparkles },
        { href: '/dashboard/alien-dance', label: 'Alien Dance', icon: PartyPopper },
        { href: '/dashboard/roblox', label: 'Roblox avto-montaj', icon: Gamepad2 },
        { href: '/dashboard/horror', label: "Qo'rqinchli 2D studiya", icon: Ghost },
        { href: '/dashboard/battles', label: '3D Historical Battles', icon: Map },
        { href: '/dashboard/pov-survival', label: 'POV Survival Studio', icon: Radar },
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
        { href: '/dashboard/docu', label: 'Tarix montaj', icon: Map },
        { href: '/dashboard/video', label: 'Video generatsiya', icon: Film, checkKey: 'video' },
        { href: '/dashboard/upload', label: "YouTube'ga yuklash", icon: UploadCloud, checkKey: 'upload' },
      ],
    },
    {
      title: 'Avtomatlashtirish',
      items: [
        { href: '/dashboard/autopilot', label: 'AutoPilot', icon: Sparkles },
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

      {user?.googleId === 'guest-user' && (
        <div className="mx-3 mb-3 space-y-1.5">
          <button
            type="button"
            onClick={() => {
              if (googleReady === false) {
                setGoogleHint(true);
                return;
              }
              login();
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-[13px] font-bold text-[#1f1f1f] transition hover:brightness-95"
          >
            <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
            Google orqali kirish
          </button>
          {googleHint && (
            <p className="text-[11px] leading-snug text-amber-300">
              Bu saytda Google kirish yoqilmagan: serverda GOOGLE_CLIENT_ID va GOOGLE_CLIENT_SECRET yo&apos;q.
            </p>
          )}
        </div>
      )}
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

