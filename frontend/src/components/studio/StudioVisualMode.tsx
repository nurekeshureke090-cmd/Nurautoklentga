'use client';

import React from 'react';
import type { StudioVisualMode as Mode } from '@/lib/studio-visual-mode';

/** Choosing a mode never starts a generation or modifies already-saved media. */
export default function StudioVisualMode({ value, disabled, onChange }: { value: Mode; disabled: boolean; onChange: (mode: Mode) => void }) {
  return <fieldset className="space-y-3 rounded-2xl border border-white/10 bg-[#111118] p-4 sm:p-6" disabled={disabled}>
    <legend className="px-1 text-sm font-semibold text-white">Kadrlarni yaratish usuli</legend>
    <label className="flex cursor-pointer items-start gap-2 text-sm text-white"><input type="radio" name="studio-visual-mode" value="images" checked={value === 'images'} onChange={() => onChange('images')}/><span><strong>Faqat rasmlar</strong><span className="block text-xs text-gray-400">Rasm promptlari tayyorlanadi va Flow’da rasmlar yaratiladi. Veo avtomatik ishlatilmaydi; avvalgi ixtiyoriy Veo intro alohida qoladi.</span></span></label>
    <label className="flex cursor-pointer items-start gap-2 text-sm text-white"><input type="radio" name="studio-visual-mode" value="veo" checked={value === 'veo'} onChange={() => onChange('veo')}/><span><strong>Veo 3.1 Lite va rasmlar</strong><span className="block text-xs text-gray-400">Reja: dastlabki ¾ video, qolgan ¼ rasm. Veo Flow kreditini yoki limitini sarflashi mumkin.</span></span></label>
    {value === 'veo' && <p role="status" className="text-xs text-amber-200">Veo uchun avtomatik Flow yuborish hali tayyor emas. U tayyor bo‘lmaguncha bu rejimdan generatsiya boshlanmaydi va rasm rejimiga avtomatik almashtirilmaydi.</p>}
  </fieldset>;
}
