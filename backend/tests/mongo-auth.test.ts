import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {upsertGoogleUser,createMongoSession,refreshMongoSession,deleteMongoSession,mongoUserById} from '../src/modules/auth/mongo-auth.js';
import {verifyAccessToken} from '../src/modules/auth/jwt.js';

function fakeDb() {
  const users=new Map<string,any>(), sessions=new Map<string,any>(); let counter=0;
  const collections:any = {
    auth_users:{
      findOne:async(filter:any)=>filter._id ? users.get(filter._id) ?? null : [...users.values()].find(u=>u.id===filter.id) ?? null,
      insertOne:async(doc:any)=>{users.set(doc._id,{...doc});return {acknowledged:true};},
      findOneAndUpdate:async(filter:any,update:any)=>{const user=users.get(filter._id);if(!user)return null;Object.assign(user,update.$set);return {...user};},
    },
    auth_counters:{findOneAndUpdate:async()=>({value:++counter})},
    auth_sessions:{
      insertOne:async(doc:any)=>{sessions.set(doc._id,{...doc});return {acknowledged:true};},
      findOne:async(filter:any)=>{const session=sessions.get(filter._id);return session && session.expiresAt>filter.expiresAt.$gt?{...session}:null;},
      deleteOne:async(filter:any)=>{sessions.delete(filter._id);return {acknowledged:true};},
    },
  };
  return {db:{collection:(name:string)=>collections[name]} as any,users,sessions};
}

test('Mongo login gives users separate stable identities and stores only hashed expiring sessions',async()=>{
  const {db,users,sessions}=fakeDb(), get=async()=>db;
  const alice=await upsertGoogleUser({googleId:'12345678901234567890',email:'alice@example.test',name:'Alice',avatar:null},get);
  const bob=await upsertGoogleUser({googleId:'98765432109876543210',email:'bob@example.test',name:'Bob',avatar:null},get);
  assert.notEqual(alice.id,bob.id);assert.equal((await mongoUserById(alice.id,get))?.google_id,alice.google_id);
  const aliceAgain=await upsertGoogleUser({googleId:alice.google_id,email:alice.email,name:'Alice Updated',avatar:null},get);
  assert.equal(aliceAgain.id,alice.id);assert.equal(aliceAgain.name,'Alice Updated');assert.equal(users.size,2);
  const tokens=await createMongoSession(alice,get);const hash=createHash('sha256').update(tokens.refreshToken).digest('hex');
  assert.equal(sessions.has(hash),true);assert.equal(sessions.has(tokens.refreshToken),false);
  assert.equal(verifyAccessToken(tokens.accessToken)?.googleId,alice.google_id);
  assert.equal(verifyAccessToken((await refreshMongoSession(tokens.refreshToken,get))!.accessToken)?.userId,alice.id);
  assert.equal(await refreshMongoSession('bad',get),null);
  sessions.get(hash).expiresAt=new Date(0);assert.equal(await refreshMongoSession(tokens.refreshToken,get),null);
  sessions.get(hash).expiresAt=new Date(Date.now()+10000);
  await deleteMongoSession(tokens.refreshToken,get);assert.equal(await refreshMongoSession(tokens.refreshToken,get),null);
  await assert.rejects(()=>upsertGoogleUser({googleId:'guest-user',email:'g@example.test',name:'Guest',avatar:null},get),/INVALID_GOOGLE_PROFILE/);
});
