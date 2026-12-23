import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { google } from 'googleapis';
import { CallToolResultSchema } from '@modelcontextprotocol/sdk/types.js';
import { createYouTubeMarketingServer, READ_TOOLS, NICHES } from '@/server/youtube-marketing/server.mjs';
import { createComposioSession, createReadOnlyYouTubeAuth, hasActiveYoutube } from '@/server/composio/youtube';
import { createInnertubeYouTubeAuth } from '@/server/youtube/innertube';
import { createSharedYouTubeAuth, readSharedYouTubeCache, requireSharedYouTubeUser, reserveSharedYouTubeQuota, sharedCacheKey, writeSharedYouTubeCache } from '@/server/youtube/shared';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const headers = { 'Cache-Control': 'no-store, private', 'X-Content-Type-Options': 'nosniff' };
const reply = (message: string, status: number) => Response.json({ error: message }, { status, headers });

export async function POST(request: Request) {
  // Only the page at this same origin can initiate this token-bearing request.
  const origin = request.headers.get('origin');
  // Next may normalize request.url to the internal bind host (0.0.0.0). Compare
  // the browser Origin to the externally requested Host instead of that URL.
  try {
    const parsed = new URL(origin ?? '');
    const host = request.headers.get('host');
    const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
    if (!host || parsed.host.toLowerCase() !== host.toLowerCase() || !['http:', 'https:'].includes(parsed.protocol) || (forwardedProto && `${forwardedProto}:` !== parsed.protocol)) return reply('So‘rov manbasi noto‘g‘ri.', 403);
  } catch { return reply('So‘rov manbasi noto‘g‘ri.', 403); }
  const tool = new URL(request.url).searchParams.get('tool') ?? '';
  if (!READ_TOOLS.includes(tool)) return reply('Bu vosita yoqilmagan.', 400);
  const niche = new URL(request.url).searchParams.get('niche');
  const daysParam = new URL(request.url).searchParams.get('days');
  const hasNiche = tool === 'search_niche_videos' || tool === 'research_competitor_channels';
  if (hasNiche ? !niche || !Object.hasOwn(NICHES, niche) : niche !== null) return reply('Nisha noto‘g‘ri.', 400);
  if (tool === 'research_competitor_channels' || tool === 'validate_topic_videos' ? !daysParam || !['7','14','30','90','365'].includes(daysParam) : daysParam !== null) return reply('Davr noto‘g‘ri.', 400);
  const duration = new URL(request.url).searchParams.get('duration');
  if ((tool === 'validate_topic_videos' && duration === null) || (duration !== null && (!['research_competitor_channels','validate_topic_videos'].includes(tool) || !['any','medium','long'].includes(duration)))) return reply('Video davomiyligi noto‘g‘ri.', 400);
  const query = new URL(request.url).searchParams.get('query');
  if (tool === 'validate_topic_videos' ? !query || query.trim().length < 2 || query.length > 120 : query !== null) return reply('Qidiruv so‘zi noto‘g‘ri.', 400);
  const videoId = new URL(request.url).searchParams.get('videoId');
  if (tool === 'get_video_retention' ? !videoId || !/^[A-Za-z0-9_-]{11}$/.test(videoId) : videoId !== null) return reply('Video ID noto‘g‘ri.', 400);
  const streaming = new URL(request.url).searchParams.get('stream');
  if (streaming !== null && (streaming !== '1' || tool !== 'research_competitor_channels')) return reply('Oqim parametri noto‘g‘ri.', 400);
  const provider = request.headers.get('x-nurauto-youtube-provider');
  if (provider && !['composio','shared','free'].includes(provider)) return reply('YouTube ulanish turi noto‘g‘ri.', 400);
  const args: Record<string, unknown> = tool === 'get_video_retention' ? {videoId: videoId!} : tool === 'validate_topic_videos' ? {query:query!, days:Number(daysParam), duration:duration!} : tool === 'research_competitor_channels' ? { niche: niche!, days: Number(daysParam), ...(duration ? { duration } : {}) } : tool === 'search_niche_videos' ? { niche: niche! } : {};
  // The fixed three-channel reference mode performs no search.list calls:
  // 3 uploads playlists + 1 channels lookup + up to 2 video-stat batches.
  const quotaTool = tool === 'research_competitor_channels' && niche === 'vault_verse'
    ? 'research_reference_channels'
    : tool;
  let auth: unknown;
  let cacheKey: string | null = null;
  const cachedReply = (cached: unknown) => streaming === '1'
    ? new Response(`${JSON.stringify({ type: 'result', data: cached })}\n`, { headers: { ...headers, 'Content-Type': 'application/x-ndjson; charset=utf-8', 'X-Nurauto-Cache': 'hit' } })
    : Response.json({ tool, data: cached }, { headers: { ...headers, 'X-Nurauto-Cache': 'hit' } });
  if (provider === 'free') {
    // Free InnerTube source (youtubei.js): no API key and no Data API quota.
    if (!['search_niche_videos','research_competitor_channels','validate_topic_videos'].includes(tool)) return reply('Bepul manba faqat ochiq qidiruv uchun.', 400);
    cacheKey = sharedCacheKey(`free:${niche === 'horror' || niche === 'horror_espanol' ? 'horror2d-v3' : 'v2'}:${tool}`, args);
    const cached = await readSharedYouTubeCache(cacheKey);
    if (cached !== null) return cachedReply(cached);
    // If InnerTube is blocked or returns nothing, fall back to the site's Data API key
    // (signed-in users only; quota is reserved only when the fallback is actually used).
    let fallback: (() => Promise<{ request: ReturnType<typeof createSharedYouTubeAuth>['request'] }>) | undefined;
    const key = process.env.SHARED_YOUTUBE_API_KEY?.trim();
    let user: string | null = null;
    try { user = requireSharedYouTubeUser(request.headers.get('authorization')); } catch { user = null; }
    if (key && user) {
      const owner = user;
      fallback = async () => { await reserveSharedYouTubeQuota(owner, quotaTool); return createSharedYouTubeAuth(key); };
    }
    auth = createInnertubeYouTubeAuth(undefined, fallback);
  } else if (provider === 'shared') {
    if (!['search_niche_videos','research_competitor_channels','validate_topic_videos'].includes(tool)) return reply('Umumiy kalit faqat ochiq qidiruv uchun.', 400);
    let user: string;
    try { user = requireSharedYouTubeUser(request.headers.get('authorization')); }
    catch (error) { return error instanceof Error && error.message === 'SITE_AUTH_NOT_CONFIGURED' ? reply('Sayt sessiyasi serverda sozlanmagan.',503) : reply('Shaxsiy hisob bilan saytga kiring. Mehmon hisobi qo‘llanmaydi.',401); }
    const key=process.env.SHARED_YOUTUBE_API_KEY?.trim();
    if(!key) return reply('Umumiy YouTube API kaliti serverda sozlanmagan.',503);
    // Same public query in the last 6 hours: answer from cache and spend no quota.
    cacheKey = sharedCacheKey(`${niche === 'horror' || niche === 'horror_espanol' ? 'horror2d-v3' : 'v2'}:${tool}`, args);
    const cached = await readSharedYouTubeCache(cacheKey);
    if (cached !== null) return cachedReply(cached);
    let quotaLeft = true;
    try { await reserveSharedYouTubeQuota(user, quotaTool); }
    catch (error) {
      if (!(error instanceof Error && error.message === 'QUOTA_EXCEEDED')) return reply('Umumiy qidiruvning kvota himoyasi sozlanmagan yoki vaqtincha ishlamayapti.',503);
      quotaLeft = false;
    }
    // Daily limit reached: fall back to the free InnerTube source instead of failing.
    auth = quotaLeft ? createSharedYouTubeAuth(key) : createInnertubeYouTubeAuth();
  } else if (provider === 'composio') {
    if (!['search_niche_videos', 'research_competitor_channels', 'validate_topic_videos', 'get_channel_overview', 'get_all_videos', 'get_video_retention'].includes(tool)) return reply('Bu vosita Composio sinovida mavjud emas.', 400);
    try {
      const {session} = await createComposioSession(request.headers.get('authorization'), tool === 'get_video_retention');
      if (!await hasActiveYoutube(session)) return reply('Composio orqali YouTube’ni ulang va holatini tekshiring.', 401);
      auth = createReadOnlyYouTubeAuth(session);
    } catch (error) {
      const reason = error instanceof Error ? error.message : '';
      if (reason === 'AUTH_REQUIRED') return reply('Shaxsiy hisob bilan saytga kiring. Mehmon hisobi qo‘llanmaydi.', 401);
      if (reason === 'NOT_CONFIGURED' || reason === 'YOUTUBE_CONFIG_REQUIRED') return reply('Composio sozlamasi yoki talab qilinadigan YouTube/Analytics scope tasdiqlanmadi.', 503);
      return reply('Composio ulanishini tekshirib bo‘lmadi.', 502);
    }
  } else {
    const token = request.headers.get('authorization')?.match(/^Bearer ([A-Za-z0-9._-]{1,4096})$/)?.[1];
    if (!token) return reply('Google ruxsati topilmadi. Kanalni qayta ulang.', 401);
    const directAuth = new google.auth.OAuth2();
    directAuth.setCredentials({ access_token: token });
    auth = directAuth;
  }
  const server = createYouTubeMarketingServer(auth);
  const client = new Client({ name: 'nurauto-studio', version: '1.0.0' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  if (streaming === '1') {
    const encoder = new TextEncoder();
    let open = true;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const emit = (value: unknown) => { if (open) { try { controller.enqueue(encoder.encode(`${JSON.stringify(value)}\n`)); } catch { open = false; } } };
        void (async () => {
          try {
            await server.connect(serverTransport);
            await client.connect(clientTransport);
            const result = await client.callTool({ name: tool, arguments: args }, CallToolResultSchema, {
              timeout: 45_000,
              signal: request.signal,
              onprogress: (progress) => {
                if (!progress.message) return;
                try { emit({ type: 'progress', completed: progress.progress, total: progress.total, data: JSON.parse(progress.message) }); } catch { /* ignore malformed progress */ }
              },
            });
            const content = Array.isArray(result.content) ? result.content : [];
            const item = content.find((part: unknown) => typeof part === 'object' && part !== null && 'type' in part && part.type === 'text' && 'text' in part);
            if (!item || typeof item.text !== 'string') throw new Error('MCP javobi bo‘sh.');
            if (result.isError) { emit({ type: 'error', message: item.text }); return; }
            const data = JSON.parse(item.text);
            if (cacheKey) await writeSharedYouTubeCache(cacheKey, data);
            emit({ type: 'result', data });
          } catch {
            emit({ type: 'error', message: 'MCP yoki YouTube bilan ulanish amalga oshmadi.' });
          } finally {
            await Promise.allSettled([client.close(), server.close()]);
            if (open) { open = false; controller.close(); }
          }
        })();
      },
      cancel() { open = false; void Promise.allSettled([client.close(), server.close()]); },
    });
    return new Response(stream, { headers: { ...headers, 'Content-Type': 'application/x-ndjson; charset=utf-8', 'X-Accel-Buffering': 'no' } });
  }
  try {
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    const result = await client.callTool({ name: tool, arguments: args }, CallToolResultSchema, { timeout: 45_000 });
    const content = Array.isArray(result.content) ? result.content : [];
    const text = content.find((item: unknown) => typeof item === 'object' && item !== null && 'type' in item && item.type === 'text' && 'text' in item)?.text;
    if (typeof text !== 'string') return reply('MCP javobi bo‘sh.', 502);
    if (result.isError) return reply(text, 502);
    const data = JSON.parse(text);
    if (cacheKey) await writeSharedYouTubeCache(cacheKey, data);
    return Response.json({ tool, data }, { headers });
  } catch {
    return reply('MCP yoki YouTube bilan ulanish amalga oshmadi.', 502);
  } finally {
    await Promise.allSettled([client.close(), server.close()]);
  }
}
