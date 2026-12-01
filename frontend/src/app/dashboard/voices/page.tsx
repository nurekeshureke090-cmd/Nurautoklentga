'use client';

import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { AudioLines, Plus, Trash2, ArrowUpRight, Hash, Globe2, Save } from 'lucide-react';
import StepHeader from '@/components/dashboard/StepHeader';
import { ACCENTS } from '@/components/dashboard/accents';
import { useSettings } from '@/context/SettingsContext';
import { getUI } from '@/lib/i18n';
import { loadScenes, loadProjects } from '@/lib/projects';

const YELLOW = ACCENTS.violet;
const LANGS = ["o'zbek", 'rus', 'ingliz', 'boshqa'];

export default function VoicesPage() {
  const { language, voices, addVoice, removeVoice } = useSettings();
  const t = getUI(language);

  const [name, setName] = useState('');
  const [voiceId, setVoiceId] = useState('');
  const [voiceLang, setVoiceLang] = useState(LANGS[0] ?? "o'zbek");

  /** Tanlangan loyiha ssenariysi bo'yicha token hisobi */
  const scriptChars = useMemo(() => {
    const list = loadProjects();
    let id = '';
    try {
      id = sessionStorage.getItem('nurauto_project_id') ?? '';
    } catch {}
    const p = list.find((x) => x.id === id) ?? list[0];
    if (!p) return 0;
    const scenes = loadScenes(p.id);
    if (scenes.length > 0) return scenes.reduce((sum, s) => sum + s.voiceText.length, 0);
    return p.scriptText.length;
  }, []);

  const save = () => {
    if (!name.trim() || !voiceId.trim()) {
      toast.error('Ovoz nomi va Voice ID kerak');
      return;
    }
    addVoice({ name: name.trim(), voiceId: voiceId.trim(), language: voiceLang });
    toast.success('Ovoz saqlandi — "Mening ovozlarim"da paydo bo\'ldi');
    setName('');
    setVoiceId('');
  };

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mx-auto max-w-3xl space-y-6">
      <StepHeader
        kicker="OVOZ YARATISH"
        step="05"
        color={YELLOW}
        title="Ovozlar"
        desc="Saqlangan ovozlar ro'yxati va ElevenLabs Voice ID orqali yangi ovoz qo'shish."
        actions={
          <button
            type="button"
            onClick={() => {
              window.location.href = '/dashboard/audio';
            }}
            className="btn btn-secondary inline-flex items-center gap-2"
          >
            Ovoz studiyasi <ArrowUpRight className="h-4 w-4" />
          </button>
        }
      />

      {/* Token hisobi */}
      <div className="card flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-widest text-[var(--text-tertiary)]">Tasdiqlashdan oldin hisob</p>
          <p className="mt-1 font-mono text-[19px] font-extrabold text-white inline-flex items-center gap-2">
            <Hash className="h-4 w-4 text-[#facc15]" />
            {scriptChars.toLocaleString('uz-UZ')} {t.symbols}, {scriptChars.toLocaleString('uz-UZ')} {t.tokens}
          </p>
        </div>
        <p className="max-w-xs text-[11px] leading-relaxed text-[var(--text-tertiary)]">
          Generatsiya sahnalarga moslab, bo&apos;lak-bo&apos;lak amalga oshadi — har sahna alohida yoziladi.
        </p>
      </div>

      {/* Mening ovozlarim */}
      <div className="card space-y-3">
        <p className="field-label inline-flex items-center gap-1.5">
          <AudioLines className="h-3 w-3" /> {t.myVoices}
        </p>
        {voices.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[#27272d] p-6 text-center text-[12px] text-[var(--text-tertiary)]">
            Hali ovoz yo&apos;q. Pastdan Voice ID qo&apos;shing.
          </p>
        ) : (
          <div className="space-y-2">
            {voices.map((v) => (
              <div key={v.id} className="flex items-center gap-3 rounded-xl border border-[#232329] bg-[#0c0c11] p-3">
                <div className="grid h-9 w-9 place-items-center rounded-xl bg-[#facc15]/10">
                  <AudioLines className="h-4 w-4 text-[#facc15]" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-bold text-white">{v.name}</p>
                  <p className="truncate font-mono text-[10.5px] text-[var(--text-tertiary)]">
                    {v.voiceId} · {v.language}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    removeVoice(v.id);
                    toast.success('Ovoz o\'chirildi');
                  }}
                  className="grid h-8 w-8 place-items-center rounded-lg text-[var(--text-tertiary)] transition hover:bg-red-500/10 hover:text-red-400"
                  aria-label="O'chirish"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ID orqali qo'shish */}
      <div className="card space-y-4">
        <p className="field-label inline-flex items-center gap-1.5">
          <Plus className="h-3 w-3" /> {t.addVoiceById}
        </p>
        <p className="text-[11.5px] text-[var(--text-tertiary)]">
          ElevenLabs&apos;dan Voice ID nusxa ko&apos;chirib qo&apos;shiladi: ovoz nomi, Voice ID, til → &quot;Ovozni saqlash&quot;.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="field-label">{t.voiceName}</label>
            <input value={name} onChange={(e) => setName(e.target.value)} className="field-input" placeholder="Masalan: Sardor" />
          </div>
          <div>
            <label className="field-label">{t.voiceId}</label>
            <input
              value={voiceId}
              onChange={(e) => setVoiceId(e.target.value)}
              className="field-input font-mono text-[12px]"
              placeholder="21m00Tcm4TlvDq8ikWAM"
            />
          </div>
        </div>
        <div>
          <label className="field-label inline-flex items-center gap-1.5">
            <Globe2 className="h-3 w-3" /> {t.voiceLang}
          </label>
          <div className="chip-row">
            {LANGS.map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setVoiceLang(l)}
                className={`genre-chip ${voiceLang === l ? 'active' : ''}`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
        <button type="button" onClick={save} className="btn-yellow inline-flex items-center gap-2">
          <Save className="h-4 w-4" /> {t.saveVoice}
        </button>
        <p className="text-[10.5px] text-[var(--text-tertiary)]">
          Maslahat: har doim ham ovoz o&apos;zbek tilini bilmaydi — o&apos;zbekcha gapiradigan ovozni qo&apos;lda qidirib topish kerak.
        </p>
      </div>
    </motion.div>
  );
}
