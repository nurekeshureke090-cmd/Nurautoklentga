'use client';

import OwnVideoRetention from '@/components/analytics/OwnVideoRetention';
import McpMarketAnalysis from '@/components/analytics/McpMarketAnalysis';
import ExperientialSettings from '@/components/ai/ExperientialSettings';

export default function AnalysisPage() {
  return <div className="mx-auto max-w-5xl space-y-6 pb-16">
    <header><h1 className="text-2xl font-extrabold text-white">Nisha va kanallar tahlili</h1><p className="mt-2 text-sm text-gray-400">Nishani tanlang, YouTube namunasini tahlil qiling va tavsiya qilingan videoni ish joyiga o‘tkazing.</p></header>
    <ExperientialSettings/>
    <OwnVideoRetention/>
    <McpMarketAnalysis/>
  </div>;
}
