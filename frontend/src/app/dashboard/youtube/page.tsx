'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { youtubeApi, authApi, isYouTubeConnected, setYouTubeConnected } from '@/lib/api';
import {
  clearToken,
  consumeOAuthHash,
  forwardCallbackToServer,
  expectedRedirectUri,
  fetchMyChannel,
  fetchMyVideos,
  googleClientId,
  loadToken,
  startGoogleOAuth,
} from '@/lib/youtube/oauth';
import { useSettings } from '@/context/SettingsContext';
import type { YouTubeChannel, YouTubeStats, YouTubeVideo } from '@/types';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { Unplug, Youtube, Eye, Video, ShieldCheck, Search, Check, ThumbsUp, MessageCircle } from 'lucide-react';
import { usePipeline } from '@/context/PipelineContext';
import { uz } from '@/lib/translations';
import StepHeader from '@/components/dashboard/StepHeader';
import StatTile from '@/components/dashboard/StatTile';
import NextStepCard from '@/components/dashboard/NextStepCard';
import { ACCENTS } from '@/components/dashboard/accents';
import { formatUzDate } from '@/lib/date';

const t = uz.youtube;
const red = ACCENTS.red;

const stagger = { hidden: {}, visible: { transition: { staggerChildren: 0.06 } } };
const fadeUp = {
  hidden: { opacity: 0, y: 14 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] as [number, number, number, number] } },
};

const PLACEHOLDER_THUMB = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" fill="#121218"><rect width="320" height="180"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#3f3f46" font-family="sans-serif" font-size="14">Video</text></svg>');

export default function YouTubePage() {
  const [channel, setChannel] = useState<YouTubeChannel | null>(null);
  const [stats, setStats] = useState<YouTubeStats | null>(null);
  const [videos, setVideos] = useState<YouTubeVideo[]>([]);
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState('');
  const { setYoutubeChannel, setYoutubeVideos } = usePipeline();
  const { apiKeys, setApiKey } = useSettings();
  const [clientIdDraft, setClientIdDraft] = useState('');
  const [oauthChannel, setOauthChannel] = useState<string | null>(null);
  /** Server imkoniyatlari — YouTube'ni server orqali ulash mumkinmi */
  const [caps, setCaps] = useState<{ youtubeServerOAuth: boolean } | null>(null);

  const loadChannel = useCallback(async () => {
    try {
      setLoading(true);
      setError('');

      /**
       * Server OAuth'dan qaytish: `/backend/youtube/callback` bizni
       * `?youtube=connected` (yoki `?youtube=error&reason=…`) bilan qaytaradi.
       * Buni qabul qilmasak, ulash muvaffaqiyatli bo'lgani holda sahifa
       * "ulanmagan" bo'lib qolaverardi. Endi holatni belgilab, URL'ni tozalaymiz.
       */
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const yt = params.get('youtube');
        if (yt === 'connected') {
          setYouTubeConnected(true);
          toast.success('YouTube kanal muvaffaqiyatli ulandi');
        } else if (yt === 'error') {
          const reason = params.get('reason') ?? '';
          const xabar =
            reason === 'no_code' || reason === 'invalid_state'
              ? 'Google ruxsat bermadi yoki havola eskirgan — qaytadan urinib ko‘ring.'
              : reason === 'callback_failed'
                ? "Google javobini qabul qilib bo'lmadi. Client ID va redirect URI ni tekshiring."
                : 'Kanalni ulab bo‘lmadi — qaytadan urinib ko‘ring.';
          setError(xabar);
          toast.error(xabar, { duration: 9000 });
        }
        if (yt) {
          params.delete('youtube');
          params.delete('reason');
          const q = params.toString();
          window.history.replaceState({}, '', window.location.pathname + (q ? `?${q}` : ''));
        }
      }

      // Mahalliy "uzilgan" holati — backend bo'lmasa ham hurmat qilinadi
      if (!isYouTubeConnected()) {
        setChannel(null);
        setStats(null);
        setVideos([]);
        setYoutubeChannel(null);
        return;
      }
      // 0) Server oqimi: ?code=... kelsa backend callback'ga uzatamiz (client secret serverda)
      if (forwardCallbackToServer()) return;

      // 1) Google OAuth tokeni bo'lsa — haqiqiy kanal (backend shart emas)
      const hash = consumeOAuthHash();
      if (hash.error) {
        setError(hash.error);
        toast.error(hash.error, { duration: 9000 });
        return;
      }
      const hashConnected = hash.connected;
      const token = loadToken();
      if (hashConnected || token) {
        try {
          const info = await fetchMyChannel(token?.accessToken ?? '');
          const ch: YouTubeChannel = {
            channelId: info.channelId,
            channelName: info.channelName,
            channelHandle: info.channelHandle,
            thumbnail: info.thumbnail,
            subscriberCount: info.subscriberCount,
            connectedAt: new Date().toISOString(),
            tokenExpiry: token ? new Date(token.expiresAt).toISOString() : null,
          };
          setChannel(ch);
          setYoutubeChannel(ch);
          setOauthChannel(info.channelName);
          setStats({
            subscriberCount: info.subscriberCount,
            viewCount: info.viewCount,
            videoCount: info.videoCount,
          });
          try {
            const vids = await fetchMyVideos(token?.accessToken ?? '', info.channelId, 6);
            const channelVideos = vids.map((v) => ({
              id: v.id,
              title: v.title,
              description: v.description,
              thumbnail: v.thumbnail,
              publishedAt: v.publishedAt,
              viewCount: v.viewCount,
              likeCount: v.likeCount,
              commentCount: v.commentCount,
              duration: v.duration,
            }));
            setVideos(channelVideos);
            setYoutubeVideos(channelVideos);
          } catch {
            /* videolar ixtiyoriy */
          }
          if (hashConnected) toast.success('YouTube kanal Google hisobi bilan ulandi!');
          return;
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Kanal olinmadi';
          setError(message);
          toast.error(message, { duration: 9000 });
          return;
        }
      }

      const ch = await youtubeApi.getChannel();
      setChannel(ch);
      setYoutubeChannel(ch);
      try {
        const st = await youtubeApi.getStats();
        setStats(st);
      } catch {}
      try {
        const vids = await youtubeApi.getVideos(6);
        setVideos(vids);
        setYoutubeVideos(vids);
      } catch {}
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load';
      if (msg.includes('404') || msg.includes('No YouTube') || msg.includes('not found')) {
        setChannel(null);
        setYoutubeChannel(null);
      } else {
        setError(msg);
        toast.error(msg);
      }
    } finally {
      setLoading(false);
    }
  }, [setYoutubeChannel, setYoutubeVideos]);

  // Server imkoniyatlari: YouTube'ni server orqali ulash mumkinmi?
  useEffect(() => {
    authApi.capabilities().then(setCaps).catch(() => {});
  }, []);

  useEffect(() => {
    loadChannel();
    const params = new URLSearchParams(window.location.search);
    if (params.get('youtube') === 'connected' || params.get('youtube') === 'demo') {
      setYouTubeConnected(true);
      toast.success('YouTube kanal ulandi!');
      window.history.replaceState({}, '', '/dashboard/youtube');
    } else if (params.get('youtube') === 'error') {
      toast.error('YouTube ulanishda xatolik. Qayta urinib ko\'ring.');
      window.history.replaceState({}, '', '/dashboard/youtube');
    }
  }, [loadChannel]);

  /**
   * Kanalni ulash.
   *
   * MUHIM: avval server oqimi sinaladi (`/backend/youtube/connect`) — u
   * `GOOGLE_CLIENT_SECRET` ni serverda saqlaydi va refresh_token bilan
   * kanalni doimiy ulaydi. Client ID brauzerdan ham yuboriladi (zaxira yo'l).
   *
   * Ilgari bu yerda `serverFlowAvailable()` faqat brauzerdagi client ID ga
   * qarab `true` qaytarardi va server sozlanmagan bo'lsa `window.location`
   * hech qachon o'zgarmasdi — tugma "Google ga yo'naltirilmoqda…" da abadiy
   * qotib qolardi. Endi har bir qadam natijasi tekshiriladi va xato bo'lsa
   * tugma bo'shatilib, aniq yo'l ko'rsatiladi.
   */
  const handleConnect = async () => {
    const clientId = (clientIdDraft.trim() || apiKeys.googleClientId || googleClientId()).trim();
    setConnecting(true);
    setError('');

    // 1) Server oqimi — faqat serverda GOOGLE_CLIENT_ID + SECRET bo'lsa ishlaydi.
    //    Buni oldindan bilamiz (`capabilities`), shuning uchun behuda urinmaymiz:
    //    aks holda foydalanuvchi Google'ning `redirect_uri_mismatch` xatosiga
    //    tushib qolardi (server hali sozlanmagan bo'lsa redirect localhost'ga ketadi).
    if (!caps) {
      authApi.capabilities().then(setCaps).catch(() => {});
    }
    if (caps?.youtubeServerOAuth) {
      try {
        const { authUrl } = await youtubeApi.getConnectUrl();
        if (authUrl) {
          window.location.href = authUrl;
          return;
        }
      } catch (err) {
        console.warn('Server OAuth ishlamadi:', err);
      }
    }

    // 2) Brauzer oqimi — client ID yetarli (client secret kerak emas)
    if (clientId) {
      try {
        setYouTubeConnected(true);
        if (startGoogleOAuth(clientId)) return;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Google ulanishini boshlab bo‘lmadi';
        setError(message);
        toast.error(message);
        setConnecting(false);
        return;
      }
    }

    // 3) Hech biri ishlamadi — aniq yo'l ko'rsatamiz
    setConnecting(false);
    const sabab = clientId
      ? 'Google Client ID qabul qilinmadi. Uni Google Cloud → Credentials dan qayta tekshiring.'
      : "Kanal ulash uchun Google Client ID kerak: quyidagi maydonga qo'ying (yoki Sozlamalar → Ulanishlar). Client ID bepul va 2 daqiqada olinadi.";
    setError(sabab);
    toast.error(sabab);
  };

  const handleDisconnect = async () => {
    if (!confirm(t.disconnectConfirm)) return;
    // Backend bo'lmasa ham uzish ishlaydi: avval lokal holat, keyin server (best-effort)
    setYouTubeConnected(false);
    clearToken();
    setOauthChannel(null);
    setChannel(null);
    setStats(null);
    setVideos([]);
    setYoutubeChannel(null);
    setYoutubeVideos([]);
    setError('');
    toast.success('YouTube uzildi');
    try {
      await youtubeApi.disconnect();
    } catch {
      /* jim — lokal holat allaqachon tozalandi */
    }
  };

  // ── Loading ──
  if (loading) {
    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mx-auto max-w-lg">
        <div className="card space-y-4 p-8">
          <div className="mx-auto h-16 w-16 animate-pulse rounded-2xl bg-red-500/[0.08]" />
          <div className="mx-auto h-5 w-2/3 animate-pulse rounded-lg bg-white/[0.04]" />
          <div className="mx-auto h-4 w-1/2 animate-pulse rounded-lg bg-white/[0.03]" />
          <div className="mt-4 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="flex items-center gap-3">
                <div className="h-5 w-5 animate-pulse rounded-full bg-white/[0.04]" />
                <div className="h-3 flex-1 animate-pulse rounded bg-white/[0.03]" />
              </div>
            ))}
          </div>
        </div>
      </motion.div>
    );
  }

  // ── Not connected ──
  if (!channel) {
    return (
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mx-auto max-w-2xl space-y-8">
        <StepHeader
          kicker={t.step1}
          step="01"
          title={t.connectTitle}
          desc={t.connectDesc}
          color={red}
        />

        <div className="card card-gradient-border py-8!">
          <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-red-500/[0.08] border border-red-500/[0.14]" style={{ boxShadow: '0 12px 40px rgba(251,113,133,0.12)' }}>
            <Youtube size={28} color={red} />
          </div>

          {error && (
            <div className="mb-5 rounded-xl border border-red-500/15 bg-red-500/[0.06] px-4 py-3 text-[13px] text-red-300">{error}</div>
          )}

          <div className="mb-8 space-y-3.5">
            {t.benefits.map((item) => (
              <div key={item} className="flex items-center gap-3 text-[13px] text-[var(--text-secondary)]">
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald-400/10 text-emerald-300">
                  <Check size={11} strokeWidth={3} />
                </span>
                {item}
              </div>
            ))}
          </div>

          <motion.button
            onClick={handleConnect}
            disabled={connecting}
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.98 }}
            className="btn w-full min-h-[50px]"
            style={{
              background: `linear-gradient(135deg, ${red}, #e11d48)`,
              color: '#fff',
              boxShadow: `0 10px 32px ${red}33`,
            }}
          >
            {connecting ? (
              <span className="flex items-center justify-center gap-2">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                {t.connectBtnLoading}
              </span>
            ) : (
              <>
                <Youtube size={17} /> {t.connectBtn}
              </>
            )}
          </motion.button>

          {error && (
            <p className="mt-3 rounded-lg border border-amber-500/25 bg-amber-500/[0.07] px-3 py-2 text-[11.5px] leading-relaxed text-amber-200">
              {caps && !caps.youtubeServerOAuth && !googleClientId()
                ? "Kanal ulash hozircha sozlanmagan. Bu sizning xatongiz emas — sayt egasi Google OAuth'ni yoqishi kerak. " +
                  "Bunga qadar barcha boshqa bo'limlar (ssenariy, kadr, montaj, ovoz) to'liq ishlaydi."
                : error}
            </p>
          )}

          <p className="mt-4 text-center text-[11px] text-[var(--text-muted)]">{t.oauthInfo}</p>

          {/*
            Google OAuth client ID formasi.
            MUHIM: Client ID — bu SAYT EGASINING sozlamasi (serverda GOOGLE_CLIENT_ID
            env orqali turadi). Mijoz undan hech narsa kiritmasligi kerak.
            Shuning uchun forma faqat server sozlanmagan holatda va yig'ilgan
            holatda ko'rsatiladi — asosiy yo'l emas, "ilg'or" zaxira yo'l.
          */}
          {!caps?.youtubeServerOAuth && (
          <details className="mt-5 rounded-xl border border-[#232329] bg-[#0c0c11] p-3 text-left">
            <summary className="cursor-pointer text-[11.5px] font-bold text-white">
              Ilg‘or: o‘zingizning Google loyihangiz bilan ulash
            </summary>
            <div className="mt-2 space-y-2">
            <p className="text-[10.5px] leading-relaxed text-[var(--text-tertiary)]">
              1) Google Cloud → <b className="text-white">Credentials → Create credentials → OAuth client ID</b> →{' '}
              <b className="text-white">Web application</b>
              <br />
              2) <b className="text-white">Authorized redirect URIs</b> ga shu manzilni aynan qo‘ying:
              <br />
              <code className="mt-1 inline-block break-all rounded bg-[#141417] px-1.5 py-0.5 font-mono text-[10px] text-[#facc15]">
                {expectedRedirectUri()}
              </code>
              <br />
              3) Client ID ni quyiga qo‘ying. <b className="text-white">Client secret kerak emas</b> — brauzer uni
              ishlatmaydi (u faqat serverda turadi).
            </p>
            <div className="flex flex-wrap gap-2">
              <input
                value={clientIdDraft || apiKeys.googleClientId}
                onChange={(e) => {
                  setClientIdDraft(e.target.value);
                  setApiKey('googleClientId', e.target.value.trim());
                }}
                placeholder="1234567890-abc…apps.googleusercontent.com"
                className="field-input flex-1 font-mono text-[11.5px]"
                autoComplete="off"
              />
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(expectedRedirectUri());
                  toast.success('Redirect URI nusxalandi');
                }}
                className="btn-ghost-dark inline-flex items-center gap-1.5"
              >
                URI nusxalash
              </button>
              <a
                href="https://console.cloud.google.com/apis/credentials"
                target="_blank"
                rel="noopener noreferrer"
                className="btn-ghost-dark inline-flex items-center gap-1.5"
              >
                Google Cloud ↗
              </a>
            </div>
            </div>
          </details>
          )}

          <div className="mt-3 rounded-xl border border-[#facc15]/25 bg-[#facc15]/[0.04] p-3 text-left">
            <p className="text-[11.5px] font-bold text-white">
              Kanal ulamasdan ham ishlata olasiz <span className="text-[#facc15]">(bepul)</span>
            </p>
            <p className="mt-0.5 text-[10.5px] leading-relaxed text-[var(--text-tertiary)]">
              Ssenariy, kadr rejasi, montaj va ovoz — hammasi kalitsiz ishlaydi.
              Faqat <b className="text-white">o&apos;z kanalingiz statistikasi</b> uchun YouTube Data API kaliti kerak
              (bepul, Google Cloud&apos;da 2 daqiqada olinadi).
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Link href="/dashboard/insights" className="btn-ghost-dark inline-flex items-center gap-1.5">
                <Search size={13} /> Kanal tahlili (kalit bilan)
              </Link>
              <Link href="/dashboard/settings" className="btn-ghost-dark inline-flex items-center gap-1.5">
                Kalit qo&apos;shish
              </Link>
            </div>
          </div>
        </div>
      </motion.div>
    );
  }

  // ── Connected ──
  const tokenActive = channel.tokenExpiry ? new Date(channel.tokenExpiry) > new Date() : true;
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mx-auto max-w-5xl space-y-6">
      <StepHeader
        kicker={`${t.step1} · ${t.connected}`}
        step="01"
        color={red}
        title={channel.channelName}
        desc={
          <span className="break-all">
            {channel.channelHandle ? `@${channel.channelHandle} · ${channel.channelId}` : channel.channelId}
          </span>
        }
        actions={
          <button onClick={handleDisconnect} className="btn btn-danger btn-sm">
            <Unplug size={14} /> {uz.common.disconnect}
          </button>
        }
      />

      {/* Channel banner */}
      <motion.div
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.08, duration: 0.4 }}
        className="card-gradient-border card flex flex-col items-start gap-5 py-6! sm:flex-row sm:items-center"
      >
        {channel.thumbnail ? (
          <img
            src={channel.thumbnail}
            alt=""
            className="h-16 w-16 rounded-2xl border-2 border-white/[0.08] object-cover"
            onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
          />
        ) : (
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-red-500 to-rose-600 text-[26px] font-bold text-white shadow-lg shadow-red-500/20">
            {channel.channelName.charAt(0)}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-red-400/80">{t.statsTitle}</p>
          <p className="mt-0.5 break-words text-[14px] text-[var(--text-secondary)]">
            {channel.subscriberCount.toLocaleString()} obunachi
            {channel.connectedAt ? ` · Ulangan: ${formatUzDate(channel.connectedAt)}` : ''}
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <span className={`badge text-[10px] ${tokenActive ? 'badge-success' : 'badge-danger'}`}>
              <ShieldCheck size={11} /> {tokenActive ? t.active : t.expired}
            </span>
            {channel.tokenExpiry && (
              <span className="badge badge-neutral text-[10px]">
                {t.tokenStatus}: {formatUzDate(channel.tokenExpiry)}
              </span>
            )}
          </div>
        </div>
      </motion.div>

      {/* Stats grid */}
      <motion.div variants={stagger} initial="hidden" animate="visible" className="grid grid-cols-1 min-[480px]:grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <motion.div variants={fadeUp}>
          <StatTile
            icon={<Youtube size={19} />}
            color={red}
            label={t.subscribers}
            value={(stats?.subscriberCount ?? channel.subscriberCount).toLocaleString()}
          />
        </motion.div>
        <motion.div variants={fadeUp}>
          <StatTile
            icon={<Eye size={19} />}
            color="#a78bfa"
            label={t.views}
            value={(stats?.viewCount ?? 0).toLocaleString()}
            sub={!stats ? '—' : undefined}
          />
        </motion.div>
        <motion.div variants={fadeUp}>
          <StatTile
            icon={<Video size={19} />}
            color="#22d3ee"
            label={t.videos}
            value={(stats?.videoCount ?? videos.length).toLocaleString()}
          />
        </motion.div>
        <motion.div variants={fadeUp}>
          <StatTile
            icon={<ShieldCheck size={19} />}
            color={tokenActive ? '#34d399' : '#fb7185'}
            label={t.tokenStatus}
            value={tokenActive ? t.active : t.expired}
            sub={channel.tokenExpiry ? formatUzDate(channel.tokenExpiry) : undefined}
          />
        </motion.div>
      </motion.div>

      {/* Recent videos */}
      {videos.length > 0 && (
        <div className="space-y-4">
          <p className="section-eyebrow mb-0">{t.recentVideos}</p>
          <motion.div variants={stagger} initial="hidden" animate="visible" className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 md:grid-cols-3">
            {videos.map((v) => (
              <motion.div key={v.id} variants={fadeUp} whileHover={{ y: -3 }} className="card card-hover overflow-hidden p-0!">
                <img
                  src={v.thumbnail || PLACEHOLDER_THUMB}
                  alt=""
                  className="aspect-video w-full border-b border-white/[0.04] object-cover"
                  onError={(e) => { (e.target as HTMLImageElement).src = PLACEHOLDER_THUMB; }}
                />
                <div className="p-4">
                  <h4 className="line-clamp-2 text-[13px] font-medium leading-snug text-white">{v.title}</h4>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-tertiary)]">
                    <span className="inline-flex items-center gap-1"><Eye size={11} /> {(v.viewCount ?? 0).toLocaleString()}</span>
                    <span className="inline-flex items-center gap-1 text-[#f87171]"><ThumbsUp size={11} /> {(v.likeCount ?? 0).toLocaleString()}</span>
                    <span className="inline-flex items-center gap-1 text-[#60a5fa]"><MessageCircle size={11} /> {(v.commentCount ?? 0).toLocaleString()}</span>
                    <span className="ml-auto rounded-md bg-white/[0.04] px-1.5 py-0.5 font-mono break-all">{v.duration}</span>
                  </div>
                </div>
              </motion.div>
            ))}
          </motion.div>
        </div>
      )}

      <NextStepCard
        color={ACCENTS.cyan}
        icon={<Search size={19} />}
        title={t.nextStep}
        desc={t.nextStepDesc}
        cta={uz.research.selectNiche}
        href="/dashboard/research"
        delay={0.3}
      />
    </motion.div>
  );
}
