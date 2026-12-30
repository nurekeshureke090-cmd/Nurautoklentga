import type { HorrorTextAI } from '../horror2d/text-ai';

export const LOCATIONS = ['street','roof','apartment','warehouse','forest','snowfield','tunnel','river','desert','train','shelter','cliff'] as const;
export const ACTIONS = ['observe','walk','run','carry','inspect','reach','crouch','climb','rest','signal'] as const;
export const ANGLES = ['wide','medium','close','pov','insert','map'] as const;
export const WEATHER = ['clear','rain','snow','dust','night','fog'] as const;
export type Location = typeof LOCATIONS[number]; export type Action = typeof ACTIONS[number]; export type Angle = typeof ANGLES[number]; export type Weather = typeof WEATHER[number];
export type Beat = { location:Location; action:Action; angle:Angle; weather:Weather; prop:string; text:string };
export type Chapter = { title:string; elapsed:string; beats:Beat[]; continuity:string };
export type Story = { topic:string; minutes:number; outline:string[]; chapters:Chapter[]; model?:string };
export type Shot = Beat & { start:number; end:number; chapter:string; elapsed:string; index:number };
export const PRESETS = ['What if daylight disappeared for 72 hours every week?', 'You wake up in a city where gravity reverses at sunset.', 'What if the oceans retreated beyond the horizon for a year?', 'You are stranded in a mountain town cut off by permanent fog.'];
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
export function planShots(story:Story, duration?:number):Shot[]{
  const all=story.chapters.flatMap(c=>c.beats.map(b=>({...b,chapter:c.title,elapsed:c.elapsed})));
  const total=all.reduce((n,b)=>n+words(b.text),0);
  let t=0;
  return all.map((b,index)=>{const end=t+(duration??total/2.25)*words(b.text)/Math.max(1,total);const shot={...b,start:t,end,index};t=end;return shot;});
}
export async function generateSurvival(ai:HorrorTextAI, initial:Story, onSave:(s:Story)=>void, status:(s:string)=>void, signal:AbortSignal):Promise<Story>{
  let story={...initial}; const count=chapterCount(story.minutes);const target=Math.round(story.minutes*135/count);
  const premise=JSON.stringify(story.topic);
  if(story.outline.length!==count){
    status('Planning survival arc…');
    const response=await ai.json<{outline:string[]}>(`Create a fictional original English second-person survival documentary outline for premise ${premise}. Exactly ${count} chapters for ${story.minutes} minutes. First chapter immediate sensory hook and impossible rule. Then escalating tangible resource costs, plausible cause/effect, changed geography, one emotionally consequential choice, final earned payoff. Track elapsed time, inventory, injuries, allies, geography and unresolved questions. No real-world hazardous instructions, no copying any channel, no intro/CTA. Each chapter one distinct event with discovery and setback; varied locations and actions. JSON only {"outline":["chapter event..."]}.`,2200,signal);
    if(!Array.isArray(response.outline)||response.outline.length!==count||response.outline.some(x=>!clean(x)))throw Error('Outline incomplete; try again.');
    story={...story,outline:response.outline};onSave(story);
  }
  for(let i=story.chapters.length;i<count;i++){
    if(signal.aborted)throw new DOMException('Cancelled','AbortError');
    status('Writing chapter '+(i+1)+'/'+count+'…');
    const prev=story.chapters.slice(-2).map(x=>({continuity:x.continuity,end:x.beats.at(-1)?.text}));
    const prompt=`Write chapter ${i+1}/${count} of an original fictional English POV survival documentary. Premise: ${premise}. Outline: ${JSON.stringify(story.outline)}. Previous continuity: ${JSON.stringify(prev)}. This chapter target ${target} narration words (do not summarize). You are addressing "you", present tense, not generic how-to; sensory concrete objects, realistic consequences in this fictional world, choices with costs, human stakes, show don't tell. Start in action; no recap, repetitive rhetorical openings, filler, real-world dangerous instructions, or CTA. End with a causal turn or earned resolution in final chapter. Each beat 12–28 words, one visually filmable action or event. Change angles and locations only when the story justifies it. Choose location from ${LOCATIONS.join(', ')}, action from ${ACTIONS.join(', ')}, angle from ${ANGLES.join(', ')}, weather from ${WEATHER.join(', ')}. Prop is a short concrete object shown if appropriate. A map is for a journey, insert for an object, POV for direct observation. Keep character consistent. Output raw valid JSON only: {"title":"short chapter","elapsed":"Day 1 / Week 2 etc","continuity":"state of inventory, injury, relationships, location, unresolved stakes at end","beats":[{"location":"street","action":"walk","angle":"wide","weather":"night","prop":"flashlight","text":"spoken narration..."}]}. No markdown.`;
    const ch=validateChapter(await ai.json<unknown>(prompt,4200,signal),target);
    story={...story,chapters:[...story.chapters,ch]};onSave(story);
  }
  status('Story complete.');return story;
}
export const DEMO:Story={topic:PRESETS[0]!,minutes:1,outline:[],chapters:[{title:'The first blackout',elapsed:'HOUR 01',continuity:'You have a radio, an empty bottle and a map.',beats:[
{location:'street',action:'observe',angle:'wide',weather:'night',prop:'streetlight',text:'At noon, the streetlights switch on. You look up, expecting a cloud, but the sun is gone. Every window is suddenly a mirror.'},
{location:'apartment',action:'inspect',angle:'medium',weather:'night',prop:'radio',text:'Inside your apartment, a battery radio clicks twice. A voice says the darkness will last three days. The transmission dies before you can ask why.'},
{location:'warehouse',action:'reach',angle:'insert',weather:'night',prop:'water bottle',text:'You reach for the last bottle on the warehouse shelf. Someone has emptied it. You put it in your bag anyway.'},
{location:'roof',action:'signal',angle:'wide',weather:'fog',prop:'flashlight',text:'On the roof, distant windows flash in patterns. You answer with your flashlight. One light moves, slowly, toward the bridge.'},
{location:'street',action:'walk',angle:'map',weather:'night',prop:'map',text:'You mark a route away from the dark station. The bridge is your only way across. Every minute changes what is still open.'},
{location:'tunnel',action:'crouch',angle:'pov',weather:'fog',prop:'lantern',text:'Under the bridge, the echo of footsteps stops when yours do. You lower your lamp. In the silence, you hear someone whisper your name.'},
{location:'river',action:'carry',angle:'medium',weather:'rain',prop:'backpack',text:'You step out beneath the bridge with the pack held high. Rain begins. Across the river, a single light blinks three times.'}
]}]};
