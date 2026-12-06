import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';

/** Stable verified identity; the shared guest token can never own cloud data. */
export function cloudOwner(authorization:string|null):string {
  const secret=process.env.JWT_SECRET;
  const token=authorization?.match(/^Bearer ([A-Za-z0-9._-]{1,8192})$/)?.[1];
  if(!secret || secret.length<32 || !token) throw new Error('AUTH_REQUIRED');
  try {
    const payload=jwt.verify(token,secret,{algorithms:['HS256']});
    if(typeof payload!=='object' || typeof payload.exp!=='number' || typeof payload.googleId!=='string' || !/^\d{6,50}$/.test(payload.googleId)) throw new Error();
    return createHmac('sha256', encryptionKey()).update(`owner:${payload.googleId}`).digest('hex');
  } catch(e) { if(e instanceof Error && e.message==='CLOUD_KEY_REQUIRED') throw e; throw new Error('AUTH_REQUIRED'); }
}
function encryptionKey():Buffer {
  const secret=process.env.CLOUD_BACKUP_SECRET;
  if(!secret || secret.length<32) throw new Error('CLOUD_KEY_REQUIRED');
  return createHash('sha256').update('nurauto-cloud-backup-v1:').update(secret).digest();
}
/** Encrypt whole backup including connection keys; bind ciphertext to the owner. */
export function sealCloudData(owner:string, plaintext:string):string {
  const iv=randomBytes(12), cipher=createCipheriv('aes-256-gcm',encryptionKey(),iv);
  cipher.setAAD(Buffer.from(`nurauto-backup-v1:${owner}`));
  const bytes=Buffer.concat([cipher.update(plaintext,'utf8'),cipher.final()]);
  return ['v1',iv.toString('base64'),cipher.getAuthTag().toString('base64'),bytes.toString('base64')].join(':');
}
export function openCloudData(owner:string, sealed:string):string {
  const [version,iv,tag,body,...rest]=sealed.split(':');
  if(version!=='v1' || !iv || !tag || !body || rest.length) throw new Error('INVALID_BACKUP');
  const cipher=createDecipheriv('aes-256-gcm',encryptionKey(),Buffer.from(iv,'base64'));
  cipher.setAAD(Buffer.from(`nurauto-backup-v1:${owner}`));cipher.setAuthTag(Buffer.from(tag,'base64'));
  return Buffer.concat([cipher.update(Buffer.from(body,'base64')),cipher.final()]).toString('utf8');
}
