/** IndexedDB media records: keep each write bounded while preserving atomicity and legacy reads. */
const CHUNK_SIZE = 128 * 1024;
type ChunkManifest = { id: string; studioChunkVersion: 1; chunks: string[] };
type Chunk = { id: string; text: string };
function isManifest(value: unknown): value is ChunkManifest {
  return !!value && typeof value === 'object' && (value as ChunkManifest).studioChunkVersion === 1 && Array.isArray((value as ChunkManifest).chunks);
}
export function writeStudioRecord<T extends {id:string}>(store: IDBObjectStore, value: T, previous?: unknown): void {
  const json = JSON.stringify(value);
  if (json.length <= CHUNK_SIZE) store.put(value);
  else {
    const chunks: string[] = [];
    const prefix = '__nurauto_chunk__' + value.id + ':';
    for (let i = 0; i < json.length; i += CHUNK_SIZE) {
      const id = prefix + chunks.length;
      chunks.push(id);
      store.put({id,text:json.slice(i,i+CHUNK_SIZE)} satisfies Chunk);
    }
    store.put({id:value.id,studioChunkVersion:1,chunks} satisfies ChunkManifest);
    if (isManifest(previous)) for (const id of previous.chunks.slice(chunks.length)) store.delete(id);
    return;
  }
  if (isManifest(previous)) for (const id of previous.chunks) store.delete(id);
}
export async function readStudioRecord<T>(store: IDBObjectStore, id: string): Promise<T|null> {
  const request = <U>(key: string) => new Promise<U|undefined>((resolve,reject)=>{
    const req=store.get(key); req.onsuccess=()=>resolve(req.result as U|undefined);req.onerror=()=>reject(req.error);
  });
  const value = await request<T|ChunkManifest>(id);
  if (value === undefined) return null;
  if (!isManifest(value)) return value as T;
  const chunks = await Promise.all(value.chunks.map(key=>request<Chunk>(key)));
  if (chunks.some(chunk=>!chunk || typeof chunk.text !== 'string')) throw new Error('Saqlangan media bo‘lagi topilmadi.');
  return JSON.parse(chunks.map(chunk=>chunk!.text).join('')) as T;
}
