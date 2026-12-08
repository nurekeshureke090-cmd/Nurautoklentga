import { createHmac } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { Composio } from '@composio/core';

// Composio is opt-in. A shared guest identity must never own a real connection.
export function composioOwner(authorization: string | null): string {
  const secret = process.env.JWT_SECRET;
  const token = authorization?.match(/^Bearer ([A-Za-z0-9._-]{1,8192})$/)?.[1];
  if (!secret || secret.length < 32 || !token) throw new Error('AUTH_REQUIRED');
  try {
    const payload = jwt.verify(token, secret, { algorithms: ['HS256'] });
    if (typeof payload !== 'object' || typeof payload.googleId !== 'string' || !/^\d{6,50}$/.test(payload.googleId) || typeof payload.exp !== 'number') throw new Error();
    return `nurauto_${createHmac('sha256', secret).update(`composio-youtube:${payload.googleId}`).digest('hex')}`;
  } catch { throw new Error('AUTH_REQUIRED'); }
}

export type ComposioSession = Awaited<ReturnType<Composio['sessions']['create']>>;

/** Only these expressly approved YouTube/identity scopes may appear in the auth config.
 * OAuth grants apply to Composio as well as this app; the proxy remains GET-only below. */
export function getApprovedYouTubeScopes(config: { toolkit?: { slug?: string }; status?: string; credentials?: Record<string, unknown> }, requireAnalytics = false): string[] {
  const prefix = 'https://www.googleapis.com/auth/';
  const readScope = `${prefix}youtube.readonly`;
  const analyticsScope = `${prefix}yt-analytics.readonly`;
  const allowed = new Set([readScope, analyticsScope, `${prefix}youtube`, `${prefix}youtube.force-ssl`, `${prefix}youtube.upload`, `${prefix}youtube.channel-memberships.creator`, `${prefix}youtubepartner`, `${prefix}youtubepartner-channel-audit`, 'openid', 'email', 'profile', `${prefix}userinfo.email`, `${prefix}userinfo.profile`]);
  const toScopes = (v: unknown): string[] => typeof v === 'string' ? v.split(/[\s,]+/).filter(Boolean) : Array.isArray(v) && v.every(x => typeof x === 'string') ? v.flatMap(x => x.split(/[\s,]+/).filter(Boolean)) : [];
  const scopes = [...new Set([...toScopes(config.credentials?.scopes), ...toScopes(config.credentials?.user_scopes)])].sort();
  if (config.toolkit?.slug !== 'youtube' || config.status !== 'ENABLED' || !scopes.includes(readScope) || (requireAnalytics && !scopes.includes(analyticsScope)) || scopes.some(scope => !allowed.has(scope))) throw new Error('YOUTUBE_CONFIG_REQUIRED');
  return scopes;
}

export function scopesMatch(left: unknown, right: string[]): boolean {
  if (!Array.isArray(left) || left.length !== right.length || left.some(scope => typeof scope !== 'string')) return false;
  const normalized = [...left].sort();
  return normalized.every((scope, index) => scope === right[index]);
}

export async function createComposioSession(authorization: string | null, requireAnalytics = false): Promise<{session:ComposioSession; scopes:string[]}> {
  const owner = composioOwner(authorization);
  const apiKey = process.env.COMPOSIO_API_KEY?.trim();
  const authConfigId = process.env.COMPOSIO_YOUTUBE_AUTH_CONFIG_ID?.trim();
  if (!apiKey || !authConfigId || !/^ac_[A-Za-z0-9_-]+$/.test(authConfigId)) throw new Error('NOT_CONFIGURED');
  const composio = new Composio({ apiKey, baseURL: 'https://backend.composio.dev', allowTracking: false });
  const config = await composio.authConfigs.get(authConfigId);
  const scopes = getApprovedYouTubeScopes(config, requireAnalytics);
  const session = await composio.sessions.create(owner, { toolkits: ['youtube'], authConfigs: { youtube: authConfigId }, instant: false, sandbox: { enable: false } });
  return {session, scopes};
}

export async function hasActiveYoutube(session: ComposioSession): Promise<boolean> {
  const toolkits = await session.toolkits({ toolkits: ['youtube'] });
  const item = toolkits.items.find(t => t.slug === 'youtube');
  return item?.connection?.isActive === true && item.connection.authConfig?.id === process.env.COMPOSIO_YOUTUBE_AUTH_CONFIG_ID?.trim();
}

export function safeConnectUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port || !(url.hostname === 'composio.dev' || url.hostname.endsWith('.composio.dev'))) return null;
    return url.href;
  } catch { return null; }
}

/** Restrict Composio proxy to the exact read endpoints used by the existing MCP. */
export function createReadOnlyYouTubeAuth(session: Pick<ComposioSession, 'proxyExecute'>) {
  return {
    async request(options: { url: string | URL; method?: string; params?: Record<string, unknown>; signal?: AbortSignal }) {
      const url = new URL(String(options.url));
      if ((options.method ?? 'GET').toUpperCase() !== 'GET' || url.protocol !== 'https:' || url.port || url.username || url.password || !((url.hostname === 'youtube.googleapis.com' && /^\/youtube\/v3\/(search|videos|channels|playlistItems)$/.test(url.pathname)) || (url.hostname === 'youtubeanalytics.googleapis.com' && url.pathname === '/v2/reports'))) throw new Error('Unsupported YouTube request');
      const parameters: Array<{ in: 'query'; name: string; value: string }> = [];
      for (const [name, value] of url.searchParams) parameters.push({in:'query',name,value});
      for (const [name, value] of Object.entries(options.params ?? {})) {
        if (value == null) continue;
        if (!/^[A-Za-z][A-Za-z0-9]*$/.test(name) || typeof value === 'object' && !Array.isArray(value)) throw new Error('Invalid YouTube parameters');
        parameters.push({in:'query',name,value:Array.isArray(value) ? value.join(',') : String(value)});
      }
      const result = await session.proxyExecute({ toolkit:'youtube', endpoint:`https://${url.hostname}${url.pathname}`, method:'GET', parameters });
      if (result.resultType !== 'completed' || result.status < 200 || result.status >= 300) {
        const error = new Error('YouTube proxy request failed') as Error & { response?: { status: number } };
        if (result.resultType === 'completed') error.response = { status: result.status };
        throw error;
      }
      return { data: result.data };
    },
  };
}
