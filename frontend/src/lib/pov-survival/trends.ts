export const channels=[
 ['Your Other Life','UCZw9yuzRJV5itMb60or5bcg'],
 ['2Q','UCzAW4tZpSw2978aNGFEJf1A'],
 ['Bunker Chronicles','UCLgzJGpLOVvUB4DCvbUWQEw']
] as const;
export const themes={
 flood:{match:/\brain|flood|ocean|water rises|tide|tsunami|underwater|deluge/i,setting:'rain, rising water, rooftop signals, river crossings',ideas:[
 'The ocean rises one floor every night. You have 30 days to move a hospital to the rooftops.',
 'It rains for 100 days. Your floating neighborhood has one bridge left and a school stranded across it.',
 'For a year, the tide comes in but never goes out. You run the last rooftop ferry.']},
 ice:{match:/ice age|freez|snow|frozen|winter|cold|blizzard|−\d+°|-\d+°/i,setting:'snow, frozen river, snowfield, shelter and battery gauges',ideas:[
 'The river freezes solid in a single night. You have 48 hours to deliver power to the valley.',
 'You spend 90 days in a snowbound observatory. Someone is clearing a path toward you each night.',
 'A second winter starts in July. You have one greenhouse and 60 families at the gate.']},
 heat:{match:/heat|drought|desert|hotter|stopped raining|\d+°[CF]|sun burns/i,setting:'dust, desert, shade, dwindling water and heat gauges',ideas:[
 'For 30 days the pavement melts at sunrise. You must move a town through the desert by night.',
 'The last reservoir dries up. You have seven nights to reach a well that moves with the dunes.',
 'The sun stays up for a year. You run a market that travels in the shadow of a cliff.']},
 shelter:{match:/bunker|underground|shelter|zombie|nuclear|outbreak|quarantine/i,setting:'sealed shelter, underground tunnel, hatch, radio and supply countdown',ideas:[
 'You sealed a shelter for 100 days. On day 12 the radio starts counting one extra resident.',
 'You run a bunker beneath an empty city. Every night someone returns a missing supply crate.',
 'Thirty days underground. The second shelter answers every message exactly one day early.']},
 dark:{match:/blackout|power|electric|darkness|lights go out|no sun|without light/i,setting:'night, rooftop signals, flashlight, radio, battery and street',ideas:[
 'The grid fails for a year. You have one charged battery and two towns waiting for a signal.',
 'Every night the blackout lasts an hour longer. You carry the final message across a silent city.',
 'A city loses power for 90 days. Your rooftop lantern becomes its only working address.']}
};
export type Theme=keyof typeof themes;
export function classify(text:string):Theme|undefined{
 const exact=(Object.keys(themes) as Theme[]).find(k=>themes[k].ideas.includes(text));if(exact)return exact;
 if(/\b(stopped raining|drought|without rain)\b/i.test(text))return 'heat';
 return (Object.keys(themes) as Theme[]).find(k=>themes[k].match.test(text.replace(/\btrains?\b/gi,'')));
}
export type Entry={channel:string,title:string,views:number,age:number};
export function rank(entries:Entry[]){
 const totals=new Map<Theme,number>();
 for(const e of entries){
  const theme=classify(e.title);if(!theme)continue;
  const score=Math.log2(2+e.views/Math.max(1,e.age))/(1+e.age/45);
  totals.set(theme,(totals.get(theme)||0)+score);
 }
 return Array.from(totals).sort((a,b)=>b[1]-a[1]).map(([key])=>key);
}
// Rounded public channel-page figures and approximate ages at capture, never labeled live.
export const sample:Entry[]=[
 ['Your Other Life','constant rain',2000000,30],['Your Other Life','bunker',1000000,30],
 ['Your Other Life','-100°C',673000,30],['Your Other Life','200°F',415000,30],
 ['Your Other Life','power outage',129000,21],['Your Other Life','ice age',34000,3],
 ['2Q','continuous rain',1600000,28],['2Q','zombie outbreak',121000,5],
 ['2Q','nuclear winter',74000,7]
].map(([channel,title,views,age])=>({channel:String(channel),title:String(title),views:Number(views),age:Number(age)}));
