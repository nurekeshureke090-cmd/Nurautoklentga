import { getDatabaseSafe } from '../../database/resilient.js';
import { logger } from '../../utils/logger.js';
import { YouTubeService } from './youtube.service.js';
import { getCookieAccount, setCookieAccount } from './youtube.cookie-store.js';
import { channelTextUpdate, compareDirection, type VideoSignals } from './channel-direction.js';

export interface AudienceDirection {
  aligned: boolean;
  tags: string[];
  updatedAt: string;
  channelUpdated: boolean;
}

function mapVideos(items: unknown): VideoSignals[] {
  if (!Array.isArray(items)) return [];
  return items.flatMap((item) => {
    if (!item || typeof item !== 'object') return [];
    const row = item as { id?: unknown; snippet?: { categoryId?: unknown; description?: unknown; tags?: unknown }; topicDetails?: { topicIds?: unknown; topicCategories?: unknown } };
    const id = typeof row.id === 'string' ? row.id : '';
    if (!id) return [];
    const tags = Array.isArray(row.snippet?.tags) ? row.snippet.tags.filter((tag): tag is string => typeof tag === 'string') : [];
    const topicIds = Array.isArray(row.topicDetails?.topicIds) ? row.topicDetails.topicIds.filter((topic): topic is string => typeof topic === 'string') : [];
    const topicLabels = Array.isArray(row.topicDetails?.topicCategories)
      ? row.topicDetails.topicCategories.filter((topic): topic is string => typeof topic === 'string').map((topic) => decodeURIComponent(topic.split('/').pop() || '').replace(/_/g, ' '))
      : [];
    return [{
      id,
      categoryId: typeof row.snippet?.categoryId === 'string' ? row.snippet.categoryId : '',
      topicIds,
      topicLabels,
      tags,
      description: typeof row.snippet?.description === 'string' ? row.snippet.description.slice(0, 1500) : '',
    }];
  });
}

async function google(token: string, url: string, init?: RequestInit): Promise<unknown> {
  const response = await fetch(url, { ...init, headers: { Authorization: `Bearer ${token}`, 'content-type': 'application/json', ...(init?.headers ?? {}) } });
  if (!response.ok) throw new Error(`YouTube ${response.status}`);
  return response.json();
}

function saveDirection(userId: number, direction: AudienceDirection) {
  const account = getCookieAccount(userId);
  if (account) setCookieAccount({ ...account, audience_direction: JSON.stringify(direction) } as typeof account);
  const db = getDatabaseSafe();
  if (!db) return;
  db.exec('CREATE TABLE IF NOT EXISTS channel_direction (user_id INTEGER PRIMARY KEY, payload TEXT NOT NULL, updated_at TEXT)');
  db.prepare('INSERT INTO channel_direction (user_id, payload, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at').run(userId, JSON.stringify(direction), direction.updatedAt);
}

const youtubeService = new YouTubeService();

export function loadAudienceDirection(userId: number): AudienceDirection | null {
  const account = getCookieAccount(userId) as { audience_direction?: string } | null;
  const raw = account?.audience_direction;
  if (raw) {
    try { return JSON.parse(raw) as AudienceDirection; } catch { /* fall through */ }
  }
  const db = getDatabaseSafe();
  if (!db) return null;
  try {
    const row = db.prepare('SELECT payload FROM channel_direction WHERE user_id = ?').get(userId) as { payload?: string } | undefined;
    return row?.payload ? JSON.parse(row.payload) as AudienceDirection : null;
  } catch {
    return null;
  }
}

/** Compare the connected channel with the videos viewers click through to. No page is added. */
export async function alignConnectedChannel(userId: number): Promise<AudienceDirection | null> {
  const account = await youtubeService.getFreshAccount(userId);
  if (!account) return null;
  const token = account.access_token;
  const channel = await google(token, `https://www.googleapis.com/youtube/v3/channels?part=contentDetails,brandingSettings,snippet&id=${encodeURIComponent(account.channel_id)}`) as {
    items?: Array<{ contentDetails?: { relatedPlaylists?: { uploads?: string } }; brandingSettings?: { channel?: { description?: string; keywords?: string } } }>;
  };
  const item = channel.items?.[0];
  const uploads = item?.contentDetails?.relatedPlaylists?.uploads;
  if (!uploads) return null;
  const playlist = await google(token, `https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&maxResults=15&playlistId=${encodeURIComponent(uploads)}`) as { items?: Array<{ contentDetails?: { videoId?: string } }> };
  const ownIds = (playlist.items ?? []).map((row) => row.contentDetails?.videoId).filter((id): id is string => !!id);
  if (!ownIds.length) return null;
  const own = mapVideos((await google(token, `https://www.googleapis.com/youtube/v3/videos?part=snippet,topicDetails&id=${ownIds.join(',')}`)) as { items?: unknown }).slice(0, 15);
  if (!own.length) return null;

  let trendIds: string[] = [];
  const end = new Date();
  const start = new Date(end.getTime() - 28 * 86_400_000);
  const day = (date: Date) => date.toISOString().slice(0, 10);
  try {
    const report = await google(token, `https://youtubeanalytics.googleapis.com/v2/reports?ids=channel==${encodeURIComponent(account.channel_id)}&startDate=${day(start)}&endDate=${day(end)}&metrics=views&dimensions=insightTrafficSourceDetail&filters=insightTrafficSourceType==RELATED_VIDEO&sort=-views&maxResults=15`) as { rows?: unknown[] };
    trendIds = (report.rows ?? []).flatMap((row) => Array.isArray(row) && typeof row[0] === 'string' ? [row[0]] : []);
  } catch (error) {
    logger.warn('Audience trend report unavailable', { error: error instanceof Error ? error.message : 'unknown' });
  }
  if (!trendIds.length) {
    const category = own.map((video) => video.categoryId).find(Boolean) || '27';
    const popular = await google(token, `https://www.googleapis.com/youtube/v3/videos?part=id&chart=mostPopular&videoCategoryId=${encodeURIComponent(category)}&maxResults=15&regionCode=US`) as { items?: Array<{ id?: string }> };
    trendIds = (popular.items ?? []).map((row) => row.id).filter((id): id is string => !!id);
  }
  trendIds = trendIds.filter((id) => !ownIds.includes(id)).slice(0, 15);
  if (!trendIds.length) return null;
  const trends = mapVideos((await google(token, `https://www.googleapis.com/youtube/v3/videos?part=snippet,topicDetails&id=${trendIds.join(',')}`)) as { items?: unknown });
  const match = compareDirection(own, trends);
  let channelUpdated = false;
  if (!match.aligned) {
    const branding = item?.brandingSettings?.channel ?? {};
    const next = channelTextUpdate({ description: branding.description ?? '', keywords: branding.keywords ?? '' }, match.missingTags);
    if (next) {
      try {
        await google(token, `https://www.googleapis.com/youtube/v3/channels?part=brandingSettings`, {
          method: 'PUT',
          body: JSON.stringify({ id: account.channel_id, brandingSettings: { channel: { description: next.description, keywords: next.keywords } } }),
        });
        channelUpdated = true;
      } catch (error) {
        logger.warn('Channel tags were not updated; reconnect so the channel permission is granted', { error: error instanceof Error ? error.message : 'unknown' });
      }
    }
  }
  const direction: AudienceDirection = { aligned: match.aligned, tags: match.directionTags.slice(0, 8), updatedAt: new Date().toISOString(), channelUpdated };
  saveDirection(userId, direction);
  logger.info('Channel audience direction stored', { userId, aligned: direction.aligned, channelUpdated });
  return direction;
}
