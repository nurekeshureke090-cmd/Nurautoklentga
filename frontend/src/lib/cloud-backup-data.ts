/** Text-only cloud backup. Binary media is deliberately excluded at every depth. */
export type CloudSnapshot = { version:1; settings: Record<string, unknown>; projects: Array<Record<string, unknown>>; works: Array<Record<string, unknown>> };
const blockedKeys = new Set(['__proto__','prototype','constructor','imageDataUrl','imageUrl','thumbnailImageSource','image','media','audioParts','voiceover','audioUrl','audioChunks','resultUrl','src','file','blob']);
const settingsKeys = new Set(['language','theme','workingFolder','licenseKey','apiKeys','voices','characters','musicFileName','musicEnabled','subscribeReminder']);
const topKeys = new Set(['version','settings','projects','works']);

function clean(value:unknown, depth=0):unknown {
  if (depth > 20) throw new Error('Ma’lumot tuzilishi juda chuqur.');
  if (value === null || typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string') {
    if (/^\s*(?:data:|blob:)/i.test(value) || value.length > 200_000) return null;
    return value;
  }
  if (Array.isArray(value)) { if(value.length > 5000) throw new Error('Ro‘yxat juda katta.'); return value.map(v=>clean(v,depth+1)); }
  if (typeof value !== 'object' || !value) return null;
  const out:Record<string,unknown> = Object.create(null) as Record<string,unknown>;
  const entries=Object.entries(value);
  if (entries.length>500) throw new Error('Ma’lumot juda katta.');
  for(const [key,item] of entries) {
    if(blockedKeys.has(key) || /(?:base64|dataurl|binary|imageurl|audiourl|videourl)$/i.test(key)) continue;
    out[key]=clean(item,depth+1);
  }
  return out;
}

export function sanitizeCloudSnapshot(value:unknown):CloudSnapshot {
  if (!value || typeof value!=='object' || Array.isArray(value)) throw new Error('Nusxa formati noto‘g‘ri.');
  const raw=value as Record<string,unknown>;
  if(Object.keys(raw).some(k=>!topKeys.has(k)) || raw.version!==1 || !raw.settings || typeof raw.settings!=='object' || Array.isArray(raw.settings) || !Array.isArray(raw.projects) || !Array.isArray(raw.works) || raw.projects.length>500 || raw.works.length>500) throw new Error('Nusxa formati noto‘g‘ri.');
  const settings=Object.fromEntries(Object.entries(raw.settings as Record<string,unknown>).filter(([k])=>settingsKeys.has(k)));
  const objects=(array:unknown[])=>array.map(v=>{if(!v || typeof v!=='object' || Array.isArray(v) || typeof (v as Record<string,unknown>).id!=='string') throw new Error('Ish ID noto‘g‘ri.'); return clean(v) as Record<string,unknown>;});
  return {version:1,settings:clean(settings) as Record<string,unknown>,projects:objects(raw.projects),works:objects(raw.works)};
}
