import { createHash, randomBytes } from 'node:crypto';
import { MongoClient, MongoServerError, type Db } from 'mongodb';
import type { User } from '../../types/index.js';
import { generateAccessToken } from './jwt.js';

/** Explicit opt-in prevents silently migrating or replacing existing SQLite users. */
export function mongoAuthEnabled(): boolean { return process.env.MONGO_AUTH_ENABLED === 'true'; }
let clientPromise: Promise<MongoClient> | undefined;
// Atlas can refuse writes while existing users and valid sessions remain readable.
export function isStorageQuota(error: unknown): boolean {
  return error instanceof Error && /over (?:your |the )?(?:data |storage |space )?quota|space quota|exceeded (?:the )?storage limit/i.test(error.message);
}
let indexes: Promise<unknown> | undefined;
async function database(): Promise<Db> {
  const uri = process.env.MONGODB_URI?.trim();
  const name = process.env.MONGODB_DB?.trim() || 'nurauto';
  if (!uri || !/^mongodb(?:\+srv)?:\/\//.test(uri) || !/^[A-Za-z0-9_-]{1,50}$/.test(name) || (process.env.JWT_SECRET ?? '').length < 32) throw new Error('MONGO_AUTH_NOT_CONFIGURED');
  if (!clientPromise) {
    const client = new MongoClient(uri, {maxPoolSize:5, serverSelectionTimeoutMS:8000});
    clientPromise = client.connect().catch(async error => { clientPromise=undefined; await client.close().catch(()=>{}); throw error; });
  }
  const db = (await clientPromise).db(name);
  if (!indexes) indexes = Promise.all([
    db.collection('auth_users').createIndex({id:1},{unique:true}),
    db.collection('auth_sessions').createIndex({expiresAt:1},{expireAfterSeconds:0}),
  ]).catch(error => { indexes=undefined; throw error; });
  try { await indexes; } catch (error) {
    if (!isStorageQuota(error)) throw error;
    // Never create a user or refresh token without the expected indexes.
    const [users, sessions] = await Promise.all([
      db.collection('auth_users').indexes(), db.collection('auth_sessions').indexes()
    ]);
    if (!users.some(i=>i.unique && i.key.id===1 && Object.keys(i.key).length===1) ||
        !sessions.some(i=>i.key.expiresAt===1 && i.expireAfterSeconds===0)) throw error;
  }
  return db;
}
type MongoUser = User & {_id: string};
type MongoSession = {_id: string; userId: number; expiresAt: Date};
const digest = (token: string) => createHash('sha256').update(token).digest('hex');
const validToken = (token: string) => /^[0-9a-f]{128}$/.test(token);

export async function upsertGoogleUser(profile: {googleId:string;email:string;name:string;avatar:string|null}, getDb = database): Promise<User> {
  if (!/^\d{6,50}$/.test(profile.googleId) || !profile.email || profile.email.length > 320 || profile.name.length > 500) throw new Error('INVALID_GOOGLE_PROFILE');
  const db=await getDb(), users=db.collection<MongoUser>('auth_users');
  const existing=await users.findOne({_id:profile.googleId});
  if (existing && existing.google_id===profile.googleId && existing.email===profile.email &&
      existing.name===profile.name && existing.avatar===profile.avatar) return existing;
  if (!existing) {
    // Reserve numeric IDs in a disjoint range from ordinary SQLite IDs; never reuse.
    const counter=await db.collection<{_id:string;value:number}>('auth_counters').findOneAndUpdate({_id:'users'}, {$inc:{value:1}}, {upsert:true,returnDocument:'after',writeConcern:{w:'majority',wtimeoutMS:8000}});
    if (!counter || !Number.isSafeInteger(counter.value) || counter.value < 1 || counter.value > 1_000_000_000) throw new Error('INVALID_USER_COUNTER');
    const now=new Date().toISOString();
    try {
      await users.insertOne({_id:profile.googleId,id:1_000_000_000+counter.value,google_id:profile.googleId,email:profile.email,name:profile.name,avatar:profile.avatar,created_at:now,updated_at:now},{writeConcern:{w:'majority',wtimeoutMS:8000}});
    } catch(error) { if (!(error instanceof MongoServerError) || error.code!==11000) throw error; }
  }
  const updated=await users.findOneAndUpdate({_id:profile.googleId}, {$set:{email:profile.email,name:profile.name,avatar:profile.avatar,updated_at:new Date().toISOString()}}, {returnDocument:'after',writeConcern:{w:'majority',wtimeoutMS:8000}}).catch(error=>{
    if (isStorageQuota(error) && existing?.google_id===profile.googleId && existing.email===profile.email) return existing;
    throw error;
  });
  if (!updated || updated.google_id !== profile.googleId) throw new Error('MONGO_USER_UNAVAILABLE');
  return updated;
}
export async function mongoUserById(id:number, getDb = database): Promise<User | null> {
  if (!Number.isSafeInteger(id) || id<=1_000_000_000) return null;
  return (await getDb()).collection<MongoUser>('auth_users').findOne({id});
}
export async function createMongoSession(user:User, getDb = database) {
  const refreshToken=randomBytes(64).toString('hex');
  const expiresAt=new Date(Date.now()+30*86400000);
  await (await getDb()).collection<MongoSession>('auth_sessions').insertOne({_id:digest(refreshToken),userId:user.id,expiresAt},{writeConcern:{w:'majority',wtimeoutMS:8000}});
  return {accessToken:generateAccessToken({userId:user.id,email:user.email,googleId:user.google_id}),refreshToken};
}
/** Opaque refresh token is not rotated, is stored only as a hash and expires after 30 days. */
export async function refreshMongoSession(token:string, getDb = database) {
  if (!validToken(token)) return null;
  const db=await getDb();
  const session=await db.collection<MongoSession>('auth_sessions').findOne({_id:digest(token),expiresAt:{$gt:new Date()}});
  if (!session) return null;
  const user=await mongoUserById(session.userId,async()=>db);
  if (!user) return null;
  return {accessToken:generateAccessToken({userId:user.id,email:user.email,googleId:user.google_id}),refreshToken:token};
}
export async function deleteMongoSession(token:string, getDb = database):Promise<void> {
  if (validToken(token)) await (await getDb()).collection<MongoSession>('auth_sessions').deleteOne({_id:digest(token)},{writeConcern:{w:'majority',wtimeoutMS:8000}});
}
