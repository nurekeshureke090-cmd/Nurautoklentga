'use client';
import { useEffect, useState } from 'react';
import { aiApi } from '@/lib/api';
import { readGateway, saveGateway, type GatewaySettings } from '@/lib/experiential';

export default function ExperientialSettings() {
  const [settings, setSettings] = useState<GatewaySettings>({ enabled: false, key: '', model: 'gpt-6-luna' });
  const [models, setModels] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { setSettings(readGateway()); }, []);
  const change = (patch: Partial<GatewaySettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    try { saveGateway(next); setError(''); } catch { setError('Brauzer sessiya xotirasi ishlamadi.'); }
  };
  const fetchModels = async () => {
    setError(''); setLoading(true);
    try {
      // The catalog request uses the same session selection; it never generates content.
      if (!settings.enabled) throw new Error('Avval Experiential ni yoqing.');
      const data = await aiApi.experientialModels(); setModels(data.models);
      if (!data.models.length) setError('Model ro‘yxati bo‘sh. Model ID ni qo‘lda kiriting.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Modellarni olib bo‘lmadi.'); }
    finally { setLoading(false); }
  };
  const input = 'mt-1 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white';
  return <details className="rounded-2xl border border-white/10 bg-[#111118] p-4 sm:p-6">
    <summary className="cursor-pointer font-semibold text-white"><span>Matn AI · Experiential Labs gateway</span><span className="mt-2 block text-sm font-normal text-gray-300" role="status">{settings.enabled ? <>Tanlangan: <strong className="text-violet-300">Experiential · {settings.model || 'model kiritilmagan'}</strong>{!settings.key.trim() && ' — API kalit kiritilmagan'}</> : 'Tanlangan: standart AI (server sozlamalari)'}</span></summary>
    <div className="mt-4 space-y-3 text-sm text-gray-300">
      <p>Experiential yoqilganida xato chiqsa, Gemini yoki boshqa xizmatga avtomatik o‘tilmaydi. Pollinations bepul zaxirasidan foydalanish uchun Experiential belgisini olib tashlang; standart AI mavjudligiga qarab ishlaydi.</p>
      <p>Yoqilsa, tadqiqot tahlili, g‘oyalar va ssenariy shu gatewayga yuboriladi. Har bir yaratish pullik bo‘lishi mumkin; mavjud loyihalarni ko‘rish to‘lov qilmaydi. Model mavjudligi hisobingizga bog‘liq.</p>
      <label className="flex items-center gap-2"><input type="checkbox" checked={settings.enabled} onChange={e => change({enabled: e.target.checked})}/> Experiential ni yoqish va yaratiladigan so‘rovlar xarajatini qabul qilish</label>
      <label className="block">Yangi API kalit (chatga yubormang)<input className={input} type="password" autoComplete="off" value={settings.key} onChange={e => change({key: e.target.value})}/></label>
      {settings.key.trim() && !/^xpl_[0-9a-f]{40}$/.test(settings.key.trim()) && <p className="text-xs text-amber-200">Experiential hujjatiga ko‘ra kalit xpl_ va undan keyin 40 ta kichik harfli hex belgidan iborat. Qiymat formatini tekshiring; bu ogohlantirish kalit haqiqiyligini tekshirmaydi.</p>}
      <p className="text-xs text-amber-200">Kalit faqat shu tabning sessiya xotirasida saqlanadi va AI so‘rovlarida sayt serveri orqali Experiential’ga yuboriladi. Brauzerdagi skriptlar unga kira olishi mumkin; umumiy qurilmada foydalanmang. Tab yopilganda tozalanadi.</p>
      <label className="block">Model ID<input className={input} value={settings.model} maxLength={120} onChange={e => change({model: e.target.value})} list="experiential-models" placeholder="gpt-6-luna"/></label>
      <datalist id="experiential-models">{models.map(m => <option value={m} key={m}/>)}</datalist>
      <button type="button" className="btn btn-secondary btn-sm" disabled={loading} onClick={() => void fetchModels()}>{loading ? 'Yuklanmoqda…' : 'Hisobimdagi modellarni olish'}</button>
      <p className="text-xs">Ro‘yxatdan tanlang yoki gateway katalogidagi model ID sini kiriting. gpt-6-luna — gateway modeli; Claude deb ko‘rsatilmaydi.</p>
      {error && <p role="alert" className="text-red-300">{error}</p>}
    </div>
  </details>;
}
