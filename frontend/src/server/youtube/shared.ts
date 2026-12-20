import jwt from 'jsonwebtoken';
import { createHash } from 'node:crypto';
import { sharedDatabase } from '../cloud-backup/mongo';
import { MongoServerError, type Collection } from 'mongodb';

/** Verify the site's JWT, never accept a Google OAuth token as the site identity. */
export function requireSharedYouTubeUser(authorization: string | null): string {
  const secret=process.env.JWT_SECRET;
  const token=authorization?.match(/^Bearer ([A-Za-z0-9._-]{1,8192})$/)?.[1];
  if (!secret || secret.length<32) throw new Error('SITE_AUTH_NOT_CONFIGURED');
  if(!token) throw new Error('AUTH_REQUIRED');
  try {
    const payload=jwt.verify(token,secret,{algorithms:['HS256']});
    if(typeof payload !== 'object' || typeof payload.exp !== 'number' || typeof payload.googleId !== 'string' || !/^\d{6,50}$/.test(payload.googleId)) throw new Error();
    return payload.googleId;
  } catch { throw new Error('AUTH_REQUIRED'); }
}

/** A fixed GET-only API key proxy; never returns the key or provider errors. */
export function createSharedYouTubeAuth(key:string, requestFetch:typeof fetch = fetch) {
  return {
    async request(options: {url:string | URL;method?:string;params?:Record<string,unknown>;signal?:AbortSignal}) {
      const url=new URL(String(options.url));
      if((options.method ?? 'GET').toUpperCase()!=='GET' || url.protocol!=='https:' || url.hostname!=='youtube.googleapis.com' || url.port || url.username || url.password || !/^\/youtube\/v3\/(search|videos|channels|playlistItems)$/.test(url.pathname)) throw new Error('Unsupported YouTube request');
      for (const [name,value] of Object.entries(options.params ?? {})) {
        if(value == null) continue;
        if (!/^[A-Za-z][A-Za-z0-9]*$/.test(name) || name.toLowerCase()==='key' || typeof value==='object' && !Array.isArray(value)) throw new Error('Invalid YouTube parameters');
        url.searchParams.delete(name);
        if(Array.isArray(value)) for(const item of value) url.searchParams.append(name,String(item));
        else url.searchParams.set(name,String(value));
      }
      if (url.searchParams.has('key')) throw new Error('Invalid YouTube parameters');
      const response=await requestFetch(url,{method:'GET',headers:{'x-goog-api-key':key},cache:'no-store',redirect:'error',signal:options.signal});
      if(!response.ok){const error=new Error('YouTube request failed') as Error & {response?:{status:number}};error.response={status:response.status};throw error;}
      return {data:await response.json()};
    },
  };
}

// One document per UTC day makes both limits a single atomic MongoDB update.
// Failed reservations or failed YouTube requests are never refunded.
// Competitor research uses 4 recent + 2 evergreen searches (600 units), one channels
// request, up to 35 uploads playlists and 6 video-detail pages: reserve 700 units.
const RESERVATION: Record<string, number> = {search_niche_videos: 450, research_competitor_channels: 700, research_reference_channels: 20, validate_topic_videos: 110};
type QuotaDocument = { _id: string; total: number; users: Record<string, number>; expiresAt: Date };
let quotaIndex: Promise<unknown> | undefined;
async function quotaCollection(): Promise<Collection<QuotaDocument>> {
  const collection = (await sharedDatabase()).collection<QuotaDocument>('youtube_quota');
  if (!quotaIndex) quotaIndex = collection.createIndex({expiresAt: 1}, {expireAfterSeconds: 0}).catch(e => { quotaIndex = undefined; throw e; });
  await quotaIndex;
  return collection;
}

export async function reserveSharedYouTubeQuota(user: string, tool: string, getCollection = quotaCollection): Promise<void> {
  const cost = RESERVATION[tool];
  if (!cost || !/^\d{6,50}$/.test(user)) throw new Error('QUOTA_UNAVAILABLE');
  const day = new Date().toISOString().slice(0,10);
  const userField = `users.u${createHash('sha256').update(user).digest('hex')}`;
  try {
    const collection = await getCollection();
    // Insert-only initialization; concurrent creators can get duplicate-key errors.
    try {
      await collection.updateOne({_id: day}, {$setOnInsert: {total:0, users:{}, expiresAt:new Date(Date.now()+3*86400000)}}, {upsert:true, writeConcern:{w:'majority',wtimeoutMS:8000}});
    } catch (error) {
      if (!(error instanceof MongoServerError) || error.code !== 11000) throw error;
    }
    const result = await collection.updateOne({
      _id:day,
      total:{$lte:8000-cost},
      $or:[{[userField]:{$exists:false}}, {[userField]:{$lte:1500-cost}}],
    }, {$inc:{total:cost,[userField]:cost}}, {writeConcern:{w:'majority',wtimeoutMS:8000}});
    if (!result.acknowledged) throw new Error('QUOTA_UNAVAILABLE');
    if (result.matchedCount !== 1) throw new Error('QUOTA_EXCEEDED');
  } catch (error) {
    if (error instanceof Error && error.message === 'QUOTA_EXCEEDED') throw error;
    throw new Error('QUOTA_UNAVAILABLE');
  }
}

// Public search results are identical for every user, so a shared cache saves quota.
type CacheDocument = { _id: string; value: unknown; expiresAt: Date };
let cacheIndex: Promise<unknown> | undefined;
async function cacheCollection(): Promise<Collection<CacheDocument>> {
  const collection = (await sharedDatabase()).collection<CacheDocument>('youtube_cache');
  if (!cacheIndex) cacheIndex = collection.createIndex({expiresAt: 1}, {expireAfterSeconds: 0}).catch(e => { cacheIndex = undefined; throw e; });
  await cacheIndex;
  return collection;
}

export const SHARED_CACHE_TTL_MS = 6 * 3600_000;

// Bump when reference-only channel scope, transcript sampling or visual evidence changes.
const CACHE_VERSION = 'reference-v8-three-approved-channels-captions-thumbnails';

export function sharedCacheKey(tool: string, args: Record<string, unknown>): string {
  const sorted = Object.keys(args).sort().map(k => [k, args[k]]);
  return createHash('sha256').update(JSON.stringify([CACHE_VERSION, tool, sorted])).digest('hex');
}

/** Returns a cached result or null. Cache failures never block a request. */
export async function readSharedYouTubeCache(key: string, getCollection = cacheCollection): Promise<unknown | null> {
  try {
    const doc = await (await getCollection()).findOne({_id: key});
    return doc && doc.expiresAt.getTime() > Date.now() ? doc.value : null;
  } catch { return null; }
}

export async function writeSharedYouTubeCache(key: string, value: unknown, getCollection = cacheCollection, ttlMs = SHARED_CACHE_TTL_MS): Promise<void> {
  try {
    await (await getCollection()).updateOne({_id: key}, {$set: {value, expiresAt: new Date(Date.now() + ttlMs)}}, {upsert: true});
  } catch { /* best effort */ }
}
