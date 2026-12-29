/** Original narration and prepared illustrative images. The browser builds every
 * shot and synthesizes every WAV; no pre-rendered film or competitor footage. */
import {historyScriptFromNarration} from './docu/history-narration';
import {buildFlowResults} from './flow-media-results';
import {scriptSignature} from './synchronized-timeline';
import type {FlowMedia} from './flow-extension';
import type {Script} from '@/types';

export const HISTORY_LONG_TITLE='The Silk Roads — How Eurasia Became Connected';
type Role='archive'|'portrait'|'map'|'polaroid';
type Beat=[Role,string,string];
type Chapter={name:string;beats:Beat[]};
const chapters:Chapter[]=[
 {name:'The threads that linked a continent',beats:[
  ['archive','desert','Across the mountains and deserts of Eurasia, travelers once linked communities separated by thousands of miles.'],
  ['archive','loom','Silk was light, valuable, and beautiful, but the exchanges carried far more than precious cloth.'],
  ['map','desert','From Chang’an through Dunhuang and Kashgar to Samarkand and Bukhara, trade routes formed a web of connections.'],
  ['portrait','guide','The caravan guide was one of many people whose local knowledge made these long journeys possible.'],
  ['archive','samarkand','No single road or single empire created this network; it developed over centuries through countless journeys.'],
 ]},
 {name:'China and the eastern gates',beats:[
  ['archive','china','China was an ancient center of silk production and commerce, and its markets drew traders and goods from far away.'],
  ['portrait','artisan','A skilled silk artisan transformed delicate thread into patterned cloth that could travel well beyond the workshop.'],
  ['archive','loom','The labor of spinning, weaving and dyeing gave textiles their value long before they reached distant markets.'],
  ['map','desert','Chang’an and Dunhuang were important centers along trade routes that connected the Chinese interior with western regions.'],
  ['archive','desert','Travelers crossing arid country had to plan around access to water, supplies, animals and shelter.'],
 ]},
 {name:'The caravan world',beats:[
  ['archive','inn','At caravanserais, sheltered courtyards offered people a place to rest and unload animals after the day’s travel.'],
  ['portrait','guide','Caravan guides knew the changing landscapes and helped merchants find the next settlement or reliable water source.'],
  ['archive','desert','Many traders traveled only one section of the network. Goods often passed through several markets before reaching their final buyers.'],
  ['map','samarkand','Trade routes near Kashgar, Samarkand, Bukhara and Merv connected oasis settlements with broader regional markets.'],
  ['archive','inn','These stopping places became meeting points where travelers could exchange news, languages and knowledge alongside merchandise.'],
 ]},
 {name:'Central Asia, crossroads of exchange',beats:[
  ['archive','samarkand','Central Asian cities served as crossroads for journeys running in several directions, not just east and west.'],
  ['portrait','merchant','Merchants needed bargaining skills, trusted contacts and an understanding of different local currencies and measures.'],
  ['archive','paper','Paper, techniques of making it, and the knowledge recorded on it moved through these interconnected societies.'],
  ['map','samarkand','Samarkand and Bukhara linked trade routes with Merv and Baghdad, important centers farther west.'],
  ['archive','samarkand','The movement of craft traditions helped shape distinctive regional arts, while local makers adapted imported designs.'],
 ]},
 {name:'The Mongol era',beats:[
  ['archive','courier','During the thirteenth century, Mongol conquests reorganized vast areas of Eurasia and brought new political connections.'],
  ['map','desert','Around 1300, the Mongol successor states spanned parts of East Asia, Central Asia and Persia.'],
  ['portrait','messenger','A courier carrying information between distant settlements illustrates how communication depended on people, animals and reliable stops.'],
  ['archive','courier','Even where long-distance travel became easier, the Mongol era was not a time of uninterrupted peace or equal security.'],
  ['archive','loom','Luxury textiles from Asian workshops circulated widely, and patterned silks became prized objects in distant courts and churches.'],
 ]},
 {name:'Beyond the desert',beats:[
  ['archive','harbor','Land caravans were only one part of the story. Ships carried commodities through long-established maritime trading networks.'],
  ['map','harbor','Sailing routes linked ports including Quanzhou, Malacca and Hormuz, although individual voyages followed different paths.'],
  ['portrait','merchant','A merchant in a coastal trading city faced different practical challenges from a caravan traveler in the desert.'],
  ['archive','harbor','Ceramics, spices and textiles could move in large quantities by water, alongside people and new forms of cultural exchange.'],
  ['archive','china','Seaborne and overland networks often supported one another, bringing cargo from inland towns to the busy ports.'],
 ]},
 {name:'A changing network',beats:[
  ['archive','samarkand','In the fifteenth century Samarkand remained a major center of trade under the Timurids.'],
  ['portrait','merchant','Merchants and artisans adapted to shifting political conditions and changing demand, rather than relying on one permanent route.'],
  ['map','harbor','Trade routes linking Baghdad, Constantinople and Venice formed only part of a much wider network of commerce.'],
  ['archive','harbor','In later centuries new ocean routes expanded global connections, but older regional and overland trade did not simply disappear.'],
  ['archive','inn','The story of the Silk Roads is therefore one of continuous adaptation, not a sudden ending.'],
 ]},
 {name:'A legacy still visible',beats:[
  ['archive','paper','A piece of paper, a woven textile or an imported ceramic can reveal connections that written records sometimes overlook.'],
  ['portrait','artisan','Across many generations, craftspeople borrowed, adapted and reinvented techniques that had moved between different cultures.'],
  ['map','desert','The journeys joining Chang’an, Kashgar, Samarkand and Baghdad illustrate a world connected long before modern globalization.'],
  ['archive','samarkand','Those connections were made by ordinary travelers, guides, interpreters, artisans and merchants as well as rulers.'],
  ['archive','desert','The Silk Roads remind us that history is not only the story of borders, but also the movement of people, ideas and objects.'],
 ]},
];

export function historyLongScript():Script{
 const script=historyScriptFromNarration(HISTORY_LONG_TITLE,chapters.map(c=>c.beats.map(b=>b[2]).join(' ')).join('\n\n'));
 script.metadata?.productionTips?.push('Source: Metropolitan Museum of Art, Trade and Travel, https://www.metmuseum.org/pt/learn/educators/curriculum-resources/art-of-the-islamic-world/unit-seven/chapter-one/trade-and-travel');
 script.metadata?.productionTips?.push('Source: Metropolitan Museum of Art, Interwoven Globe, https://www.metmuseum.org/exhibitions/listings/2013/interwoven-globe');
 script.metadata?.productionTips?.push('Source: UNESCO, History of Civilizations of Central Asia, Vol IV, Towns, handicrafts and trade. Maps are illustrative connections, images are historical reconstructions.');
 return script;
}
export function longChapterName(n:number){return chapters[n-1]?.name;}
async function loadAsset(asset:string):Promise<string>{
 const response=await fetch('/history-film/'+asset+'.jpg',{signal:AbortSignal.timeout(30000)});
 if(!response.ok)throw new Error('Documentary image asset not available: '+asset);
 const blob=await response.blob();
 return new Promise((resolve,reject)=>{const fr=new FileReader();fr.onload=()=>resolve(String(fr.result));fr.onerror=reject;fr.readAsDataURL(blob);});
}
export async function historyLongImages(script:Script){
 if(script.title!==HISTORY_LONG_TITLE || script.structure.length!==chapters.length)throw new Error('Film ssenariysi o‘zgargan; yangi loyiha yarating.');
 const cache=new Map<string,Promise<string>>();
 const prompts=chapters.flatMap((chapter,part)=>chapter.beats.map(([role,asset,beat],shot)=>({
   id:(part+1)+'-'+shot,prompt:'#'+(part*5+shot+1)+' ['+role+'] Historical reconstruction: '+asset+' — '+beat,mode:'image' as const,beatText:beat,asset
 })));
 const media=await Promise.all(prompts.map(async p=>{
   let file=cache.get(p.asset);if(!file){file=loadAsset(p.asset);cache.set(p.asset,file);}
   return {id:p.id,mimeType:'image/jpeg',base64:await file,isVideo:false} satisfies FlowMedia;
 }));
 const flowPrompts=prompts.map(({asset:_asset,...p})=>p);
 const image=buildFlowResults(flowPrompts,new Map(media.map(m=>[m.id,m])),script);
 image.orderVerified=true;image.orderMethod='manual';image.complete=true;image.sourceKind='script';image.scriptSignature=scriptSignature(script);
 return {prompts:flowPrompts,image};
}
