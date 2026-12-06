'use client';

import { useCallback, useEffect, useState } from 'react';
import { modelSettingsApi, settingsApi, youtubeApi, type ImageModelInfo, type ModelSettingsData } from '@/lib/api';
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
  KeyRound,
  FolderOpen,
  Languages,
  SunMoon,
} from 'lucide-react';
import ExperientialSettings from '@/components/ai/ExperientialSettings';
import CloudBackup from '@/components/settings/CloudBackup';
import StepHeader from '@/components/dashboard/StepHeader';
import { ACCENTS } from '@/components/dashboard/accents';
import { useSettings, type AppLanguage, type AppTheme } from '@/context/SettingsContext';
import { getUI } from '@/lib/i18n';
import { PLAN_LABELS, PLAN_SERVICES, daysLeft } from '@/lib/license';

const YELLOW = ACCENTS.violet;

type Tab = 'general' | 'connections' | 'models';

const CONNECTIONS: Array<{
  key: 'openrouter' | 'googleFlow' | 'unlimitedVeo' | 'nurVoice' | 'pixels' | 'youtubeApiKey' | 'geminiKey' | 'groqKey' | 'googleClientId';
  name: string;
  desc: string;
}> = [
  { key: 'openrouter', name: 'OpenRouter (matn/LLM)', desc: 'Ssenariyni kontekstga qarab bo\'laklarga bo\'ladi va prompt yozadi.' },
  { key: 'googleFlow', name: 'Google Flow', desc: 'Rasm generatsiyasi.' },
  { key: 'unlimitedVeo', name: 'Unlimited Veo', desc: 'Video generatsiyasi (tarifga bog\'liq).' },
  { key: 'nurVoice', name: 'NurVoice', desc: 'O\'zining ovoz generatori. Sotib olinganda hamma narsa birga keladi, alohida ovoz xizmati kerak emas.' },
  { key: 'youtubeApiKey', name: 'YouTube Data API v3', desc: 'Kanal tahlili: videolar, statistika, taglar, outlierlar (Google Cloud → YouTube Data API v3 kaliti).' },
  {
    key: 'geminiKey',
    name: 'Gemini (AI) — bir nechta kalit: vergul bilan',
    desc: "Bepul kvota (karta shart emas): aistudio.google.com/apikey. Bir nechta Google hisobidan kalit olsangiz — vergul bilan yozing (AIza...,AIza...): kvota tugagan kalit o'rniga keyingisi ishlatiladi. Kalit bo'lmasa ham matn Groq/Pollinations, rasm Pollinations orqali ishlaydi.",
  },
  {
    key: 'groqKey',
    name: 'Groq / Llama (bepul) — matn',
    desc: "Meta'ning Llama modeli bepul: console.groq.com/keys (~14 400 so'rov/kun). Bu 'Meta AI tekin' degan gapning API varianti. Kalit bo'lmasa ham ilova ishlaydi (Pollinations zaxirasi).",
  },
  {
    key: 'googleClientId',
    name: 'Google OAuth Client ID (ixtiyoriy)',
    desc:
      "Sayt egasi serverda sozlagan bo'lsa, bu maydon BO'SH qoladi — mijoz hech narsa kiritmaydi. " +
      'Faqat o’zingizning shaxsiy Google loyihangiz bilan ulashni istasangiz to’ldiring.',
  },
  { key: 'pixels', name: 'Pixels', desc: 'Faqat "Pixels" ulanmagan, uni foydalanuvchi o\'zi ulaydi.' },
];

export default function SettingsPage() {
  const [tab, setTab] = useState<Tab>('general');
  const [testingYt, setTestingYt] = useState(false);
  const [ytStatus, setYtStatus] = useState<'ok' | 'fail' | null>(null);
  const {
    language, setLanguage,
    theme, setTheme,
    workingFolder, setWorkingFolder,
    licenseKey, setLicenseKey, isLicensed, license, plan, hasService,
    apiKeys, setApiKey,
    lastSavedAt,
  } = useSettings();
  const t = getUI(language);

  // ── Modellar (mavjud funksionallik saqlangan) ──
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
    if (tab === 'models') load();
  }, [tab, load]);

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
        toast.error(`${model} testdan o'tmadi`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Test xatosi';
      setTestResults((prev) => ({ ...prev, [model]: { ok: false, message: msg, responseTimeMs: 0 } }));
      toast.error(msg);
    } finally {
      setTesting(null);
    }
  };

  const models = data?.models ?? [];
  const active = data?.activeModel ?? '';

  const tabs: Array<{ id: Tab; label: string }> = [
    { id: 'general', label: t.general },
    { id: 'connections', label: t.connections },
    { id: 'models', label: 'Modellar' },
  ];

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mx-auto max-w-3xl space-y-6">
      <ExperientialSettings/>
      <StepHeader
        kicker="SOZLAMALAR"
        step="10"
        color={YELLOW}
        title={t.settings}
        desc={t.autoSaved}
      />

      <div className="settings-tabs">
        {tabs.map((tb) => (
          <button key={tb.id} type="button" onClick={() => setTab(tb.id)} className={`settings-tab ${tab === tb.id ? 'active' : ''}`}>
            {tb.label}
          </button>
        ))}
      </div>

      {lastSavedAt && (
        <p className="text-right text-[11px] text-[var(--text-muted)]">
          ✓ {t.autoSaved} · {new Date(lastSavedAt).toLocaleTimeString('uz-UZ')}
        </p>
      )}

      {/* ── UMUMIY ── */}
      {tab === 'general' && (
        <div className="space-y-4">
          <div className="card space-y-5">
            <div>
              <label className="field-label inline-flex items-center gap-2">
                <Languages size={13} /> {t.interfaceLang}
              </label>
              <div className="chip-row">
                {(['uz', 'ru', 'en'] as AppLanguage[]).map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => setLanguage(l)}
                    className={`genre-chip ${language === l ? 'active' : ''}`}
                  >
                    {l === 'uz' ? "O'zbekcha" : l === 'ru' ? 'Русский' : 'English'}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[11px] text-[var(--text-tertiary)]">Interfeys 3 tilda (rus, o'zbek, ingliz) va darhol almashadi, qayta kirish kerak emas</p>
            </div>

            <div>
              <label className="field-label inline-flex items-center gap-2">
                <SunMoon size={13} /> {t.theme}
              </label>
              <div className="chip-row">
                {(['dark', 'light', 'system'] as AppTheme[]).map((th) => (
                  <button
                    key={th}
                    type="button"
                    onClick={() => setTheme(th)}
                    className={`genre-chip ${theme === th ? 'active' : ''}`}
                  >
                    {th === 'dark' ? t.dark : th === 'light' ? t.light : t.system}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="field-label inline-flex items-center gap-2">
                <FolderOpen size={13} /> {t.workingFolder}
              </label>
              <input
                type="text"
                value={workingFolder}
                onChange={(e) => setWorkingFolder(e.target.value)}
                className="field-input font-mono"
                placeholder="/NurAuto/Loyihalar"
              />
              <p className="mt-2 text-[11px] text-[var(--text-tertiary)]">{t.workingFolderHint}</p>
              <p className="mt-1 text-[11px] text-[#facc15]">{t.separateFolderAdvice}</p>
            </div>
          </div>

          <div className="card">
            <label className="field-label inline-flex items-center gap-2">
              <KeyRound size={13} /> {t.license}
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={licenseKey}
                onChange={(e) => setLicenseKey(e.target.value)}
                placeholder="NURAUTO-PRO-2812-XXXX-XXXX"
                className="field-input flex-1 font-mono"
              />
              <span className={isLicensed ? 'active-badge self-center' : 'inactive-badge self-center'}>
                {isLicensed ? `✓ ${t.licensed}` : t.notConnected}
              </span>
            </div>

            {isLicensed && plan ? (
              <div className="mt-3 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.07] p-3 text-[11.5px]">
                <p className="font-extrabold text-emerald-300">
                  {PLAN_LABELS[plan]} tarifi · {daysLeft(license.expiry)} kun qoldi ({license.expiry?.slice(0, 2)}.{license.expiry?.slice(2)} gacha)
                </p>
                <p className="mt-1 text-emerald-200/80">
                  Ochiq xizmatlar: {PLAN_SERVICES[plan].map((k) => CONNECTIONS.find((c) => c.key === k)?.name ?? k).join(', ')}
                </p>
              </div>
            ) : licenseKey.trim().length > 0 ? (
              <p className="mt-2 inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-red-400">
                <AlertTriangle size={13} /> {license.reason ?? "Kalit noto'g'ri"}
              </p>
            ) : null}

            <p className="mt-2 text-[11px] text-[var(--text-tertiary)]">{t.licenseHint}</p>
          </div>
        </div>
      )}

      {/* ── ULANISHLAR ── */}
      {tab === 'connections' && (
        <div className="space-y-4">
          <CloudBackup/>
          <p className="text-[12px] text-[var(--text-tertiary)]">{t.apiKeys}</p>
          {CONNECTIONS.map((c) => {
            const val = apiKeys[c.key];
            const coveredByPlan = ['openrouter', 'googleFlow', 'unlimitedVeo', 'nurVoice'].includes(c.key) && hasService(c.key as 'openrouter' | 'googleFlow' | 'unlimitedVeo' | 'nurVoice');
            const isActive = coveredByPlan || val.trim().length > 0;
            return (
              <div key={c.key} className="connection-row">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[13.5px] font-bold text-white">{c.name}</span>
                    <span className={isActive ? 'active-badge' : 'inactive-badge'}>
                      {isActive ? `✓ ${t.active}` : t.notConnected}
                    </span>
                    {coveredByPlan && <span className="rounded-full bg-[#facc15]/15 px-2 py-0.5 text-[10px] font-extrabold text-[#facc15]">tarifdan</span>}
                  </div>
                  <p className="mt-1 text-[11.5px] text-[var(--text-tertiary)]">{c.desc}</p>
                  <input
                    type="password"
                    value={val}
                    onChange={(e) => setApiKey(c.key, e.target.value)}
                    placeholder="API kalit..."
                    className="field-input mt-2 font-mono text-[12px]"
                    autoComplete="off"
                  />
                  {c.key === 'youtubeApiKey' && (
                    <div className="mt-2 space-y-2">
                      <details className="rounded-lg border border-[#232329] bg-[#0c0c11] px-2.5 py-2 text-[11px] text-[var(--text-tertiary)]">
                        <summary className="cursor-pointer font-bold text-[#facc15]">
                          Kalitni qayerdan olaman? (3 daqiqa, bepul)
                        </summary>
                        <ol className="mt-2 list-decimal space-y-1 pl-4 leading-relaxed">
                          <li>
                            1.{' '}
                            <a
                              href="https://console.cloud.google.com/projectcreate"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#facc15] underline"
                            >
                              Yangi Google Cloud loyihasi
                            </a>{' '}
                            yarating (nom: <code className="font-mono">nurauto</code>).
                          </li>
                          <li>
                            2.{' '}
                            <a
                              href="https://console.cloud.google.com/apis/library/youtube.googleapis.com"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#facc15] underline"
                            >
                              YouTube Data API v3
                            </a>{' '}
                            → <b className="text-white">Enable</b>.
                          </li>
                          <li>
                            3.{' '}
                            <a
                              href="https://console.cloud.google.com/apis/credentials"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#facc15] underline"
                            >
                              Credentials
                            </a>{' '}
                            → <b className="text-white">Create credentials</b> → <b className="text-white">API key</b>.
                          </li>
                          <li>
                            4. Kalit <code className="font-mono">AIza…</code> bilan boshlanadi — shu yerga qo&apos;ying va
                            &laquo;Kalitni tekshirish&raquo;ni bosing.
                          </li>
                          <li>
                            5. <b className="text-white">Cheklash:</b> key sozlamalarida API restrictions → YouTube Data API
                            v3 (kalit o&apos;g&apos;irlansa ham boshqa joyda ishlamaydi).
                          </li>
                        </ol>
                        <p className="mt-1.5">
                          Bepul kvota: kuniga <b className="text-white">10 000 birlik</b> (kanal tahlili ~3 birlik / video).
                          Gemini kaliti esa{' '}
                          <a
                            href="https://aistudio.google.com/apikey"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#facc15] underline"
                          >
                            aistudio.google.com/apikey
                          </a>{' '}
                          dan olinadi (AI tahlil, ssenariy uchun).
                        </p>
                      </details>
                      <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          if (!val.trim()) {
                            toast.error('Avval YouTube API kalitini kiriting');
                            return;
                          }
                          setTestingYt(true);
                          try {
                            // 1) brauzerdan to'g'ridan-to'g'ri Google'ga (server shart emas)
                            const local = await youtubeApi.testKey(val.trim());
                            if (local.ok) {
                              toast.success(local.message);
                              setYtStatus('ok');
                            } else {
                              // 2) backend orqali (env kaliti / boshqa tarmoq)
                              try {
                                const res = await settingsApi.testYoutube(val.trim());
                                toast.success(res.message || 'Kalit ishlayapti');
                                setYtStatus('ok');
                              } catch {
                                toast.error(local.message);
                                setYtStatus('fail');
                              }
                            }
                          } catch (err) {
                            const msg = err instanceof Error ? err.message : 'Tekshirishda xatolik';
                            toast.error(msg);
                            setYtStatus('fail');
                          } finally {
                            setTestingYt(false);
                          }
                        }}
                        disabled={testingYt}
                        className="btn-ghost-dark inline-flex items-center gap-1.5 !py-1.5 !px-2.5 text-[11.5px] disabled:opacity-50"
                      >
                        {testingYt ? <Loader2 size={12} className="animate-spin" /> : <ShieldCheck size={12} />}
                        Kalitni tekshirish
                      </button>
                      {ytStatus === 'ok' && <span className="text-[11px] font-bold text-emerald-400">✓ ishlayapti</span>}
                      {ytStatus === 'fail' && <span className="text-[11px] font-bold text-red-400">✗ xato</span>}
                      <a
                        href="https://console.cloud.google.com/apis/library/youtube.googleapis.com"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] font-semibold text-[#facc15] hover:underline"
                      >
                        Kalit olish ↗
                      </a>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          <p className="text-[11px] text-[var(--text-tertiary)]">{t.pixelsNote}</p>
        </div>
      )}

      {/* ── MODELLAR (mavjud) ── */}
      {tab === 'models' && (
        <div className="space-y-4">
          {loading ? (
            <div className="card space-y-4 p-8">
              <div className="mx-auto h-16 w-16 animate-pulse rounded-2xl bg-[#facc15]/[0.08]" />
              <div className="mx-auto h-5 w-2/3 animate-pulse rounded-lg bg-white/[0.04]" />
            </div>
          ) : (
            <>
              <div className="card flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-4">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#facc15]/[0.08] border border-[#facc15]/[0.14]">
                    <Cpu className="h-5 w-5 text-[#facc15]" />
                  </div>
                  <div>
                    <p className="text-[13px] font-medium text-white">Aktiv rasm modeli</p>
                    <p className="text-[15px] font-mono text-[#facc15]">{active || 'belgilanmagan'}</p>
                  </div>
                </div>
                <button type="button" onClick={load} className="btn btn-secondary inline-flex items-center gap-2 self-start" disabled={loading}>
                  <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                  Yangilash
                </button>
              </div>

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

              <div className="space-y-3">
                <h3 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Mavjud modellar <span className="text-[var(--text-tertiary)]">({models.length})</span>
                </h3>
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
                        isActive ? 'border-[#facc15]/[0.3] bg-[#facc15]/[0.05]' : ''
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-[13px] text-white">{model.name}</span>
                          {isActive && <span className="badge badge-purple text-[10px]">✓ Aktiv</span>}
                          {test?.ok && (
                            <span className="badge badge-success text-[10px]">{(test.responseTimeMs / 1000).toFixed(1)}s</span>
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
                              ? 'cursor-default bg-[#facc15]/15 text-[#facc15]'
                              : 'bg-[#facc15] text-[#0c0c11] hover:brightness-110'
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
            </>
          )}
        </div>
      )}
    </motion.div>
  );
}
