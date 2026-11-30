'use client';

import { useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  Play,
  LifeBuoy,
  Send,
  Bug,
  LogIn,
  Youtube,
  Lightbulb,
  MessageCircle,
  CheckCircle2,
  AlertTriangle,
  ArrowLeft,
  ShieldCheck,
} from 'lucide-react';
import { uz } from '@/lib/translations';
import { getAccessToken } from '@/lib/security';
import { logClientError } from '@/lib/clientErrorLogger';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4502';

const CATEGORIES = [
  { value: 'general', label: 'Umumiy savol', icon: MessageCircle, color: '#a855f7' },
  { value: 'bug', label: 'Xatolik topdim', icon: Bug, color: '#ef4444' },
  { value: 'login', label: 'Kirish muammosi', icon: LogIn, color: '#3b82f6' },
  { value: 'youtube', label: 'YouTube ulash', icon: Youtube, color: '#ff0000' },
  { value: 'feature', label: 'Taklif berish', icon: Lightbulb, color: '#f59e0b' },
] as const;

type Status = 'idle' | 'sending' | 'success' | 'error';

export default function SupportPage() {
  const [category, setCategory] = useState<string>('general');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const [errorMsg, setErrorMsg] = useState('');

  const charCount = message.length;
  const valid = message.trim().length >= 5 && charCount <= 4000;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid || status === 'sending') return;

    setStatus('sending');
    setErrorMsg('');

    try {
      const token = getAccessToken();
      const res = await fetch(`${API_BASE}/support/contact`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ email, subject, category, message }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Xabar yuborilmadi');
      }

      setStatus('success');
    } catch (err) {
      setStatus('error');
      setErrorMsg(err instanceof Error ? err.message : 'Xabar yuborilmadi. Internetni tekshirib, qayta urinib ko\'ring.');
      logClientError('Support form submit failed', {
        stack: err instanceof Error ? err.stack : undefined,
        level: 'warn',
      });
    }
  };

  return (
    <main className="relative flex min-h-dvh flex-col overflow-hidden bg-[#09090b]">
      {/* ── Ambient neon glows ── */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute left-1/2 top-[-220px] h-[420px] w-[min(820px,95%)] -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse_60%_50%_at_50%_0%,rgba(157,78,240,0.20),transparent_70%)]" />
        <div className="absolute right-[-140px] top-[35%] h-[300px] w-[300px] rounded-full bg-[#ec4899]/10 blur-[100px]" />
        <div className="absolute bottom-[-180px] left-[-120px] h-[320px] w-[320px] rounded-full bg-[#8b5cf6]/10 blur-[110px]" />
        <div className="absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.035)_1px,transparent_1px)] [background-size:26px_26px] [mask-image:radial-gradient(ellipse_60%_60%_at_50%_45%,black,transparent)]" />
      </div>
      <div aria-hidden className="absolute left-0 right-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#a855f7]/60 to-transparent" />

      <div className="relative z-10 mx-auto flex w-full max-w-[560px] flex-1 flex-col justify-center px-5 py-10">
        {/* ── Brand ── */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: 'easeOut' }}
          className="mb-8 flex flex-col items-center gap-3"
        >
          <div className="relative">
            <div aria-hidden className="absolute -inset-2 rounded-full bg-[#a855f7]/25 blur-lg" />
            <div className="logo-mark relative" style={{ width: 46, height: 46 }}>
              <Play className="h-4.5 w-4.5 fill-current" />
            </div>
          </div>
          <span className="text-[20px] font-extrabold tracking-[-0.03em] text-white">{uz.common.appName}</span>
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
              background:
                'linear-gradient(165deg, rgba(190,86,255,0.55), rgba(255,255,255,0.08) 28%, rgba(255,255,255,0.03) 62%, rgba(236,72,153,0.45))',
            }}
          >
            <div className="rounded-[21px] bg-[#0f0f13]/95 px-6 py-8 shadow-[0_24px_70px_rgba(0,0,0,0.55)] sm:px-8">
              {status === 'success' ? (
                /* ── Success state ── */
                <div className="flex flex-col items-center py-6 text-center">
                  <motion.div
                    initial={{ scale: 0.6, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: 'spring', stiffness: 260, damping: 18 }}
                    className="grid h-16 w-16 place-items-center rounded-full bg-[#2ee59d]/10 shadow-[0_0_40px_rgba(46,229,157,0.25)]"
                  >
                    <CheckCircle2 size={30} className="text-[#2ee59d]" />
                  </motion.div>
                  <h1 className="mt-5 text-[22px] font-extrabold tracking-[-0.03em] text-white">
                    Xabaringiz yuborildi!
                  </h1>
                  <p className="mt-2 max-w-[340px] text-[13.5px] leading-relaxed text-[#8f8f9c]">
                    Tashbek! Xabaringiz qabul qilindi va jamoamizga yetkazildi. Tez orada siz bilan bog\'lanamiz.
                  </p>
                  <Link
                    href="/"
                    className="mt-7 inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3 text-[14px] font-semibold text-[#191919] no-underline transition-transform hover:scale-[1.02]"
                  >
                    Bosh sahifaga qaytish
                  </Link>
                </div>
              ) : (
                /* ── Form state ── */
                <>
                  <div className="flex items-center justify-center gap-2.5">
                    <span className="h-px w-6 bg-gradient-to-r from-transparent to-[#a855f7]/70" />
                    <p className="text-center text-[10px] font-extrabold uppercase tracking-[0.22em] text-[#ae6df7]">
                      Yordam markazi
                    </p>
                    <span className="h-px w-6 bg-gradient-to-l from-transparent to-[#ec4899]/70" />
                  </div>

                  <h1 className="mt-4 flex items-center justify-center gap-2.5 text-center text-[24px] font-extrabold leading-tight tracking-[-0.03em] text-white">
                    <LifeBuoy size={22} className="text-[#ae6df7]" />
                    Biz bilan aloqa
                  </h1>
                  <p className="mx-auto mt-2.5 max-w-[320px] text-center text-[13.5px] leading-relaxed text-[#8f8f9c]">
                    Savolingiz, muammo yoki taklifingiz bormi? Yozib qoldiring — jamoamiz tez orada javob beradi.
                  </p>

                  {status === 'error' && (
                    <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-red-500/25 bg-red-500/[0.07] px-4 py-3">
                      <AlertTriangle size={15} className="mt-0.5 shrink-0 text-red-400" />
                      <p className="text-[12.5px] leading-relaxed text-[#e0b4b4]">{errorMsg}</p>
                    </div>
                  )}

                  <form onSubmit={submit} className="mt-6 space-y-4">
                    {/* Category */}
                    <div>
                      <label className="mb-2 block text-[12px] font-semibold text-[#9d9dab]">Mavzu</label>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {CATEGORIES.map((c) => {
                          const Icon = c.icon;
                          const active = category === c.value;
                          return (
                            <button
                              key={c.value}
                              type="button"
                              onClick={() => setCategory(c.value)}
                              className="flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-[12px] font-medium transition-all"
                              style={{
                                borderColor: active ? `${c.color}66` : 'rgba(255,255,255,0.06)',
                                background: active ? `${c.color}14` : 'rgba(255,255,255,0.02)',
                                color: active ? '#fff' : '#8f8f9c',
                                boxShadow: active ? `0 0 18px ${c.color}22` : 'none',
                              }}
                            >
                              <Icon size={14} style={{ color: c.color }} />
                              <span className="truncate">{c.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Email */}
                    <div>
                      <label htmlFor="sup-email" className="mb-2 block text-[12px] font-semibold text-[#9d9dab]">
                        Email <span className="font-normal text-[#5c5c68]">(majburiy emas)</span>
                      </label>
                      <input
                        id="sup-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="siz@gmail.com"
                        className="w-full rounded-xl border border-white/[0.07] bg-white/[0.03] px-4 py-3 text-[13.5px] text-white outline-none transition-colors placeholder:text-[#4d4d58] focus:border-[#a855f7]/50 focus:bg-white/[0.05]"
                      />
                    </div>

                    {/* Subject */}
                    <div>
                      <label htmlFor="sup-subject" className="mb-2 block text-[12px] font-semibold text-[#9d9dab]">
                        Mavzu nomi
                      </label>
                      <input
                        id="sup-subject"
                        type="text"
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        placeholder="Qisqa sarlavha"
                        maxLength={200}
                        className="w-full rounded-xl border border-white/[0.07] bg-white/[0.03] px-4 py-3 text-[13.5px] text-white outline-none transition-colors placeholder:text-[#4d4d58] focus:border-[#a855f7]/50 focus:bg-white/[0.05]"
                      />
                    </div>

                    {/* Message */}
                    <div>
                      <label htmlFor="sup-message" className="mb-2 flex items-center justify-between text-[12px] font-semibold text-[#9d9dab]">
                        <span>Xabar</span>
                        <span className={charCount > 4000 ? 'text-red-400' : 'font-normal text-[#5c5c68]'}>
                          {charCount}/4000
                        </span>
                      </label>
                      <textarea
                        id="sup-message"
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        placeholder="Muammongizni batafsil yozib qoldiring..."
                        rows={5}
                        maxLength={4000}
                        className="w-full resize-none rounded-xl border border-white/[0.07] bg-white/[0.03] px-4 py-3 text-[13.5px] leading-relaxed text-white outline-none transition-colors placeholder:text-[#4d4d58] focus:border-[#a855f7]/50 focus:bg-white/[0.05]"
                      />
                    </div>

                    {/* Submit */}
                    <motion.button
                      type="submit"
                      disabled={!valid || status === 'sending'}
                      whileHover={valid && status !== 'sending' ? { scale: 1.01, y: -1 } : {}}
                      whileTap={valid && status !== 'sending' ? { scale: 0.99 } : {}}
                      className="flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-[#ec4899] to-[#a855f7] px-6 py-3.5 text-[14.5px] font-bold text-white shadow-[0_10px_30px_rgba(168,85,247,0.30)] transition-shadow hover:shadow-[0_14px_40px_rgba(168,85,247,0.45)] disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
                    >
                      {status === 'sending' ? (
                        <>
                          <span className="h-[16px] w-[16px] rounded-full border-2 border-white/30 border-t-white" style={{ animation: 'spin 0.8s linear infinite' }} />
                          Yuborilmoqda...
                        </>
                      ) : (
                        <>
                          <Send size={15} />
                          Xabar yuborish
                        </>
                      )}
                    </motion.button>

                    <div className="flex items-center justify-center gap-2 pt-1">
                      <ShieldCheck size={13} className="text-[#2ee59d]" />
                      <p className="text-center text-[11.5px] text-[#5c5c68]">
                        Xabaringiz xavfsiz saqlanadi va faqat jamoa ko\'radi.
                      </p>
                    </div>
                  </form>
                </>
              )}
            </div>
          </div>
        </motion.div>

        {/* ── Back link ── */}
        <div className="mt-6 flex justify-center">
          <Link
            href="/"
            className="group flex items-center gap-1.5 text-[13px] font-medium text-[#6f6f7a] no-underline transition-colors hover:text-white"
          >
            <ArrowLeft size={15} className="transition-transform group-hover:-translate-x-0.5" />
            Bosh sahifa
          </Link>
        </div>
      </div>
    </main>
  );
}
