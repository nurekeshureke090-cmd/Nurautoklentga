import { Innertube } from 'youtubei.js';

/**
 * Free, quota-less YouTube source via InnerTube (LuanRT/YouTube.js), exposed with the same
 * `request()` shape as the Data API auth objects so server.mjs works unchanged.
 * Supports the read endpoints server.mjs uses: search, videos, channels, playlistItems.
 * Limits: search results have no like/comment counts and only relative upload dates.
 */

type Node = Record<string, unknown>;
type Cached = { videoId: string; title: string; description: string; channelId: string; channelTitle: string; publishedAt: string; viewCount: number; likeCount: number; commentCount: number; seconds: number; thumbnail: string };

const text = (v: unknown): string => (v == null ? '' : typeof v === 'string' ? v : typeof (v as { toString?: unknown }).toString === 'function' ? String(v) : '').trim();

/** "1,234,567 views" / "1.2M views" / "No views" -> number */
export function parseViews(value: string): number {
  const s = value.toLowerCase().replace(/,/g, '');
  const m = /([\d.]+)\s*([kmb])?/.exec(s);
  if (!m) return 0;
  const n = Number(m[1]);
  const mult = m[2] === 'k' ? 1e3 : m[2] === 'm' ? 1e6 : m[2] === 'b' ? 1e9 : 1;
  return Number.isFinite(n) ? Math.round(n * mult) : 0;
}

/** "3 weeks ago" / "Streamed 2 days ago" -> approximate ISO date. */
export function parseRelative(value: string, now = Date.now()): string {
  const m = /(\d+)\s*(second|minute|hour|day|week|month|year)/i.exec(value);
  if (!m) return '';
  const unit: Record<string, number> = { second: 1e3, minute: 6e4, hour: 3.6e6, day: 8.64e7, week: 6.048e8, month: 2.592e9, year: 3.1536e10 };
  return new Date(now - Number(m[1]) * unit[m[2]!.toLowerCase()]!).toISOString();
}

export function isoDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '';
  const h = Math.floor(seconds / 3600), m = Math.floor((seconds % 3600) / 60), s = Math.floor(seconds % 60);
  return `PT${h ? `${h}H` : ''}${m ? `${m}M` : ''}${s || (!h && !m) ? `${s}S` : ''}`;
}

type TextLike = { toString(): string; runs?: Array<{ text?: string; endpoint?: { payload?: { browseId?: string } } }>; endpoint?: { payload?: { browseId?: string } } };

function browseId(t: unknown): string {
  const x = t as TextLike | undefined;
  const ids = [x?.endpoint?.payload?.browseId, ...(x?.runs ?? []).map((r) => r.endpoint?.payload?.browseId)];
  return ids.find((id): id is string => typeof id === 'string' && /^UC[A-Za-z0-9_-]{22}$/.test(id)) ?? '';
}

/** LockupView (YouTube's newer card layout for search and channel tabs). */
function fromLockup(node: Node, fallbackChannel: { id: string; name: string } | undefined, now: number): Cached | null {
  const videoId = text(node.content_id);
  if (!/^[A-Za-z0-9_-]{11}$/.test(videoId) || (node.content_type && node.content_type !== 'VIDEO')) return null;
  const meta = (node.metadata ?? {}) as { title?: unknown; metadata?: { metadata_rows?: Array<{ metadata_parts?: Array<{ text?: unknown }> }> } };
  const title = text(meta.title);
  if (!title) return null;
  const parts = (meta.metadata?.metadata_rows ?? []).flatMap((row) => (row.metadata_parts ?? []).map((p) => p.text));
  const strings = parts.map(text);
  const viewsText = strings.find((t) => /view|ko.?rish|просмотр/i.test(t)) ?? '';
  const agoText = strings.find((t) => /ago|oldin|назад/i.test(t)) ?? '';
  const channelPart = parts.find((p) => browseId(p));
  const channelId = (channelPart ? browseId(channelPart) : '') || fallbackChannel?.id || '';
  const channelTitle = (channelPart ? text(channelPart) : '') || (fallbackChannel ? fallbackChannel.name : strings.find((t) => t && t !== viewsText && t !== agoText) ?? '');
  const duration = node.duration as { seconds?: number } | undefined;
  const image = (node.content_image as { image?: Array<{ url?: string }> } | null)?.image;
  return {
    videoId, title, description: '', channelId, channelTitle,
    publishedAt: parseRelative(agoText, now), viewCount: parseViews(viewsText), likeCount: 0, commentCount: 0,
    seconds: Number(duration?.seconds ?? 0), thumbnail: image?.[0]?.url ?? `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
  };
}

/** Map any video-like InnerTube node (Video, GridVideo, CompactVideo, LockupView...) to our cache shape. */
export function fromNode(node: Node, fallbackChannel?: { id: string; name: string }, now = Date.now()): Cached | null {
  if (node.content_id !== undefined && node.metadata !== undefined) return fromLockup(node, fallbackChannel, now);
  const videoId = text(node.video_id ?? node.id);
  if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) return null;
  const title = text(node.title);
  if (!title) return null;
  const author = (node.author ?? {}) as { id?: string; name?: string };
  const duration = node.duration as { seconds?: number } | undefined;
  const thumbs = node.thumbnails as Array<{ url?: string }> | undefined;
  return {
    videoId,
    title,
    description: text(node.description_snippet ?? node.description).slice(0, 300),
    channelId: author.id && author.id !== 'N/A' ? author.id : fallbackChannel?.id ?? '',
    channelTitle: author.name && author.name !== 'N/A' ? author.name : fallbackChannel?.name ?? '',
    publishedAt: parseRelative(text(node.published), now),
    viewCount: parseViews(text(node.view_count ?? node.short_view_count)),
    likeCount: 0,
    commentCount: 0,
    seconds: Number(duration?.seconds ?? 0),
    thumbnail: thumbs?.[0]?.url ?? `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
  };
}

type Client = Pick<Innertube, 'search' | 'getChannel' | 'getBasicInfo'>;
let shared: Promise<Client> | undefined;
const defaultClient = () => (shared ??= Innertube.create({ retrieve_player: false, generate_session_locally: true }).catch((e) => { shared = undefined; throw e; }));

const uploadDate = (after: string | null): 'all' | 'today' | 'week' | 'month' | 'year' => {
  const t = after ? Date.parse(after) : NaN;
  if (!Number.isFinite(t)) return 'all';
  const days = (Date.now() - t) / 8.64e7;
  return days <= 1 ? 'today' : days <= 7 ? 'week' : days <= 31 ? 'month' : days <= 366 ? 'year' : 'all';
};

const snippet = (v: Cached) => ({
  title: v.title, description: v.description, channelId: v.channelId, channelTitle: v.channelTitle, publishedAt: v.publishedAt,
  thumbnails: { medium: { url: v.thumbnail } },
});

type RequestAuth = { request(options: { url: string | URL; method?: string; params?: Record<string, unknown> }): Promise<{ data: unknown }> };

/**
 * `fallback` (optional) is created lazily the first time InnerTube fails or returns nothing,
 * e.g. a Data API key auth. After that every request goes to it, so IDs stay consistent.
 */
export function createInnertubeYouTubeAuth(getClient: () => Promise<Client> = defaultClient, fallback?: () => Promise<RequestAuth>) {
  const videos = new Map<string, Cached>();
  const channels = new Map<string, string>();
  const remember = (v: Cached | null) => { if (v) { videos.set(v.videoId, v); if (v.channelId && v.channelTitle) channels.set(v.channelId, v.channelTitle); } return v; };

  async function search(p: URLSearchParams) {
    const yt = await getClient();
    const d = p.get('videoDuration');
    const result = await yt.search(p.get('q') ?? '', {
      type: 'video',
      duration: d === 'long' ? 'over_twenty_mins' : d === 'medium' ? 'three_to_twenty_mins' : d === 'short' ? 'under_three_mins' : 'all',
      upload_date: uploadDate(p.get('publishedAfter')),
      prioritize: p.get('order') === 'viewCount' ? 'popularity' : 'relevance',
    });
    const max = Math.min(50, Number(p.get('maxResults') ?? 25) || 25);
    const items = (result.videos as unknown as Node[]).map((n) => remember(fromNode(n))).filter((v): v is Cached => !!v).slice(0, max);
    return { items: items.map((v) => ({ id: { kind: 'youtube#video', videoId: v.videoId }, snippet: snippet(v) })) };
  }

  async function playlistItems(p: URLSearchParams) {
    const playlistId = p.get('playlistId') ?? '';
    if (!/^UU[A-Za-z0-9_-]{22}$/.test(playlistId)) throw new Error('Unsupported playlist');
    const channelId = `UC${playlistId.slice(2)}`;
    const yt = await getClient();
    const channel = await yt.getChannel(channelId);
    const name = text(channel.metadata?.title);
    if (name) channels.set(channelId, name);
    const feed = await channel.getVideos();
    const items = (feed.videos as unknown as Node[]).map((n) => remember(fromNode(n, { id: channelId, name }))).filter((v): v is Cached => !!v).slice(0, 50);
    return { items: items.map((v) => ({ snippet: { ...snippet(v), resourceId: { videoId: v.videoId } }, contentDetails: { videoId: v.videoId, videoPublishedAt: v.publishedAt } })) };
  }

  async function videoList(p: URLSearchParams) {
    const ids = p.getAll('id').flatMap((x) => x.split(',')).filter((x) => /^[A-Za-z0-9_-]{11}$/.test(x)).slice(0, 50);
    const missing = ids.filter((id) => !videos.has(id));
    const yt = missing.length ? await getClient() : null;
    // Unknown IDs need one InnerTube call each; keep concurrency low.
    for (let i = 0; i < missing.length; i += 5) {
      await Promise.all(missing.slice(i, i + 5).map(async (id) => {
        try {
          const info = (await yt!.getBasicInfo(id)).basic_info;
          remember({
            videoId: id, title: info.title ?? '', description: (info.short_description ?? '').slice(0, 300), channelId: info.channel_id ?? '', channelTitle: info.author ?? '',
            publishedAt: info.publish_date ? new Date(info.publish_date).toISOString() : '', viewCount: info.view_count ?? 0, likeCount: info.like_count ?? 0, commentCount: 0,
            seconds: info.duration ?? 0, thumbnail: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
          });
        } catch { /* skip unavailable video */ }
      }));
    }
    return {
      items: ids.flatMap((id) => {
        const v = videos.get(id);
        return v ? [{ id, snippet: snippet(v), statistics: { viewCount: String(v.viewCount), likeCount: String(v.likeCount), commentCount: String(v.commentCount) }, contentDetails: { duration: isoDuration(v.seconds) } }] : [];
      }),
    };
  }

  function channelList(p: URLSearchParams) {
    const ids = p.getAll('id').flatMap((x) => x.split(','));
    return { items: ids.filter((id) => channels.has(id)).map((id) => ({ id, snippet: { title: channels.get(id) } })) };
  }

  let backup: Promise<RequestAuth> | null = null;
  const useBackup = () => (backup ??= fallback!());

  return {
    async request(options: { url: string | URL; method?: string; params?: Record<string, unknown> }) {
      const url = new URL(String(options.url));
      if ((options.method ?? 'GET').toUpperCase() !== 'GET') throw new Error('Unsupported YouTube request');
      const path = url.pathname.replace(/^\/youtube\/v3\//, '');
      if (!['search', 'videos', 'channels', 'playlistItems'].includes(path)) {
        const e = new Error('YouTube request failed') as Error & { response?: { status: number } };
        e.response = { status: 400 };
        throw e;
      }
      if (backup) return (await backup).request(options);
      const p = new URLSearchParams(url.search);
      for (const [k, v] of Object.entries(options.params ?? {})) {
        if (v == null) continue;
        p.delete(k);
        if (Array.isArray(v)) for (const item of v) p.append(k, String(item)); else p.set(k, String(v));
      }
      try {
        const data = path === 'search' ? await search(p) : path === 'videos' ? await videoList(p) : path === 'channels' ? channelList(p) : await playlistItems(p);
        const empty = Array.isArray((data as { items?: unknown[] }).items) && (data as { items: unknown[] }).items.length === 0;
        if (empty && fallback && path !== 'channels') throw new Error('EMPTY');
        return { data };
      } catch (error) {
        console.error('[innertube]', path, error instanceof Error ? error.message : error);
        if (fallback) {
          try { return await (await useBackup()).request(options); }
          catch (fallbackError) { console.error('[innertube] fallback failed', fallbackError instanceof Error ? fallbackError.message : fallbackError); throw fallbackError; }
        }
        if (error instanceof Error && error.message === 'EMPTY') return { data: { items: [] } };
        const e = new Error('YouTube request failed') as Error & { response?: { status: number } };
        e.response = { status: 502 };
        throw e;
      }
    },
  };
}
