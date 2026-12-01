'use client';

/**
 * YouTube'ga yuklashdan oldingi tasdiq oynasi.
 *
 * Mijoz videoni to'liq ko'radi, oblojka, sarlavha, tavsif va teglarni
 * tekshiradi va shundan keyingina ruxsat beradi. Tasdiqlanmaguncha
 * hech narsa YouTube'ga ketmaydi.
 */

import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, Check, Eye, Image as ImageIcon, Tag, X, Youtube } from 'lucide-react';

export interface UploadReviewData {
  videoSrc: string | null;
  thumbnailSrc: string | null;
  title: string;
  description: string;
  tags: string[];
  privacyLabel: string;
  durationText?: string;
  sizeText?: string;
}

interface Props {
  open: boolean;
  data: UploadReviewData;
  onCancel: () => void;
  onConfirm: () => void;
  accent: string;
}

export default function UploadReviewModal({ open, data, onCancel, onConfirm, accent }: Props) {
  const [watched, setWatched] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  // Har ochilganda qaytadan tasdiqlansin
  useEffect(() => {
    if (open) {
      setWatched(false);
      setAgreed(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCancel(); };
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onCancel]);

  const missing: string[] = [];
  if (!data.videoSrc) missing.push('video');
  if (!data.thumbnailSrc) missing.push('oblojka');
  if (!data.title.trim()) missing.push('sarlavha');
  if (!data.description.trim()) missing.push('tavsif');
  if (data.tags.length === 0) missing.push('teglar');

  const canConfirm = agreed && watched && data.videoSrc !== null && data.title.trim().length > 0;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-sm"
          onClick={(e) => { if (e.target === e.currentTarget) onCancel(); }}
          role="dialog"
          aria-modal="true"
          aria-label="Yuklashdan oldin tasdiqlash"
        >
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.98 }}
            className="card my-6 w-full max-w-3xl space-y-5"
          >
            {/* Sarlavha */}
            <div className="flex items-start gap-3">
              <span
                className="grid h-10 w-10 shrink-0 place-items-center rounded-xl"
                style={{ background: `${accent}1f`, color: accent }}
              >
                <Eye size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="text-[16px] font-semibold text-white">Yuklashdan oldin tasdiqlang</h3>
                <p className="mt-0.5 text-[12px] text-[var(--text-tertiary)]">
                  Videoni ko&apos;rib chiqing. Tasdiqlamaguningizcha YouTube&apos;ga hech narsa yuklanmaydi.
                </p>
              </div>
              <button type="button" onClick={onCancel} aria-label="Yopish" className="btn btn-ghost btn-sm shrink-0">
                <X size={16} />
              </button>
            </div>

            {/* Video */}
            {data.videoSrc ? (
              <div>
                <video
                  ref={videoRef}
                  src={data.videoSrc}
                  controls
                  preload="metadata"
                  onEnded={() => setWatched(true)}
                  onTimeUpdate={(e) => {
                    const v = e.currentTarget;
                    // Yarmidan oshgach "ko'rildi" deb hisoblaymiz
                    if (v.duration > 0 && v.currentTime / v.duration > 0.5) setWatched(true);
                  }}
                  className="aspect-video w-full rounded-xl border border-white/10 bg-black"
                  style={{ colorScheme: 'dark' }}
                />
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                  {data.durationText && <span>{data.durationText}</span>}
                  {data.sizeText && <span>· {data.sizeText}</span>}
                  <span className="ml-auto flex items-center gap-1.5">
                    {watched ? (
                      <><Check size={12} className="text-green-400" /> ko&apos;rib chiqildi</>
                    ) : (
                      <>Videoni kamida yarmigacha ko&apos;ring</>
                    )}
                  </span>
                </div>
              </div>
            ) : (
              <div className="grid aspect-video w-full place-items-center rounded-xl border border-red-500/20 bg-red-500/[0.06] text-[13px] text-red-300">
                Video topilmadi
              </div>
            )}

            {/* Oblojka + matnlar */}
            <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
              <div>
                <p className="section-eyebrow mb-2 flex items-center gap-1.5">
                  <ImageIcon size={12} /> Oblojka
                </p>
                {data.thumbnailSrc ? (
                  <img
                    src={data.thumbnailSrc}
                    alt="Oblojka"
                    className="aspect-video w-full rounded-lg border border-white/10 object-cover"
                  />
                ) : (
                  <div className="grid aspect-video w-full place-items-center rounded-lg border border-white/[0.08] bg-white/[0.02] text-[11px] text-[var(--text-muted)]">
                    yo&apos;q
                  </div>
                )}
              </div>

              <div className="min-w-0 space-y-3">
                <div>
                  <p className="section-eyebrow mb-1">Sarlavha</p>
                  <p className="break-words text-[14px] font-semibold leading-[1.4] text-white">
                    {data.title.trim() || <span className="text-red-300">kiritilmagan</span>}
                  </p>
                </div>

                <div>
                  <p className="section-eyebrow mb-1">Tavsif</p>
                  <p className="max-h-28 overflow-y-auto whitespace-pre-wrap break-words rounded-lg border border-white/[0.05] bg-white/[0.02] p-2.5 text-[12px] leading-[1.6] text-[var(--text-secondary)]">
                    {data.description.trim() || <span className="text-[var(--text-muted)]">kiritilmagan</span>}
                  </p>
                </div>

                <div>
                  <p className="section-eyebrow mb-1 flex items-center gap-1.5">
                    <Tag size={11} /> Teglar ({data.tags.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {data.tags.length > 0 ? (
                      data.tags.map((tag) => (
                        <span key={tag} className="badge badge-neutral text-[10px]">{tag}</span>
                      ))
                    ) : (
                      <span className="text-[11px] text-[var(--text-muted)]">yo&apos;q</span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Ogohlantirish */}
            {missing.length > 0 && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-500/20 bg-amber-500/[0.06] px-3 py-2.5">
                <AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-400" />
                <p className="text-[12px] leading-[1.5] text-amber-200">
                  Yetishmayapti: <b>{missing.join(', ')}</b>. Shundayligicha yuklasangiz, YouTube&apos;da
                  bu maydonlar bo&apos;sh qoladi.
                </p>
              </div>
            )}

            {/* Maxfiylik */}
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
              <p className="text-[12px] text-[var(--text-secondary)]">
                YouTube&apos;da ko&apos;rinishi: <b className="text-white">{data.privacyLabel}</b>
              </p>
            </div>

            {/* Tasdiq */}
            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-3"
              style={{
                borderColor: agreed ? `${accent}55` : 'rgba(255,255,255,0.06)',
                background: agreed ? `${accent}0f` : 'rgba(255,255,255,0.02)',
              }}
            >
              <input
                type="checkbox"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-violet-500"
              />
              <span className="text-[13px] leading-[1.5] text-white">
                Videoni ko&apos;rdim va YouTube&apos;ga yuklashga ruxsat beraman
              </span>
            </label>

            {/* Tugmalar */}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" onClick={onCancel} className="btn btn-secondary">
                Bekor qilish
              </button>
              <button
                type="button"
                onClick={onConfirm}
                disabled={!canConfirm}
                className="btn btn-primary disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Youtube size={16} /> Tasdiqlayman va yuklayman
              </button>
            </div>

            {!canConfirm && (
              <p className="text-center text-[11px] text-[var(--text-muted)]">
                {!watched
                  ? 'Avval videoni ko\'rib chiqing'
                  : !agreed
                    ? 'Ruxsat katagini belgilang'
                    : 'Sarlavha kiritilmagan'}
              </p>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
