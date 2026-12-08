// Live vidIQ analysis through Composio's vidIQ MCP toolkit.
// The site owner connects one vidIQ account in Composio (API key auth) and sets
// COMPOSIO_API_KEY + COMPOSIO_VIDIQ_CONNECTED_ACCOUNT_ID on the server. Each call
// spends that account's vidIQ credits (5 per tool), so callers must be signed in.

const COMPOSIO_EXECUTE = 'https://backend.composio.dev/api/v3/tools/execute/';
export const VIDIQ_TOOLS = Object.freeze({
  keywords: 'VIDIQ_MCP_VIDIQ_KEYWORD_RESEARCH',
  outliers: 'VIDIQ_MCP_VIDIQ_OUTLIERS',
});
type VidiqTool = typeof VIDIQ_TOOLS[keyof typeof VIDIQ_TOOLS];

/** Seed keyword and vidIQ language per research niche id. */
export const VIDIQ_NICHES: Readonly<Record<string, { keyword: string; language: string }>> = Object.freeze({
  history: { keyword: 'history documentary', language: 'en' },
  vault_verse: { keyword: 'history of money', language: 'en' },
  entire_history: { keyword: 'history documentary', language: 'en' },
  horror: { keyword: 'horror stories', language: 'en' },
  horror_espanol: { keyword: 'historias de terror', language: 'es' },
  war_stories: { keyword: 'war stories', language: 'en' },
});

export type VidiqKeyword = { keyword: string; volume?: number; competition?: number; overall?: number };
export type VidiqOutlier = { videoId: string; title: string; channelTitle?: string; views?: number; breakoutScore?: number; publishedAt?: string };
export type VidiqInsights = { keyword: string; keywords: VidiqKeyword[]; outliers: VidiqOutlier[]; notes: string[]; errors: string[] };

export function vidiqConfig(): { apiKey: string; connectedAccountId: string } {
  const apiKey = process.env.COMPOSIO_API_KEY?.trim();
  const connectedAccountId = process.env.COMPOSIO_VIDIQ_CONNECTED_ACCOUNT_ID?.trim();
  if (!apiKey || !connectedAccountId || !/^ca_[A-Za-z0-9_-]+$/.test(connectedAccountId)) throw new Error('NOT_CONFIGURED');
  return { apiKey, connectedAccountId };
}

export async function executeVidiqTool(slug: VidiqTool, args: Record<string, unknown>, fetchImpl: typeof fetch = fetch): Promise<unknown> {
  const { apiKey, connectedAccountId } = vidiqConfig();
  const version = process.env.COMPOSIO_VIDIQ_TOOL_VERSION?.trim();
  const response = await fetchImpl(COMPOSIO_EXECUTE + slug, {
    method: 'POST',
    headers: { 'x-api-key': apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ connected_account_id: connectedAccountId, arguments: args, ...(version ? { version } : {}) }),
    signal: AbortSignal.timeout(25_000),
  });
  const body = await response.json().catch(() => null) as { successful?: boolean; data?: unknown; error?: unknown } | null;
  if (!response.ok || !body || body.successful === false) {
    const reason = typeof body?.error === 'string' ? body.error : `HTTP ${response.status}`;
    throw new Error(/credit/i.test(reason) ? 'NO_CREDITS' : `VIDIQ_FAILED: ${reason.slice(0, 200)}`);
  }
  return body.data;
}

/** Composio may return MCP content blocks, structured content, or plain JSON; collect every object. */
export function collectObjects(value: unknown, depth = 0, out: Record<string, unknown>[] = []): Record<string, unknown>[] {
  if (depth > 6 || value == null) return out;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try { collectObjects(JSON.parse(trimmed), depth + 1, out); } catch { /* plain text */ }
    }
    return out;
  }
  if (Array.isArray(value)) { for (const item of value) collectObjects(item, depth + 1, out); return out; }
  if (typeof value === 'object') {
    out.push(value as Record<string, unknown>);
    for (const child of Object.values(value)) if (typeof child === 'object' || typeof child === 'string') collectObjects(child, depth + 1, out);
  }
  return out;
}

export function collectText(value: unknown, depth = 0, out: string[] = []): string[] {
  if (depth > 6 || value == null) return out;
  if (typeof value === 'string') { const t = value.trim(); if (t && !t.startsWith('{') && !t.startsWith('[')) out.push(t); return out; }
  if (Array.isArray(value)) { for (const v of value) collectText(v, depth + 1, out); return out; }
  if (typeof value === 'object') {
    const rec = value as Record<string, unknown>;
    if (rec.type === 'text' && typeof rec.text === 'string') { collectText(rec.text, depth + 1, out); return out; }
    for (const v of Object.values(rec)) if (typeof v === 'object' || typeof v === 'string') collectText(v, depth + 1, out);
  }
  return out;
}

const num = (v: unknown): number | undefined => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v.replace(/,/g, '')) : NaN;
  return Number.isFinite(n) ? n : undefined;
};
const str = (v: unknown, max = 300): string | undefined => typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined;

export function parseKeywords(data: unknown): VidiqKeyword[] {
  const seen = new Set<string>(); const rows: VidiqKeyword[] = [];
  for (const o of collectObjects(data)) {
    const keyword = str(o.keyword ?? o.term ?? o.query, 150);
    if (!keyword || seen.has(keyword.toLowerCase())) continue;
    const volume = num(o.volume ?? o.searchVolume ?? o.monthlySearches ?? o.estimatedMonthlySearch);
    const competition = num(o.competition ?? o.competitionScore);
    const overall = num(o.overall ?? o.overallScore ?? o.score);
    if (volume === undefined && competition === undefined && overall === undefined) continue;
    seen.add(keyword.toLowerCase());
    rows.push({ keyword, ...(volume !== undefined ? { volume } : {}), ...(competition !== undefined ? { competition } : {}), ...(overall !== undefined ? { overall } : {}) });
  }
  return rows.slice(0, 30);
}

export function parseOutliers(data: unknown): VidiqOutlier[] {
  const seen = new Set<string>(); const rows: VidiqOutlier[] = [];
  for (const o of collectObjects(data)) {
    const videoId = str(o.videoId ?? o.video_id ?? o.id, 20);
    const title = str(o.title);
    if (!videoId || !/^[A-Za-z0-9_-]{11}$/.test(videoId) || !title || seen.has(videoId)) continue;
    seen.add(videoId);
    const channel = o.channel && typeof o.channel === 'object' ? o.channel as Record<string, unknown> : {};
    const views = num(o.views ?? o.viewCount ?? o.view_count);
    const breakoutScore = num(o.breakoutScore ?? o.outlierScore ?? o.score);
    rows.push({
      videoId, title,
      ...(str(o.channelTitle ?? o.channelName ?? channel.title ?? channel.name, 200) ? { channelTitle: str(o.channelTitle ?? o.channelName ?? channel.title ?? channel.name, 200) } : {}),
      ...(views !== undefined ? { views } : {}),
      ...(breakoutScore !== undefined ? { breakoutScore } : {}),
      ...(str(o.publishedAt ?? o.published_at, 40) ? { publishedAt: str(o.publishedAt ?? o.published_at, 40) } : {}),
    });
  }
  return rows.slice(0, 20);
}

export async function getVidiqInsights(nicheId: string, fetchImpl: typeof fetch = fetch): Promise<VidiqInsights> {
  const niche = Object.prototype.hasOwnProperty.call(VIDIQ_NICHES, nicheId) ? VIDIQ_NICHES[nicheId] : undefined;
  if (!niche) throw new Error('INVALID_NICHE');
  vidiqConfig();
  const [kw, out] = await Promise.allSettled([
    executeVidiqTool(VIDIQ_TOOLS.keywords, { mode: 'research', keyword: niche.keyword, limit: 20 }, fetchImpl),
    executeVidiqTool(VIDIQ_TOOLS.outliers, { keyword: niche.keyword, language: niche.language, contentType: 'long', limit: 12, minViews: 10_000, publishedWithin: 'sixMonths' }, fetchImpl),
  ]);
  const errors: string[] = [];
  for (const r of [kw, out]) if (r.status === 'rejected') errors.push(r.reason instanceof Error ? r.reason.message : 'VIDIQ_FAILED');
  if (errors.length === 2) throw new Error(errors.includes('NO_CREDITS') ? 'NO_CREDITS' : errors[0]);
  const notes = [...(kw.status === 'fulfilled' ? collectText(kw.value) : []), ...(out.status === 'fulfilled' ? collectText(out.value) : [])]
    .filter((t) => /^note:/i.test(t)).slice(0, 4).map((t) => t.slice(0, 400));
  return {
    keyword: niche.keyword,
    keywords: kw.status === 'fulfilled' ? parseKeywords(kw.value) : [],
    outliers: out.status === 'fulfilled' ? parseOutliers(out.value) : [],
    notes,
    errors,
  };
}
