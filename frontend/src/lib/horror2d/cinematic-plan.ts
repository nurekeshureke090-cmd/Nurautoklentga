import type { CharacterDNA, DirectedScene, Emotion, HorrorAction, HorrorLocation, Pose, Posture, Prop, Shot, ShotActor } from './types';

type Beat = {text:string;start:number;end:number;part:number};
type Matcher<T> = readonly [T, RegExp];
const LOCATIONS: Matcher<HorrorLocation>[] = [
 ['vehicle', /\b(car interior|inside (?:the|my|his|her|a) car|driver'?s seat|behind the wheel|dashboard|steering wheel|back seat|backseat|drove|driving|taksi|mashina ichida)\b/i],
 ['train', /\b(train carriage|inside the train|train compartment|aboard the train|on the train|poyezd ichida)\b/i],
 ['station', /\b(station|platform|railway|train tracks|bekat|vokzal)\b/i],
 ['basement', /\b(basement|cellar|underground room|yerto[‘']la)\b/i],
 ['attic', /\b(attic|loft|chordoq)\b/i],
 ['stairs', /\b(staircase|stairs|stairwell|steps upstairs|zina)\b/i],
 ['hallway', /\b(hallway|corridor|passageway|landing|yo[‘']lak)\b/i],
 ['hospital', /\b(hospital|clinic|ward|operating room|kasalxona)\b/i],
 ['school', /\b(classroom|school|lecture hall|maktab|sinf)\b/i],
 ['shop', /\b(shop|store|supermarket|gas station|convenience store|do[‘']kon)\b/i],
 ['office', /\b(office|security booth|control room|guard room|reception|workstation|idora)\b/i],
 ['cabin', /\b(cabin|hut|shed|wooden lodge|kulba)\b/i],
 ['bedroom', /\b(bedroom|bed|pillow|mattress|yotoqxona)\b/i],
 ['kitchen', /\b(kitchen|stove|sink|oshxona)\b/i],
 ['living_room', /\b(living room|sitting room|dining room|lounge|apartment|sofa|mehmonxona)\b/i],
 ['courtyard', /\b(courtyard|yard|garden|porch|hovli)\b/i],
 ['cemetery', /\b(cemetery|graveyard|graves|tombstone|qabriston)\b/i],
 ['lake', /\b(lake|riverbank|shore|dock|pier|ko[‘']l)\b/i],
 ['forest', /\b(forest|woods|woodland|trees|trail|pine forest|o[‘']rmon)\b/i],
 ['street', /\b(street|alley|sidewalk|parking lot|town square|ko[‘']cha)\b/i],
 ['road', /\b(road|highway|roadside|motorway|yo[‘']l)\b/i],
];
const ACTIONS: Matcher<HorrorAction>[] = [
 ['door_close', /\b((?:shut|closed|slammed|locked) (?:the |a )?door|door (?:shut|closed|slammed)|eshik.*yop)\b/i],
 ['door_open', /\b((?:opened|pushed|pulled|unlocked|ajar|opening) (?:the |a )?door|door (?:opened|swung|creaked open)|eshik.*och)\b/i],
 ['knock', /\b(knock(?:ed|ing|s)?|tap(?:ped|ping)? on the door|taqillat)\b/i],
 ['radio', /\b(radio|intercom|speaker|walkie.talkie|broadcast)\b/i],
 ['phone', /\b(phone|mobile|text message|called|incoming call|phone rang|ringing|telephone|telefon)\b/i],
 ['drive', /\b(drove|driving|steering|accelerated|braked|engine started|car moved)\b/i],
 ['blackout', /\b(lights? (?:went out|died|turned off)|power (?:failed|went out)|blackout)\b/i],
 ['reveal', /\b((?:shadow|figure|silhouette|ghost) (?:appeared|emerged|stood)|appeared behind)\b/i],
 ['light', /\b(flashlight|torch|light flickered|lights? went out|switched (?:on|off)|lamp|lantern|chiroq)\b/i],
 ['window', /\b(window|curtain|glass pane|oyna)\b/i],
 ['clock', /\b(clock|watch hands|midnight|soat)\b/i],
 ['read', /\b(read|letter|note|journal|clipboard|book|diary|paper|maktub)\b/i],
 ['hide', /\b(hid|hide|hiding|crouched|ducked|under the bed|yashirin)\b/i],
 ['run', /\b(ran|running|rushed|sprinted|fled|yugur)\b/i],
 ['walk', /\b(walked|walking|walk|stepped|approached|entered|followed|climbed|descended|went|yurdi)\b/i],
 ['sit', /\b(sat|sitting|seated|o[‘']tirdi)\b/i],
 ['sleep', /\b(slept|sleep|lay down|woke|woken|uyqu)\b/i],
 ['reveal', /\b(appeared|emerged|stood behind|silhouette|strange figure|shadow|vanished|ghost|arvoh)\b/i],
 ['speak', /\b(said|asked|replied|whispered|answered|told|shouted|dedi)\b/i],
];
const find=<T,>(list:Matcher<T>[],s:string)=>list.find(([,re])=>re.test(s))?.[0];
const outdoor=new Set<HorrorLocation>(['forest','road','street','courtyard','cemetery','lake']);
// Resolve a physical location rather than a place merely being mentioned in dialogue.
function physicalLocation(text:string,action:HorrorAction):HorrorLocation|undefined{
 if(action==='drive')return 'vehicle';
 if(/\b(?:call from|transmission from|message from|looked back at|voice from|station master|station lights? went out)\b/i.test(text)&&! /\b(?:walked|entered|stood|sat|climbed|stepped|ran|parked|returned)\b/i.test(text))return undefined;
 const direct=text.match(/\b(?:into|inside|in|at|through|along|down|outside|within|onto|behind)\s+(?:the|a|an|her|his|their|my|old|dark|small|empty|narrow|lonely|wet|wooden|abandoned|dim|familiar|little|quiet|same|railway|security|station|roadside|back|front|first|second|last|northern|former|new|closed|locked|long|short|warm|cold|distant|dusty|nearby|rural|childhood|original|covered|deserted|steep|wet|cramped|faded|wide|endless|large|tiny|upper|lower|near|far|rear|main|broken|red|blue|stone|metal|mountain|pine|night|train|darkened|lighted|lit|unlit|tall|bright|weathered|hidden)\s+([^,.!?;]{2,65})/i);
 const anchored=direct&&find(LOCATIONS,direct[0]);
 if(anchored)return anchored;
 if(/\b(?:said|told|asked|described|remembered|promised|explained|believed|imagined|mentioned|heard|radio|phone|photograph|letter)\b/i.test(text)&& ! /\b(?:walked|entered|stood|sat|climbed|stepped|ran|parked|returned|arrived|drove|opened)\b/i.test(text))return undefined;
 const matches=LOCATIONS.flatMap(([location,re])=>{const m=re.exec(text);return m?[{location,index:m.index}]:[];}).sort((a,b)=>a.index-b.index);
 return matches[0]?.location;
}
const detailActions=new Set<HorrorAction>(['door_open','door_close','knock','phone','radio','light','window','clock','read','drive']);
const movement=new Set<HorrorAction>(['walk','run']);
const personFear=/\b(afraid|scared|terrified|fear|trembl\w*|shiver\w*|panic\w*|scream\w*|horrified)\b/i;
const visibleGhost=/\b(ghost|spirit|apparition|figure|silhouette|shadow|arvoh)\b/i;
const bound=(x:number,a:number,b:number)=>Math.min(b,Math.max(a,x));
function named(text:string,c:CharacterDNA){return !!c.name&&new RegExp('(?<![\\p{L}])'+c.name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?![\\p{L}])','iu').test(text);}
function subjectPose(action:HorrorAction,scared:boolean):{pose:Pose;prop:Prop;posture:Posture}{
  if(action==='phone')return {pose:'holding_phone',prop:'phone',posture:'standing'};
  if(action==='light')return {pose:'holding_diya',prop:'lantern',posture:'standing'};
  if(action==='door_open'||action==='door_close'||action==='knock'||action==='read')return {pose:'pointing',prop:'none',posture:'leaning'};
  if(action==='speak')return {pose:'talking',prop:'none',posture:'standing'};
  if(action==='sit'||action==='sleep'||action==='drive')return {pose:'idle',prop:'none',posture:'sitting'};
  if(movement.has(action))return {pose:'idle',prop:'none',posture:'walking'};
  if(action==='hide')return {pose:'scared_hands',prop:'none',posture:'sitting'};
  return {pose:scared?'scared_hands':'idle',prop:'none',posture:'standing'};
}
export function directHorrorBeats(beats:Beat[],cast:CharacterDNA[],seed:string|number):Shot[]{
 const shots:Shot[]=[];let location:HorrorLocation='living_room',weather:DirectedScene['weather']='clear',night=true,sceneId=0;
 const hero=cast.find(c=>c.role==='hero')??cast.find(c=>c.role!=='ghost');
 let active=hero, present:CharacterDNA[]=hero?[hero]:[];
 let lastX=1100;let facing:DirectedScene['facing']='right';
 const variant=String(seed).split('').reduce((n,c)=>n+c.charCodeAt(0),0)%2;
 for(const [index,b] of beats.entries()){
  if(!(b.end>b.start))continue;
  const immediate=b.text.split(/\b(?:toward|towards|in the direction of)\b/i)[0]??b.text;
  // A distant place mentioned on a screen, radio, or during a look-back is not a physical cut.
  const action=find(ACTIONS,b.text)??'observe';
  const newLocation=physicalLocation(immediate,action);
  const changed=!!newLocation&&newLocation!==location;
  if(changed){location=newLocation!;sceneId++;lastX=variant?1640:1060;facing=variant?'left':'right';present=active?[active]:[];}
  if(/\b(rain stopped|snow stopped|clear sky|sun came out)\b/i.test(b.text))weather='clear';
  else if(/\b(snow|snowing|snowfall|blizzard|snowy|qor)\b/i.test(b.text))weather='snow';
  else if(/\b(rain|raining|rainfall|storm|downpour|yomg[‘']ir)\b/i.test(b.text))weather='rain';
  else if(/\b(fog|mist|haze|tuman)\b/i.test(b.text))weather='fog';
  if(/\b(morning|daylight|sunrise|afternoon|noon)\b/i.test(b.text))night=false;
  if(/\b(night|midnight|darkness|nightfall|evening)\b/i.test(b.text))night=true;
  const names=cast.filter(c=>named(b.text,c));
  const humans=names.filter(c=>c.role!=='ghost');
  if(humans.length){active=humans[0];present=changed?humans.slice(0,3):[...humans,...present.filter(c=>!humans.includes(c))].slice(0,3);}
  if(/\b(alone|by (?:himself|herself|myself))\b/i.test(b.text))present=active?[active]:[];
  if(!present.length&&active)present=[active];
  const gh=cast.find(c=>c.role==='ghost'&&(named(b.text,c)||visibleGhost.test(b.text)));
  const included=gh?(present.includes(gh)?present:[...present.slice(0,2),gh]):present;
  const scary=personFear.test(b.text)||action==='reveal';
  const len=b.end-b.start;
  // Retain two-to-four seconds for each composition while keeping short beats intact.
  const n=Math.max(1,Math.ceil(len/3.4));
  const delta=movement.has(action)?(action==='run'?620:340)*(facing==='right'?1:-1):0;
  const endX=bound(lastX+delta,650,2150);
  for(let k=0;k<n;k++){
   const start=b.start+len*k/n,end=k===n-1?b.end:b.start+len*(k+1)/n;
   const actionStart=k/n,actionEnd=(k+1)/n;
   let view:DirectedScene['view'];
   if(action==='drive')view='detail';
   else if(detailActions.has(action))view=k===0&&n>1?(changed?'establishing':'medium'):k===n-1?'detail':'medium';
   else if(action==='blackout')view='wide';
   else if(action==='reveal')view=k===0?'over_shoulder':k%2?'close':'pov';
   else if(changed||index===0)view=k===0?'establishing':k%2?'wide':'medium';
   else if(movement.has(action))view=k%2?'medium':'wide';
   else if(action==='sleep')view=k%2?'close':'medium';
   else if(action==='speak')view=k%2?'over_shoulder':'medium';
   else view=scary?'close':(['medium','wide','over_shoulder','close'] as const)[(index+k+variant)%4]!;
   if(!active&&view!=='detail')view='establishing';
   const x0=lastX+(endX-lastX)*actionStart,x1=lastX+(endX-lastX)*actionEnd;
   const actors:ShotActor[]=included.map((c,i)=>{
    const main=c===active;
    const g=c.role==='ghost';
    const pos=main?subjectPose(action,scary):{pose:'idle' as Pose,posture:'standing' as Posture,prop:'none' as Prop};
    const emotion:Emotion=g?'sinister':scary?(main?'scared':'worried'):action==='hide'?'worried':'neutral';
    return {castId:c.id,x:main?x0:bound(x0+(i+1)*(facing==='right'?1:-1)*400,280,2520),facing:main?facing:facing==='right'?'left':'right',...pos,emotion,speaking:main&&!g&&action==='speak',...(main&&delta?{walkToX:x1}:{})};
   });
   const s:DirectedScene={location,sceneId,action,weather,view,subject:active?.id,actionStart,actionEnd,facing,beat:b.text};
   shots.push({start,end,kind:view==='detail'?'insert':view==='close'?'closeup':'room',directed:s,actors,night,
    ...(view==='close'&&active?{closeup:{castId:active.id,emotion:scary?'scared':'worried',speaking:action==='speak'}}:{}),
    ...(action==='door_open'||action==='door_close'||action==='knock'?{insert:{kind:'door' as const}}:action==='phone'?{insert:{kind:'phone' as const}}:{}),
    ...(action==='reveal'?{vfx:['fog'] as Shot['vfx']}:weather==='fog'&&outdoor.has(location)?{vfx:['fog'] as Shot['vfx']}:{}),
   });
  }
  lastX=endX;
  if(lastX>2050)facing='left';else if(lastX<750)facing='right';
 }
 return shots;
}
