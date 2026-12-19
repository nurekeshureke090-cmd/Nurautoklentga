'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, ChevronDown, Download, RefreshCw, Sparkles } from 'lucide-react';
import { CHROME_BRIDGE_VERSION, CHROME_BRIDGE_ZIP, isExtensionInstalled } from '@/lib/flow-extension';

interface Props {
  status: 'checking' | 'ready' | 'missing';
  version: string | null;
  onRecheck: () => void;
  accent: string;
}

export default function FlowExtensionCard({ status, version, onRecheck, accent }: Props) {
  const [showSetup, setShowSetup] = useState(false);

  // Auto-detect when Tampermonkey userscript injects the meta tag after page load
  useEffect(() => {
    if (status === 'ready') return;
    const timer = setInterval(() => {
      if (isExtensionInstalled()) {
        onRecheck();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [status, onRecheck]);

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
            Flow Bridge ulandi (#01..#NN shablon + har 6 ta rasmda avto &quot;continue&quot;)
          </p>
          {version && (
            <span className="badge badge-neutral ml-auto shrink-0 text-[10px]">v{version}</span>
          )}
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-xl border px-4 py-3"
      style={{ borderColor: `${accent}33`, background: `${accent}0a` }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <Sparkles size={15} style={{ color: accent }} className="shrink-0" />
          <p className="text-[13px] font-medium text-white">
            Flow Bridge kengaytmasi sozlamalari (Chrome — Flow rasmlari + Google AI Studio ovozi + Pavo AI video)
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowSetup((v) => !v)}
          className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] hover:text-white transition-colors"
        >
          <span>{showSetup ? 'Yopish' : 'Kengaytma fayllari'}</span>
          <ChevronDown
            size={13}
            className={`transition-transform duration-200 ${showSetup ? 'rotate-180' : ''}`}
          />
        </button>
      </div>

      {showSetup && (
        <div className="mt-3 border-t border-white/[0.06] pt-3 space-y-3 text-[12px] text-[var(--text-secondary)]">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <a
              href="/extension/nurauto-flow.user.js"
              className="btn btn-secondary btn-sm justify-center"
            >
              <Download size={13} /> Tampermonkey skriptini o‘rnatish / yangilash (v1.5.2)
            </a>
            <a
              href={CHROME_BRIDGE_ZIP}
              download
              className="btn btn-secondary btn-sm justify-center"
            >
              <Download size={13} /> Chrome / Mises uchun v{CHROME_BRIDGE_VERSION} (.zip)
            </a>
          </div>
          <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-tertiary)]">
            <span>
              Skript o&apos;rnatilgach pastdagi asosiy <strong>&quot;Rasm yaratish&quot;</strong> yoki <strong>&quot;Kadrlarni yaratish&quot;</strong> tugmasini bosing.
            </span>
            <button type="button" onClick={onRecheck} className="btn btn-ghost btn-sm shrink-0">
              <RefreshCw size={12} /> Tekshirish
            </button>
          </div>
        </div>
      )}
    </motion.div>
  );
}
