import {channels,rank,type Entry} from '../../lib/pov-survival/trends';
export const dynamic='force-dynamic';
async function recent([channel,id]:typeof channels[number]):Promise<Entry[]>{
 try{
  const response=await fetch('https://www.youtube.com/feeds/videos.xml?channel_id='+id,{cache:'no-store',signal:AbortSignal.timeout(5500)});
  if(!response.ok)return [];
  const feed=await response.text();
  return feed.split('<entry>').slice(1,16).flatMap(entry=>{
   const title=entry.match(/<title>([^<]+)<\/title>/)?.[1]||'';
   const views=Number(entry.match(/<media:statistics[^>]*views="(\d+)"/)?.[1]);
   const age=(Date.now()-Date.parse(entry.match(/<published>([^<]+)/)?.[1]||''))/86400000;
   return title&&Number.isFinite(views)&&age>=0&&age<=120&&!/#shorts/i.test(title)?[{channel,title,age,views}]:[];
  });
 }catch{return [];}
}
export async function GET(){
 const entries=(await Promise.all(channels.map(recent))).flat();
 return Response.json({ranking:rank(entries),sources:Array.from(new Set(entries.map(e=>e.channel))),count:entries.length},{headers:{'Cache-Control':'private, no-store'}});
}
