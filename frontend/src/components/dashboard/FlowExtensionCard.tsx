'use client';

import { motion } from 'framer-motion';
import { Check, Chrome, Download, Loader2, RefreshCw } from 'lucide-react';

interface Props {
  status: 'checking' | 'ready' | 'missing';
  version: string | null;
  onRecheck: () => void;
  accent: string;
}

const STEPS = [
  'Kengaytma papkasini kompyuteringizga yuklab oling',
  'Chrome\'da chrome://extensions sahifasini ochib, "Developer mode"ni yoqing',
  '"Load unpacked" bosib, extension papkasini tanlang',
  'flow.google.com\'ga Google akkauntingiz bilan kiring',
];

export default function FlowExtensionCard({ status, version, onRecheck, accent }: Props) {
  if (status === 'ready') {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-xl border px-4 py-3"
        style={{ borderColor: 'rgba(34,197,94,0.25)', background: 'rgba(34,197,94,0.06)' }}
      >
        <div className="flex items-center gap-2.5">
          <Check size={15} className="shrink-0 text-green-400" />
          <p className="text-[13px] font-medium text-green-300">
            Flow Bridge ulandi
          </p>
          {version && (
            <span className="badge badge-neutral ml-auto shrink-0 text-[10px]">v{version}</span>
          )}
        </div>
        <p className="mt-1.5 text-[11px] leading-[1.5] text-[var(--text-muted)]">
          Promptlar to&apos;g&apos;ridan-to&apos;g&apos;ri flow.google.com&apos;ga yuboriladi — o&apos;z Flow kreditingiz ishlatiladi.
        </p>
      </motion.div>
    );
  }

  if (status === 'checking') {
    return (
      <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-4 py-3">
        <div className="flex items-center gap-2.5">
          <Loader2 size={15} className="shrink-0 animate-spin text-[var(--text-muted)]" />
          <p className="text-[13px] text-[var(--text-secondary)]">Kengaytma tekshirilmoqda...</p>
        </div>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="card"
      style={{ borderColor: 'rgba(251,191,36,0.2)' }}
    >
      <div className="flex items-start gap-3">
        <span
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl"
          style={{ background: `${accent}1f`, color: accent }}
        >
          <Chrome size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-semibold text-white">Flow Bridge kengaytmasi kerak</p>
          <p className="mt-1 text-[12px] leading-[1.55] text-[var(--text-tertiary)]">
            flow.google.com&apos;da public API yo&apos;q, shuning uchun promptlarni yuborish uchun
            Chrome kengaytmasi ishlatiladi. Bir marta o&apos;rnatiladi.
          </p>
        </div>
      </div>

      <ol className="mt-4 space-y-2">
        {STEPS.map((step, i) => (
          <li key={i} className="flex gap-2.5 text-[12px] leading-[1.55] text-[var(--text-secondary)]">
            <span
              className="mt-0.5 grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full font-mono text-[10px] font-semibold"
              style={{ background: `${accent}1f`, color: accent }}
            >
              {i + 1}
            </span>
            {step}
          </li>
        ))}
      </ol>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <a
          href="/extension/nurauto-flow-extension.zip"
          download
          className="btn btn-primary btn-sm"
        >
          <Download size={14} /> Kengaytmani yuklab olish
        </a>
        <button type="button" onClick={onRecheck} className="btn btn-secondary btn-sm">
          <RefreshCw size={14} /> Qayta tekshirish
        </button>
      </div>
    </motion.div>
  );
}
