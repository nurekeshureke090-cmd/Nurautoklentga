'use client';
import { useRef, useState } from 'react';
import { aiApi, uploadApi, youtubeApi } from '@/lib/api';
import { metadataFromScript } from '@/lib/upload-metadata';
import UploadReviewModal from '@/components/dashboard/UploadReviewModal';
import type { PrivacyStatus, Script } from '@/types';

/** Works only with this studio's currently exported MP4; never reads the global pipeline. */
export default function StudioUpload({ videoUrl, fileName, script, thumbnailUrl, disabled, onBusyChange }: {
  videoUrl: string; fileName: string; script: Script; thumbnailUrl?: string; disabled: boolean; onBusyChange: (busy: boolean) => void;
}) {
  const [draft, setDraft] = useState(() => metadataFromScript(script));
  const [tags, setTags] = useState(() => metadataFromScript(script).tags.join(', '));
  const touched = useRef({ title: false, description: false, tags: false });
  const running = useRef(false);
  const [privacy, setPrivacy] = useState<PrivacyStatus>('private');
  const [review, setReview] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [complete, setComplete] = useState(false);
  const [busy, setBusy] = useState(false);
  const improve = async () => {
    if (running.current || !window.confirm('Ssenariy matni Experiential Labs’ga yuboriladi. So‘rov pullik bo‘lishi mumkin. Davom etilsinmi?')) return;
    running.current = true; setBusy(true); onBusyChange(true); setError('');
    try {
      const result = await aiApi.uploadMetadata(script.title.slice(0, 200), script.structure.map(p => p.audio || p.content || '').join('\n').slice(0, 20000));
      setDraft(prev => ({ ...prev, title: touched.current.title ? prev.title : result.title, description: touched.current.description ? prev.description : result.description }));
      if (!touched.current.tags) setTags(result.tags.join(', '));
      setStatus('AI ma’lumotlari tayyor. Tekshirib chiqing.');
    } catch (e) { setError(e instanceof Error ? e.message : 'AI metadata yaratilmadi.'); }
    finally { running.current = false; setBusy(false); onBusyChange(false); }
  };
  const upload = async () => {
    setReview(false);
    if (running.current || complete) return;
    running.current = true; setBusy(true); onBusyChange(true); setError(''); setStatus('YouTube yuklashi boshlandi…');
    try {
      const response = await fetch(videoUrl);
      if (!response.ok) throw new Error('MP4 faylini o‘qib bo‘lmadi.');
      const blob = await response.blob();
      const result = await uploadApi.upload(new File([blob], fileName || 'video.mp4', {type: 'video/mp4'}), { title: draft.title.trim(), description: draft.description, privacyStatus: privacy, tags: tagList }, info => setStatus(`Yuklanmoqda: ${Math.round(info.percent)}%`));
      setComplete(true);
      setStatus(`Video yuklandi: ${result.url || result.id}`);
      if (thumbnailUrl && result.id) {
        const resultThumb = await youtubeApi.setThumbnail(result.id, thumbnailUrl);
        setStatus(`Video yuklandi: ${result.url || result.id}. ${resultThumb.success ? 'Miniatyura qo‘yildi.' : 'Miniatyura qo‘yilmadi; uni YouTube’da qo‘lda qo‘ying.'}`);
      }
    } catch (e) {
      setError(`${e instanceof Error ? e.message : 'Yuklash tugamadi.'} Qayta yuborishdan oldin YouTube Studio’da video yuklangan-yuklanmaganini tekshiring.`);
    } finally { running.current = false; setBusy(false); onBusyChange(false); }
  };
  const tagList = [...new Set(tags.split(',').map(t => t.trim().slice(0, 40)).filter(Boolean))].slice(0, 12);
  const input = 'mt-1 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white';
  return <section className="space-y-3 rounded-2xl border border-white/10 bg-[#111118] p-4 sm:p-6">
    <p className="text-xs font-bold text-yellow-400">07 · YOUTUBE</p><h2 className="text-lg font-bold text-white">Yuklash ma’lumotlari</h2>
    <p className="text-xs text-gray-300">Ma’lumotlar aynan shu loyihaning ssenariyidan avtomatik tuzildi; video mazmuni alohida tahlil qilinmadi. Tahriringiz saqlanadi. AI bilan yaxshilash ixtiyoriy va pullik bo‘lishi mumkin.</p>
    <label className="block text-xs text-gray-300">Sarlavha<input className={input} maxLength={100} value={draft.title} onChange={e => { touched.current.title = true; setDraft({...draft, title: e.target.value}); }}/></label>
    <label className="block text-xs text-gray-300">Tavsif<textarea className={`${input} min-h-32`} maxLength={5000} value={draft.description} onChange={e => { touched.current.description = true; setDraft({...draft, description: e.target.value}); }}/></label>
    <label className="block text-xs text-gray-300">Teglar (vergul bilan)<input className={input} value={tags} onChange={e => { touched.current.tags = true; setTags(e.target.value); }}/></label>
    <label className="block text-xs text-gray-300">Maxfiylik<select className={input} value={privacy} onChange={e => setPrivacy(e.target.value as PrivacyStatus)}><option value="private">Maxfiy</option><option value="unlisted">Havola orqali</option><option value="public">Ommaviy</option></select></label>
    {thumbnailUrl && <p className="text-xs text-amber-200">Yuklashda loyihaning asl miniatyura rasmi ishlatiladi; muharrirdagi ustma-ust yozuvlar qo‘shilmaydi.</p>}
    <div className="flex flex-wrap gap-2"><button className="btn btn-secondary" disabled={disabled || busy} onClick={() => void improve()}>Experiential AI bilan yaxshilash</button><button className="btn btn-primary" disabled={disabled || busy || complete || !draft.title.trim()} onClick={() => setReview(true)}>Ko‘rib chiqish va yuklash</button></div>
    <p className="text-xs text-gray-400">Avval YouTube kanalini ulang. Sahifa yopilsa MP4 va bu yuklash ma’lumotlari yo‘qoladi; yuklashdan oldin faylni saqlab oling.</p>
    {status && <p role="status" className="text-sm text-green-300">{status}</p>}{error && <p role="alert" className="text-sm text-red-300">{error}</p>}
    <UploadReviewModal open={review} data={{videoSrc: videoUrl, thumbnailSrc: thumbnailUrl ?? null, title: draft.title, description: draft.description, tags: tagList, privacyLabel: privacy === 'public' ? 'Ommaviy' : privacy === 'unlisted' ? 'Havola orqali' : 'Maxfiy'}} onCancel={() => setReview(false)} onConfirm={() => void upload()} accent="#facc15"/>
  </section>;
}
