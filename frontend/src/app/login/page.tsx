'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { motion } from 'framer-motion';
import { Play, ShieldCheck, ArrowLeft, AlertTriangle, LifeBuoy } from 'lucide-react';
import { uz } from '@/lib/translations';
import { setRememberPreference, setAccessToken } from '@/lib/security';
import { authApi } from '@/lib/api';
import { logClientError } from '@/lib/clientErrorLogger';

const LOGIN_ERRORS: Record<string, string> = {
  access_denied:
    'Google ruxsat bermadi (403 access_denied). Ilova hozir "Testing" rejimida — Google Cloud Console\'da ilovani "Publish" qiling yoki hisobingizni Test users\'ga qo\'shing.',
  authentication_failed: 'Autentifikatsiya amalga oshmadi. Qayta urinib ko\'ring.',
};

export default function LoginPage() {
  const { login, isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [remember, setRemember] = useState(true);
  const [loginError, setLoginError] = useState('');
  // Server qaysi kirish usullarini qo'llab-quvvatlaydi
  const [caps, setCaps] = useState<{ guestMode: boolean; googleLogin: boolean } | null>(null);
  const [guestLoading, setGuestLoading] = useState(false);

  // Mehmon rejimida sessiya avtomatik ochiladi — bu sahifa ko'rsatilmaydi
  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      router.replace('/dashboard');
    }
  }, [isLoading, isAuthenticated, router]);

  useEffect(() => {
    authApi.capabilities().then(setCaps);
  }, []);

  /** Mehmon sifatida kirish — Google sozlanmagan bo'lsa yagona yo'l */
  const enterAsGuest = async () => {
    setGuestLoading(true);
    try {
      const token = await authApi.guestLogin();
      if (token) {
        setAccessToken(token);
        window.location.href = '/dashboard';
        return;
      }
      setLoginError("Mehmon rejimi o'chirilgan. Serverda GUEST_MODE=true qiling.");
    } finally {
      setGuestLoading(false);
    }
  };

  useEffect(() => {
    try {
      const err = new URLSearchParams(window.location.search).get('error');
      if (err) {
        const msg = LOGIN_ERRORS[err] ?? `Kirishda xatolik: ${err}`;
        setLoginError(msg);
        logClientError(`Login error: ${err}`, { level: 'warn' });
      }
    } catch {
      // ignore
    }
  }, []);

  const handleRemember = (checked: boolean) => {
    setRemember(checked);
    setRememberPreference(checked);
  };

  return (
    <main className="relative flex min-h-dvh flex-col items-center overflow-hidden bg-[#09090b]">
      {/* ── Ambient neon glows ── */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute left-1/2 top-[-220px] h-[420px] w-[min(820px,95%)] -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse_60%_50%_at_50%_0%,rgba(157,78,240,0.20),transparent_70%)]" />
        <div className="absolute right-[-140px] top-[30%] h-[300px] w-[300px] rounded-full bg-[#ec4899]/10 blur-[100px]" />
        <div className="absolute bottom-[-180px] left-[-120px] h-[320px] w-[320px] rounded-full bg-[#8b5cf6]/10 blur-[110px]" />
        <div className="absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.035)_1px,transparent_1px)] [background-size:26px_26px] [mask-image:radial-gradient(ellipse_60%_60%_at_50%_45%,black,transparent)]" />
      </div>

      {/* ── Top hairline ── */}
      <div aria-hidden className="absolute left-0 right-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#a855f7]/60 to-transparent" />

      <div className="relative z-10 flex w-full max-w-[440px] flex-1 flex-col items-center justify-center px-5 pb-5 pt-10">
        {/* ── Login error banner + support link ── */}
        {loginError && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-5 w-full rounded-2xl border border-red-500/25 bg-red-500/[0.07] px-5 py-4"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle size={17} className="mt-0.5 shrink-0 text-red-400" />
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-red-300">Kirish amalga oshmadi</p>
                <p className="mt-1 text-[12px] leading-relaxed text-[#c9a3a3]">{loginError}</p>
                <Link
                  href="/support"
                  className="mt-2.5 inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#ec4899] no-underline transition-colors hover:text-[#f472b6]"
                >
                  <LifeBuoy size={13} />
                  Muammo yuzasidan xabar berish →
                </Link>
              </div>
            </div>
          </motion.div>
        )}

        {/* ── Brand ── */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: 'easeOut' }}
          className="mb-9 flex flex-col items-center gap-3"
        >
          <div className="relative">
            <div aria-hidden className="absolute -inset-2 rounded-full bg-[#a855f7]/25 blur-lg" />
            <div className="logo-mark relative" style={{ width: 50, height: 50 }}>
              <Play className="h-5 w-5 fill-current" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[22px] font-extrabold tracking-[-0.03em] text-white">{uz.common.appName}</span>
          </div>
        </motion.div>

        {/* ── Card ── */}
        <motion.div
          initial={{ opacity: 0, y: 16, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.45, delay: 0.08, ease: 'easeOut' }}
          className="w-full"
        >
          <div
            className="rounded-[22px] p-[1px]"
            style={{
              background: 'linear-gradient(165deg, rgba(190,86,255,0.55), rgba(255,255,255,0.08) 28%, rgba(255,255,255,0.03) 62%, rgba(236,72,153,0.45))',
            }}
          >
            <div className="rounded-[21px] bg-[#0f0f13]/95 px-7 py-9 shadow-[0_24px_70px_rgba(0,0,0,0.55)] sm:px-9">
              {/* Eyebrow */}
              <div className="flex items-center justify-center gap-2.5">
                <span className="h-px w-6 bg-gradient-to-r from-transparent to-[#a855f7]/70" />
                <p className="text-center text-[10px] font-extrabold uppercase tracking-[0.22em] text-[#ae6df7]">
                  {uz.login.secureTitle}
                </p>
                <span className="h-px w-6 bg-gradient-to-l from-transparent to-[#ec4899]/70" />
              </div>

              <h1 className="mt-4 text-center text-[26px] font-extrabold leading-tight tracking-[-0.03em] text-white">
                {uz.login.title}
              </h1>
              <p className="mx-auto mt-2.5 max-w-[290px] text-center text-[14px] leading-relaxed text-[#8f8f9c]">
                {uz.login.desc}
              </p>

              {/* Google button */}
              {caps && !caps.googleLogin ? (
                /* Google sozlanmagan — mehmon sifatida kirish */
                <motion.button
                  onClick={enterAsGuest}
                  disabled={guestLoading}
                  whileHover={guestLoading ? {} : { scale: 1.02, y: -1 }}
                  whileTap={guestLoading ? {} : { scale: 0.98 }}
                  className="mt-8 flex w-full cursor-pointer items-center justify-center gap-3 rounded-xl border-0 bg-white px-6 py-4 text-[15px] font-semibold text-[#191919] shadow-[0_10px_30px_rgba(255,255,255,0.10)] transition-shadow hover:shadow-[0_14px_36px_rgba(255,255,255,0.16)] disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {guestLoading ? uz.common.loading : 'Kirish →'}
                </motion.button>
              ) : (
              <motion.button
                onClick={() => { setIsLoggingIn(true); login(); }}
                disabled={isLoggingIn}
                whileHover={isLoggingIn ? {} : { scale: 1.02, y: -1 }}
                whileTap={isLoggingIn ? {} : { scale: 0.98 }}
                className="mt-8 flex w-full cursor-pointer items-center justify-center gap-3 rounded-xl border-0 bg-white px-6 py-4 text-[15px] font-semibold text-[#191919] shadow-[0_10px_30px_rgba(255,255,255,0.10)] transition-shadow hover:shadow-[0_14px_36px_rgba(255,255,255,0.16)] disabled:cursor-not-allowed disabled:opacity-70"
              >
                {isLoggingIn ? (
                  <span className="flex items-center gap-2.5">
                    <span className="h-[18px] w-[18px] rounded-full border-2 border-[#d0d0d0] border-t-[#4285F4]" style={{ animation: 'spin 0.8s linear infinite' }} />
                    {uz.common.loading}
                  </span>
                ) : (
                  <>
                    <svg width="20" height="20" viewBox="0 0 24 24">
                      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4" />
                      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                    </svg>
                    {uz.login.googleBtn} →
                  </>
                )}
              </motion.button>
              )}

              {/* Remember me — login saqlashga ruxsat */}
              <label className="mt-6 flex cursor-pointer items-start gap-3 rounded-xl border border-white/[0.04] bg-white/[0.02] px-4 py-3.5 transition-colors hover:border-white/[0.09]">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => handleRemember(e.target.checked)}
                  disabled={isLoggingIn}
                  className="mt-0.5 h-[18px] w-[18px] shrink-0 cursor-pointer appearance-none rounded-md border border-white/15 bg-white/[0.03] transition-all checked:border-transparent checked:bg-gradient-to-br checked:from-[#a855f7] checked:to-[#ec4899] disabled:cursor-not-allowed disabled:opacity-60"
                  style={{ ['--tw-ring-offset-width' as string]: '0px' }}
                />
                <span className="min-w-0">
                  <span className="block text-left text-[13px] font-medium text-white">{uz.login.rememberLabel}</span>
                  <span className="mt-0.5 block text-left text-[11px] leading-relaxed text-[#7d7d8a]">{uz.login.rememberHint}</span>
                </span>
              </label>

              {/* Secure note */}
              <div className="mt-4 flex items-start gap-3 rounded-xl border border-white/[0.04] bg-white/[0.02] px-4 py-3.5">
                <ShieldCheck size={16} className="mt-0.5 shrink-0 text-[#2ee59d]" />
                <p className="text-left text-[12px] leading-relaxed text-[#7d7d8a]">{uz.login.secureDesc}</p>
              </div>
            </div>
          </div>
        </motion.div>

      </div>

      {/* ── Back link ── */}
      <div className="relative z-10 flex w-full justify-center pb-7">
        <Link
          href="/"
          className="group flex items-center gap-1.5 text-[13px] font-medium text-[#6f6f7a] no-underline transition-colors hover:text-white"
        >
          <ArrowLeft size={15} className="transition-transform group-hover:-translate-x-0.5" />
          Bosh sahifa
        </Link>
      </div>
    </main>
  );
}
