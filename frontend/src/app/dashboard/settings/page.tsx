'use client';

import { useCallback, useEffect, useState } from 'react';
import { modelSettingsApi, type ImageModelInfo, type ModelSettingsData } from '@/lib/api';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  Cpu,
  RefreshCw,
  FlaskConical,
  Check,
  Loader2,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import StepHeader from '@/components/dashboard/StepHeader';
import { ACCENTS } from '@/components/dashboard/accents';

const violet = ACCENTS.violet;

export default function ModelSettingsPage() {
  const [data, setData] = useState<ModelSettingsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selecting, setSelecting] = useState<string | null>(null);
  const [testing, setTesting] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, { ok: boolean; message: string; responseTimeMs: number }>>({});

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const result = await modelSettingsApi.getModels();
      setData(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Modellarni yuklashda xatolik';
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSelect = async (model: string) => {
    try {
      setSelecting(model);
      await modelSettingsApi.select(model);
      setData((prev) => (prev ? { ...prev, activeModel: model } : prev));
      toast.success(`Model tanlandi: ${model}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Tanlashda xatolik';
      toast.error(msg);
    } finally {
      setSelecting(null);
    }
  };

  const handleTest = async (model: string) => {
    try {
      setTesting(model);
      const result = await modelSettingsApi.test(model);
      setTestResults((prev) => ({
        ...prev,
        [model]: {
          ok: result.ok,
          message: result.ok ? 'Rasm yaratildi' : 'Test xato',
          responseTimeMs: result.responseTimeMs,
        },
      }));
      if (result.ok) {
        toast.success(`${model} ishlayapti (${(result.responseTimeMs / 1000).toFixed(1)}s)`);
      } else {
        toast.error(`${model} testdan o"tmadi`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Test xatosi';
      setTestResults((prev) => ({ ...prev, [model]: { ok: false, message: msg, responseTimeMs: 0 } }));
      toast.error(msg);
    } finally {
      setTesting(null);
    }
  };

  if (loading) {
    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mx-auto max-w-3xl">
        <div className="card space-y-4 p-8">
          <div className="mx-auto h-16 w-16 animate-pulse rounded-2xl bg-violet-500/[0.08]" />
          <div className="mx-auto h-5 w-2/3 animate-pulse rounded-lg bg-white/[0.04]" />
          <div className="mt-4 space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-14 animate-pulse rounded-xl bg-white/[0.03]" />
            ))}
          </div>
        </div>
      </motion.div>
    );
  }

  const models = data?.models ?? [];
  const active = data?.activeModel ?? '';

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mx-auto max-w-3xl space-y-8">
      <StepHeader
        kicker="SOZLAMALAR"
        step="10"
        color={violet}
        title="Model sozlamalari"
        desc="Rasm yaratish uchun Gemini modelini tanlang. Agar model Google tomonidan o'chirilsa, tizim avtomatik keyingi modelga o'tadi."
      />

      {/* Aktiv model + fallback ma'lumoti */}
      <div className="card flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-500/[0.08] border border-violet-500/[0.14]">
            <Cpu className="h-5 w-5 text-violet-300" />
          </div>
          <div>
            <p className="text-[13px] font-medium text-white">Aktiv rasm modeli</p>
            <p className="text-[15px] font-mono text-violet-300">{active || 'belgilanmagan'}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={load}
          className="btn btn-secondary inline-flex items-center gap-2 self-start"
          disabled={loading}
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Yangilash
        </button>
      </div>

      {/* Fallback zanjiri */}
      <div className="card border-emerald-500/[0.12] bg-emerald-500/[0.03] flex items-start gap-3">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
        <div>
          <p className="text-[13px] font-medium text-white">Avtomatik himoya yoqilgan</p>
          <p className="text-[11px] text-[var(--text-tertiary)]">
            Aktiv model 404 bersa (Google uni o'chirsa), tizim tartib bilan shularga o'tadi:{' '}
            <span className="font-mono text-emerald-300">{(data?.fallbackChain ?? []).join(' → ')}</span>
          </p>
        </div>
      </div>

      {/* Model ro'yxati */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Mavjud modellar <span className="text-[var(--text-tertiary)]">({models.length})</span>
          </h3>
        </div>

        {models.length === 0 && (
          <div className="card text-center py-8 text-[var(--text-secondary)]">
            Modellarni yuklashda xatolik. Yangilash tugmasini bosing.
          </div>
        )}

        {models.map((model: ImageModelInfo) => {
          const isActive = model.name === active;
          const test = testResults[model.name];
          return (
            <div
              key={model.name}
              className={`card flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between ${
                isActive ? 'border-violet-500/[0.3] bg-violet-500/[0.05]' : ''
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-[13px] text-white">{model.name}</span>
                  {isActive && (
                    <span className="badge badge-purple text-[10px]">✓ Aktiv</span>
                  )}
                  {test?.ok && (
                    <span className="badge badge-success text-[10px]">
                      {(test.responseTimeMs / 1000).toFixed(1)}s
                    </span>
                  )}
                  {test && !test.ok && (
                    <span className="badge badge-danger text-[10px] inline-flex items-center gap-1">
                      <AlertTriangle className="h-3 w-3" /> xato
                    </span>
                  )}
                </div>
                {model.description && (
                  <p className="mt-1 text-[11px] text-[var(--text-tertiary)] line-clamp-1" title={model.description}>
                    {model.description}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => handleTest(model.name)}
                  className="btn btn-secondary inline-flex items-center gap-1.5 text-[12px]"
                  disabled={testing === model.name}
                  title="Modelni test rasm bilan tekshirish"
                >
                  {testing === model.name ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <FlaskConical className="h-3.5 w-3.5" />
                  )}
                  Test
                </button>
                <button
                  type="button"
                  onClick={() => handleSelect(model.name)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-medium transition-colors ${
                    isActive
                      ? 'cursor-default bg-violet-500/15 text-violet-200'
                      : 'bg-violet-500/90 text-white hover:bg-violet-500'
                  }`}
                  disabled={isActive || selecting === model.name}
                >
                  {selecting === model.name ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : isActive ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : null}
                  {isActive ? 'Tanlangan' : 'Tanlash'}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <p className="text-center text-[11px] text-[var(--text-tertiary)]">
        O'zgarish darhol amal qiladi — qayta deploy yoki restart shart emas.
      </p>
    </motion.div>
  );
}
