import {classify,themes,type Theme} from './trends';
import type { HorrorTextAI } from '../horror2d/text-ai';

export const LOCATIONS = ['street','roof','apartment','warehouse','forest','snowfield','tunnel','river','desert','train','shelter','cliff'] as const;
export const ACTIONS = ['observe','walk','run','carry','inspect','reach','crouch','climb','rest','signal'] as const;
export const ANGLES = ['wide','medium','close','pov','insert','map'] as const;
export const WEATHER = ['clear','rain','snow','dust','night','fog'] as const;
export type Location = typeof LOCATIONS[number]; export type Action = typeof ACTIONS[number]; export type Angle = typeof ANGLES[number]; export type Weather = typeof WEATHER[number];
export type Beat = { set?:string; cast?:string; location:Location; action:Action; angle:Angle; weather:Weather; prop:string; text:string };
export type Chapter = { title:string; elapsed:string; beats:Beat[]; continuity:string };
export type Story = { topic:string; minutes:number; outline:string[]; chapters:Chapter[]; model?:string };
export type Shot = Beat & { gesture?:Gesture;scene?:string; start:number; end:number; chapter:string; elapsed:string; theme?:Theme; progress:number; room?:string; index:number };
export const PRESETS = ['You drive the last generator train to a city without power.', 'What if daylight disappeared for 72 hours every week?', 'You wake up in a city where gravity reverses at sunset.', 'What if the oceans retreated beyond the horizon for a year?', 'You are stranded in a mountain town cut off by permanent fog.'];
export const words = (text:string) => text.trim().split(/\s+/).filter(Boolean).length;
const clean = (x:unknown) => typeof x==='string'?x.trim():'';
const member = <T extends string>(x:unknown,values:readonly T[],fallback:T):T => values.includes(x as T)?x as T:fallback;
export function validateChapter(raw:unknown, target:number):Chapter {
  if (!raw || typeof raw!=='object') throw Error('AI returned an invalid chapter.');
  const a=raw as Partial<Chapter>;
  const beats=(Array.isArray(a.beats)?a.beats:[]).flatMap((b):Beat[]=>{
    if(!b||typeof b!=='object'||words(clean(b.text))<6)return [];
    return [{location:member(b.location,LOCATIONS,'street'),action:member(b.action,ACTIONS,'observe'),angle:member(b.angle,ANGLES,'medium'),weather:member(b.weather,WEATHER,'clear'),prop:clean(b.prop).slice(0,45),text:clean(b.text)}];
  });
  const count=beats.reduce((n,b)=>n+words(b.text),0);
  if(beats.length<3||count<target*.65||count>target*1.5||!clean(a.continuity))throw Error('Chapter length or continuity is incomplete ('+count+' words; target '+target+'). Resume to retry this chapter.');
  return {title:clean(a.title)||'Next chapter',elapsed:clean(a.elapsed)||'Later',beats,continuity:clean(a.continuity).slice(0,1800)};
}
export function chapterCount(minutes:number){return Math.max(2,Math.ceil(minutes/2.5));}
export function narration(story:Story){return story.chapters.flatMap(c=>c.beats.map(b=>b.text)).join('\n\n');}
function phrases(text:string){
  const tokens=text.trim().split(/\s+/).filter(Boolean), parts:string[]=[];
  while(tokens.length){
    let n=tokens.length;
    if(n>7){
      n=Math.min(7,n-3);
      for(let j=4;j<=Math.min(8,tokens.length-3);j++){
        if(/[.!?,;:]$/.test(tokens[j-1]!)||/^(?:but|and|then|if|when|before|until|as)$/i.test(tokens[j]!)){n=j;break;}
      }
    }
    parts.push(tokens.splice(0,n).join(' '));
  }
  return parts;
}
export type Timing={text:string;start:number;end:number};
type Gesture = 'brush'|'lift'|'call'|'write'|'drink'|'tap'|'point'|'talk'|'listen'|'turn'|'wave'|'hold'|'none';
function direct(b:Beat, s:Shot, previous?:Shot):Shot {
 const sentence=b.text.toLowerCase(), phrase=s.text.toLowerCase();
 const local=[...sentence.matchAll(/[^.!?]+[.!?]?/g)].map(m=>m[0]).find(v=>v.includes(phrase.trim()))||phrase;
 const cues:[RegExp,Gesture][]=[
  [/brush(?:ing)? (?:your |my )?teeth|toothbrush/,'brush'],[/raise (?:one |your )?hand|wave[sd]?\b/,'wave'],
  [/\b(taps?|knock(?:ing|s)?)\b/,'tap'],[/\b(write|writes|writing|draws?|scribble|pencil|sign your)\b/,'write'],
  [/\b(drink|sip|swallow)s?\b/,'drink'],[/\bpoints? (at|to|toward|out)|pointing/,'point'],
  [/\b(turns? (the |a )?(wheel|dial|handle|key)|twist|unlock)/,'turn'],
  [/\b(telephone|phone|receiver|handset)\b/,'call'],[/\b(lifts?|raise|pick up|pulls?)\b/,'lift'],
  [/\b(says?|replies|tell|asks?|whispers?|shouts?|answer)\b/,'talk'],
  [/\b(listen|hear|hears|listening)\b/,'listen'],[/\b(holds?|carry|carrying|grips?)\b/,'hold']
 ];
 const match=(v:string)=>cues.find(([r])=>r.test(v))?.[1];
 const gesture=match(phrase)||match(local)||'none';
 const old=/old man|elderly|grandfather/.test(local);
 const cast=old?'Elder':b.cast||local.match(/\b(Mara|Daniel|Len|Kit|Ellis)\b/i)?.[0]?.replace(/^./,a=>a.toUpperCase())||'';
 const scene=/\b(bicycle|bike|pedals?)\b/.test(local)?'cycle':
 /\b(bus|truck|ambulance|van)\b/.test(local)&&!/(driver|ticket)/.test(local)?'transit':
 gesture==='brush'||/foam|toothbrush|washbasin|bathroom/.test(local)?'wash':
 /bakery|baker.s shop|loaves|bread shop/.test(local)||old&&previous?.scene==='bakery'?'bakery':
 /east (entrance|shelter)|west (entrance|shelter)|two shelters|other bunker|beneath the hill|underground map/.test(local)?'section':
 /radio|speaker|broadcast|microphone/.test(local)&&s.location==='shelter'?'booth':
 /telephone|receiver|handset|phone/.test(local)&&s.location==='shelter'?'line':
 /\b(stairs|staircase|corridor|passage|ladder)\b/.test(local)?'passage':'';
 const prop=gesture==='call'?'phone':gesture==='drink'?'cup':gesture==='write'?'note':gesture==='brush'?'':s.prop;
 const moving=/\b(run(?:ning)?|runs|rush(?:es)?|dash|sprint)\b/.test(phrase)?'run':/\b(walks?|walking|steps? (into|over|forward|back)|cross(?:es)?|follow)\b/.test(phrase)?'walk':undefined;
 const action=moving||(['walk','run'].includes(b.action)&&!moving?'observe':s.action);
 let angle=s.angle;
 if(gesture!=='none'&&gesture!=='listen'&&gesture!=='talk'&&angle!=='map')
   angle=previous?.angle==='medium'?'wide':'medium';
 if(gesture==='call'&&/rings?|click|cradle|put it back/.test(phrase))angle='insert';
 if(old)angle='medium';
 if(scene==='cycle'||scene==='transit')angle='wide';
 if(gesture==='talk'&&angle==='pov')angle='close';
 return {...s,cast,gesture,scene,prop,action,angle};
}

export function planShots(story:Story, duration?:number,timings?:Timing[]):Shot[]{
  const shots:Shot[]=[],theme=classify(story.topic);
  let cursor=0;
  for(const chapter of story.chapters)for(const b of chapter.beats){
    phrases(b.text).forEach((text,i)=>{
      const index=shots.length;
      const detail=(b.prop+' '+b.text).toLowerCase();
      const room=b.set??(/telephone|operator|socket|crystal/.test(detail)?'exchange':/kitchen|meal|bread|dinner/.test(detail)?'mess':/diary|roster|notebook|map|ledger/.test(detail)?'desk':/window|reflection/.test(detail)?'glass':/cot\b|cots|mattress|sleep|bunk beds?|blanket/.test(detail)?'bunks':
        /water|supply|ration|food|storage|canister|tank|bottle/.test(detail)?'stores':
        /vent|fan\b|filter|air duct|oxygen|shaft|pressure/.test(detail)?'air':
        /radio|monitor|speaker|voice|terminal|signal|count|screen|console|logbook|receiver|transmi|static|roster|clipboard|microphone/.test(detail)?'comms':/hatch|door|lock|entrance/.test(detail)?'hatch':shots.at(-1)?.room||'hatch');
      const item=['crystal','phone','photo','cup','boot','rat'].includes(b.prop)?b.prop:/speaker|frequency|transmi|receiver|radio|static|tuning/.test(detail)?'radio':
        /roster|clipboard|logbook|ledger/.test(detail)?'note':
        /pressure|oxygen|gauge/.test(detail)?'gauge':b.prop;

      const object=/phone|photo|cup|boot|rat|crystal|radio|light|lamp|torch|bottle|water|map|note|pack|bag|engine|generator|battery|gauge|lever|wheel|lantern|key|clock/i.test(item);
      const preferred:Angle=i===0?(b.angle==='map'&&theme==='shelter'&&!/route|path|map|corridor/.test(detail)?'insert':b.angle):
        /generator|engine/i.test(text)&&object?'insert':
        /\b(route|map|detour)\b/i.test(text)?'map':
        /\b(hear|feel|whisper|breath|eyes|voice)\b/i.test(text)?'close':
        /\b(look|reach|open|see|pull|turn)\b/i.test(text)?'pov':
        /\b(horizon|valley|across|distant|bridge)\b/i.test(text)?'wide':
        object&&i===1&&b.prop!=='map'?'insert':'medium';
      const choices:Angle[]=['wide','pov','close','medium'];
      const valid=(a:Angle)=>a!==shots.at(-1)?.angle&&(a!=='insert'||object);
      const angle=valid(preferred)&&(!i||preferred==='insert'||preferred!==shots.at(-2)?.angle)?preferred:
        choices.slice(index%4).concat(choices).find(a=>valid(a)&&a!==shots.at(-2)?.angle&&!(a==='wide'&&b.location==='train'&&b.action==='inspect'))!;
      const action:Action=/\b(run|sprint|dash)\b/i.test(text)?'run':/\b(grab|reach|pull)\b/i.test(text)?'reach':/\b(walk|step|cross)\b/i.test(text)?'walk':b.action;
      const start=cursor;cursor+=words(text);
      shots.push(direct(b,{...b,theme,room,prop:item,progress:0,action,angle,text,start,end:cursor,index,chapter:chapter.title,elapsed:chapter.elapsed},shots.at(-1)));
    });
  }
  const seconds=duration??cursor/2.25;
  const spans=timings?.filter(x=>words(x.text)>0);
  let timed=0;
  const marks=spans?.map(x=>{timed+=words(x.text);return {...x,limit:timed};});
  const stamp=(n:number)=>{
    if(n===0)return 0;
    if(n===cursor)return seconds;
    if(!marks?.length||!timed)return seconds*n/cursor;
    const pos=n*timed/cursor;
    const span=marks.find(m=>m.limit>=pos)??marks[marks.length-1]!;
    return span.end-(span.end-span.start)*(span.limit-pos)/words(span.text);
  };
  return shots.map(s=>({...s,progress:s.start/cursor,start:stamp(s.start),end:stamp(s.end)}));
}
export async function generateSurvival(ai:HorrorTextAI, initial:Story, onSave:(s:Story)=>void, status:(s:string)=>void, signal:AbortSignal):Promise<Story>{
  let story={...initial}; const count=chapterCount(story.minutes);const target=Math.round(story.minutes*135/count);
  const premise=JSON.stringify(story.topic);
  const genre=classify(story.topic);
  const direction=genre?'Visual anchors: '+themes[genre].setting+'. Show concrete changes in the environment and supplies from chapter to chapter.':'Use the specific setting and hazards of this premise.';

  if(story.outline.length!==count){
    status('Planning survival arc…');
    const response=await ai.json<{outline:string[]}>(`Create a fictional original English second-person survival documentary outline for premise ${premise}. Exactly ${count} chapters for ${story.minutes} minutes. First chapter immediate sensory hook and impossible rule. Then escalating tangible resource costs, plausible cause/effect, changed geography, one emotionally consequential choice, final earned payoff. Track elapsed time, inventory, injuries, allies, geography and unresolved questions. No real-world hazardous instructions, no copying any channel, no intro/CTA. Keep each outline item under 28 words. Each chapter one distinct event with discovery and setback; varied locations and actions. JSON only {"outline":["chapter event..."]}.`,3500,signal);
    if(!Array.isArray(response.outline)||response.outline.length!==count||response.outline.some(x=>!clean(x)))throw Error('Outline incomplete; try again.');
    story={...story,outline:response.outline};onSave(story);
  }
  for(let i=story.chapters.length;i<count;i++){
    if(signal.aborted)throw new DOMException('Cancelled','AbortError');
    status('Writing chapter '+(i+1)+'/'+count+'…');
    const prev=story.chapters.slice(-2).map(x=>({continuity:x.continuity,end:x.beats.at(-1)?.text}));
    const prompt=`Write chapter ${i+1}/${count} of an original fictional English POV survival documentary. Premise: ${premise}. ${direction} Use at least three story-driven compositions per chapter, one establishing view then a consequence, a physical reaction and an object detail. Never add a railway unless the story takes place on one. Outline: ${JSON.stringify(story.outline)}. Previous continuity: ${JSON.stringify(prev)}. This chapter target ${target} narration words (do not summarize). You are addressing "you", present tense, not generic how-to; sensory concrete objects, realistic consequences in this fictional world, choices with costs, human stakes, show don't tell. Start in action; no recap, repetitive rhetorical openings, filler, real-world dangerous instructions, or CTA. End with a causal turn or earned resolution in final chapter. Write 12–15 beats. Each beat 21–28 words, one visually filmable action or event. Change angles and locations only when the story justifies it. Choose location from ${LOCATIONS.join(', ')}, action from ${ACTIONS.join(', ')}, angle from ${ANGLES.join(', ')}, weather from ${WEATHER.join(', ')}. Use train for rail sequences (wide exterior, POV cab, insert generator, close driver). Vary framing with each change of action. Prefer visible props when relevant: radio, bottle, flashlight, map, backpack, battery, key, clock, gauge or engine. Show cause and effect with a specific verb and a visible object in the same sentence. Name the actor when speakers change. Use concrete physical gestures such as turning a dial, lifting a bottle, pointing, writing, listening or waving. Avoid repeated room descriptions. A map is for a journey, insert for an object, POV for direct observation. Keep character consistent. Output raw valid JSON only: {"title":"short chapter","elapsed":"Day 1 / Week 2 etc","continuity":"state of inventory, injury, relationships, location, unresolved stakes at end","beats":[{"location":"street","action":"walk","angle":"wide","weather":"night","prop":"flashlight","text":"spoken narration..."}]}. No markdown.`;
    const ch=validateChapter(await ai.json<unknown>(prompt,3600,signal),target);
    story={...story,chapters:[...story.chapters,ch]};onSave(story);
  }
  status('Story complete.');return story;
}
export const BLACKOUT:Story={topic:PRESETS[1]!,minutes:1,outline:[],chapters:[{title:'The first blackout',elapsed:'HOUR 01',continuity:'You have a radio, an empty bottle and a map.',beats:[
{location:'street',action:'observe',angle:'wide',weather:'night',prop:'streetlight',text:'At noon, the streetlights switch on. You look up, expecting a cloud, but the sun is gone. Every window is suddenly a mirror.'},
{location:'apartment',action:'inspect',angle:'medium',weather:'night',prop:'radio',text:'Inside your apartment, a battery radio clicks twice. A voice says the darkness will last three days. The transmission dies before you can ask why.'},
{location:'warehouse',action:'reach',angle:'insert',weather:'night',prop:'water bottle',text:'You reach for the last bottle on the warehouse shelf. Someone has emptied it. You put it in your bag anyway.'},
{location:'roof',action:'signal',angle:'wide',weather:'fog',prop:'flashlight',text:'On the roof, distant windows flash in patterns. You answer with your flashlight. One light moves, slowly, toward the bridge.'},
{location:'street',action:'walk',angle:'map',weather:'night',prop:'map',text:'You mark a route away from the dark station. The bridge is your only way across. Every minute changes what is still open.'},
{location:'tunnel',action:'crouch',angle:'pov',weather:'fog',prop:'lantern',text:'Under the bridge, the echo of footsteps stops when yours do. You lower your lamp. In the silence, you hear someone whisper your name.'},
{location:'river',action:'carry',angle:'medium',weather:'rain',prop:'backpack',text:'You step out beneath the bridge with the pack held high. Rain begins. Across the river, a single light blinks three times.'}
]}]};

export const DEMO:Story={topic:PRESETS[0]!,minutes:1,outline:[],chapters:[
 {title:'The last generator',elapsed:'17:42',continuity:'The battery is nearly flat.',beats:[
 {location:'train',action:'observe',angle:'wide',weather:'snow',prop:'generator',text:'Thirty thousand people are waiting for your train. Your generator has six minutes left.'},
 {location:'train',action:'reach',angle:'pov',weather:'snow',prop:'gauge',text:'You pull the brake. The needle keeps falling.'},
 {location:'train',action:'inspect',angle:'medium',weather:'snow',prop:'radio',text:'A girl whispers over the radio. Can you see my building?'},
 {location:'street',action:'observe',angle:'wide',weather:'night',prop:'flashlight',text:'Every window in the city is dark. Then a tiny light flashes twice.'},
 {location:'train',action:'inspect',angle:'close',weather:'snow',prop:'map',text:'You recognize the signal. Your sister taught you that code.'}
 ]},
 {title:'A different destination',elapsed:'17:46',continuity:'The train supplies the hospital.',beats:[
 {location:'train',action:'observe',angle:'map',weather:'snow',prop:'map',text:'The station is nine minutes away. The hospital siding is closer. It runs beneath her window.'},
 {location:'train',action:'reach',angle:'pov',weather:'snow',prop:'generator',text:'You throw the switch. The generator shudders beneath your feet. The wheels grip the track again.'},
 {location:'train',action:'observe',angle:'wide',weather:'snow',prop:'radio',text:'The train clears the viaduct. You hear a dozen voices counting down together.'},
 {location:'warehouse',action:'carry',angle:'medium',weather:'night',prop:'battery',text:'You lift the battery into place. For a terrible second nothing happens.'},
 {location:'roof',action:'signal',angle:'wide',weather:'night',prop:'flashlight',text:'A row of windows lights up. Two short flashes follow. You answer with your own light.'}
 ]}]};

export function previewIdea(topic:string):Story{
 const theme=classify(topic)??'dark';
 const scenes:Record<Theme,[Location,Weather,string,string,Location,string]>={
 flood:['roof','rain','map','You mark the last dry crossing. The water climbs past the old street signs.','river','A signal flashes from the other bank. You still have time for one crossing.'],
 ice:['snowfield','snow','battery','Your battery is losing charge. The tracks disappear under fresh snow.','shelter','A yellow light flickers through the storm. Someone is awake inside.'],
 heat:['desert','dust','water bottle','You lift the last bottle. A thin line of shade creeps across the sand.','cliff','You follow the shadow to the ridge. Footprints lead down the other side.'],
 shelter:['shelter','night','radio','You turn the radio dial. A second voice reads out your inventory.','tunnel','The door opens from the far side. Somebody knows the way in.'],
 dark:['street','night','battery','You check the charge. There is enough for one transmission.','roof','A light blinks twice across the rooftops. You answer before it goes dark.']
 };
 const [location,weather,prop,detail,second,end]=scenes[theme];
 return {topic,minutes:1,outline:[],chapters:[{title:'Concept preview',elapsed:'DAY 01',continuity:'Preview',beats:[
 {location,weather,prop,angle:'wide',action:'walk',text:topic},
 {location,weather,prop,angle:prop==='map'?'map':'insert',action:'inspect',text:detail},
 {location:second,weather,prop:'flashlight',angle:'wide',action:'signal',text:end}
 ]}]};
}

// Each blank-line separated paragraph is a scene. A leading [label] is silent.
export function fromScript(topic:string,minutes:number,script:string):Story{
 const theme=classify(topic);
 const sections=script.trim().split(/\n\s*\n+/).filter(x=>x.trim());
 const chapters=sections.map((part,i)=>{
  const label=part.match(/^\[([^\]]+)\]/)?.[1]||'Part '+(i+1);
  const lines=part.replace(/^\[[^\]]+\]/,'').trim().split(/(?<=[.!?])\s+|\n+/).filter(x=>x.trim());
  let set='comms',cast='';
  const beats=lines.map((text,j):Beat=>{
    const l=text.toLowerCase();
    const outside=/\b(road|bicycle|bakery steps|library roof|outdoors|sky|school bus|fountain|running up|summer afternoon|daylight|horizon|outside the shelter)\b/.test(l);
    const staging:[RegExp,string][]=[
      [/exchange|socket|crystal|glass cabinet|copper|operator|telephone|receiver|room zero|fire station|cable/,'exchange'],
      [/bread|bowl|breakfast|dinner|meal|sandwich|potato|kitchen|spoon|cup|cake|flour|rolls|eaten/,'mess'],
      [/water|pantry|bottle|cupboard|shelf|orange|tank|ration|rack/,'stores'],
      [/\bcots?\b|sleep|blanket|bed|bunk|dream|wake/,'bunks'],
      [/radio|speaker|microphone|taps|count|voice|signal|listen|calls|answer/,'comms'],
      [/vent|air filter|fan|oxygen|whistl|breath/,'air'],
      [/door|wheel|hatch|wall|concrete|steel|entrance|lock/,'hatch'],
      [/glass|other side|reflection|photograph|window|daniel|sight/,'glass'],
      [/paper|register|map|list|name|book|pencil|draw|record|desk|schedule/,'desk']
    ];
    const cue=staging.find(([pattern])=>pattern.test(l));
    if(cue)set=cue[1];
    if(outside)set='village';
    cast=/\bmara\b|baker |apron/.test(l)?'Mara':/\blen\b|bus driver/.test(l)?'Len':/brother|\bkit\b|slipper/.test(l)?'Kit':/daniel|green coat/.test(l)?'Daniel':/ellis|operator/.test(l)?'Ellis':/people|everybody|everyone|nine cups/.test(l)?'group':'';
    const location:Location=theme==='shelter'&&set==='village'?'street':/tunnel|ladder|corridor|passage|shaft/.test(l)?'tunnel':/warehouse|store room/.test(l)?'warehouse':/sky|outdoors|sunrise|horizon|outside the shelter/.test(l)?'cliff':theme==='shelter'?'shelter':/train|railway/.test(l)?'train':/roof/.test(l)?'roof':/forest/.test(l)?'forest':theme==='ice'?'snowfield':theme==='heat'?'desert':theme==='flood'?'river':'street';
    const prop=/telephone|receiver|phone/.test(l)?'phone':/photo/.test(l)?'photo':/boots|slipper/.test(l)?'boot':/cup|bowl|taps against a glass/.test(l)&&!l.includes('cupboard')?'cup':/captain|grey rat/.test(l)?'rat':/shard|crystal|blue stone/.test(l)?'crystal':/radio|speaker|microphone|signal|broadcast|static/.test(l)?'radio':/meter|gauge|pressure|oxygen/.test(l)?'gauge':/water|bottle/.test(l)?'bottle':/battery|power cell/.test(l)?'battery':/clock|watch|minute|timer/.test(l)?'clock':/paper|list|pencil|name|roster|note|book|ledger/.test(l)?'note':/light|lamp|torch/.test(l)?'lamp':/map|route/.test(l)?'map':'';
    const action:Action=/sprint|\brun\b|rush/.test(l)?'run':/climb/.test(l)?'climb':/walk|cross|step|follow/.test(l)?'walk':/crawl|kneel/.test(l)?'crouch':/reach|press|turn |lift/.test(l)?'reach':prop?'inspect':'observe';
    const angle:Angle=j===0?'wide':prop==='map'?'map':prop&&j%3!==0?'insert':/feel|eyes|face|hear|voice/.test(l)?'close':/see|open|look|reach/.test(l)?'pov':(['wide','medium','pov','close','medium'] as const)[(j+i)%5]!;
    return {text,prop,location,action,angle,...(theme==='shelter'?{set:location==='tunnel'?'hatch':set,cast}:{}),weather:location==='street'?'clear':theme==='ice'?'snow':theme==='flood'?'rain':theme==='heat'?'dust':location==='cliff'?'clear':'night'};
  });
  return {title:label,elapsed:label,beats,continuity:'Author script'};
 }).filter(x=>x.beats.length);
 if(!chapters.length||words(script)<30)throw Error('Paste at least 30 words of narration.');
 return {topic,minutes,chapters,outline:chapters.map(ch=>ch.title),model:'author-script'};
}
