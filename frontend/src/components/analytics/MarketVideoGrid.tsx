'use client';
import type { MarketVideoPreview } from '@/lib/youtube/marketing-mcp';

type Video = MarketVideoPreview & { viewCount?: number };
function thumbnailUrl(raw: string): string | null {
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' && (url.hostname === 'ytimg.com' || url.hostname.endsWith('.ytimg.com')) ? url.href : null;
  } catch { return null; }
}
const fmt = (v: number) => new Intl.NumberFormat('en-US').format(v);

/** Visible search results, not hidden in a collapsed details section. */
export default function MarketVideoGrid({videos, searching}: {videos: Video[]; searching: boolean}) {
  return <div className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold text-white">Topilgan videolar · {videos.length} ta</h3>{searching && <span role="status" className="text-xs text-yellow-300">Qidiruv davom etmoqda…</span>}</div>
    {videos.length === 0 ? <p className="text-sm text-gray-400">{searching ? 'Birinchi videolar qidirilmoqda…' : 'Bu namunada video topilmadi.'}</p> : <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{videos.map(video => {
      const thumbnail = thumbnailUrl(video.thumbnail);
      return <a key={video.videoId} href={`https://www.youtube.com/watch?v=${encodeURIComponent(video.videoId)}`} target="_blank" rel="noopener noreferrer" className="overflow-hidden rounded-xl border border-white/10 bg-white/[0.03] transition hover:border-yellow-400/50">
        <div className="aspect-video bg-black/50">{thumbnail ? <img src={thumbnail} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover"/> : <div className="grid h-full place-items-center text-xs text-gray-500">YouTube</div>}</div>
        <div className="space-y-1 p-3"><p className="line-clamp-2 text-sm font-semibold text-white">{video.title}</p><p className="text-xs text-gray-400">{video.channelTitle || 'YouTube kanali'}</p><p className="text-xs text-gray-400">{typeof video.viewCount === 'number' && Number.isFinite(video.viewCount) ? `${fmt(video.viewCount)} ko‘rish` : 'Ko‘rishlar aniqlanmoqda'}{video.publishedAt ? ` · ${video.publishedAt.slice(0,10)}` : ''}</p></div>
      </a>;
    })}</div>}
  </div>;
}
