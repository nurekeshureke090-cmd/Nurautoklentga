import { MongoClient } from 'mongodb';

type SavedBackup = { owner:string; backupId:string; createdAt:Date; data:string };
let connection:Promise<MongoClient>|undefined;
let indexReady:Promise<unknown>|undefined;
export async function sharedDatabase() {
  const uri=process.env.MONGODB_URI?.trim(), dbName=process.env.MONGODB_DB?.trim() || 'nurauto';
  if(!uri || !/^mongodb(?:\+srv)?:\/\//.test(uri) || !/^[A-Za-z0-9_-]{1,50}$/.test(dbName)) throw new Error('MONGO_NOT_CONFIGURED');
  if(!connection) {
    const client=new MongoClient(uri,{maxPoolSize:5,serverSelectionTimeoutMS:8000});
    connection=client.connect().catch(async e=>{connection=undefined;await client.close().catch(()=>{});throw e;});
  }
  const client=await connection;
  return client.db(dbName);
}
export async function backupCollection() {
  const collection=(await sharedDatabase()).collection<SavedBackup>('cloud_backups');
  if(!indexReady) indexReady=collection.createIndex({owner:1,createdAt:-1,backupId:-1}).catch(e=>{indexReady=undefined;throw e;});
  await indexReady;return collection;
}
