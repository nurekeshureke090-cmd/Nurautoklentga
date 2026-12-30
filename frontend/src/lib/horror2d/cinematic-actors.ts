/** Original articulated cel-animation rig. Every DNA keeps its own identity, with continuous joints. */
import type {CharacterDNA, Emotion, ShotActor, HorrorAction} from './types';
import type {Ctx} from './draw';
const PI=Math.PI,TAU=2*PI;
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
type XY=[number,number];
function shade(hex:string,k:number){const n=parseInt(hex.replace('#',''),16);return '#'+[n>>16&255,n>>8&255,n&255].map(v=>Math.round(Math.max(0,Math.min(255,k>=0?v+(255-v)*k:v*(1+k)))).toString(16).padStart(2,'0')).join('');}
function path(c:Ctx,points:XY[],f:string,edge='#15212a',w=2){c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fillStyle=f;c.fill();c.strokeStyle=edge;c.lineWidth=w;c.lineJoin='round';c.stroke();}
function curve(c:Ctx,pts:XY[],color:string,w=2){c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.strokeStyle=color;c.lineWidth=w;c.lineJoin='round';c.lineCap='round';c.stroke();}
function ellipse(c:Ctx,x:number,y:number,rx:number,ry:number,f:string){c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);c.fillStyle=f;c.fill();}
function gradient(c:Ctx,x0:number,y0:number,x1:number,y1:number,base:string){const g=c.createLinearGradient(x0,y0,x1,y1);g.addColorStop(0,base);g.addColorStop(.65,base);g.addColorStop(.651,shade(base,-.18));g.addColorStop(1,shade(base,-.18));return g;}
function segment(c:Ctx,a:XY,b:XY,w0:number,w1:number,color:string,crease=true){const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy)||1,nx=dy/d,ny=-dx/d;const p:XY[]=[[a[0]+nx*w0,a[1]+ny*w0],[b[0]+nx*w1,b[1]+ny*w1],[b[0]-nx*w1,b[1]-ny*w1],[a[0]-nx*w0,a[1]-ny*w0]];c.beginPath();p.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fillStyle=gradient(c,a[0]-nx*w0,a[1]-ny*w0,a[0]+nx*w0,a[1]+ny*w0,color);c.fill();c.strokeStyle='#14202a';c.lineWidth=2.2;c.stroke();if(crease)curve(c,[[lerp(a[0],b[0],.25)+nx*w0*.36,lerp(a[1],b[1],.25)+ny*w0*.36],[lerp(a[0],b[0],.83)+nx*w1*.5,lerp(a[1],b[1],.83)+ny*w1*.5]],shade(color,.15),1.2);}
function joint(a:XY,angle:number,len:number):XY{return[a[0]+Math.sin(angle)*len,a[1]+Math.cos(angle)*len];}
function hand(c:Ctx,x:number,y:number,angle:number,skin:string){c.save();c.translate(x,y);c.rotate(-angle);path(c,[[-9,-4],[8,-5],[12,8],[10,20],[6,24],[1,18],[-3,23],[-8,18],[-10,9],[-15,4],[-13,-2]],skin,'#29323a',1.7);curve(c,[[2,5],[3,17]],shade(skin,-.3),1.1);c.restore();}
function shoe(c:Ctx,x:number,y:number,cl:string){path(c,[[x-13,y-12],[x+12,y-14],[x+25,y-6],[x+39,y+2],[x+37,y+9],[x-16,y+9],[x-17,y+1]],cl);curve(c,[[x-14,y+5],[x+34,y+5]],'#788084',1.5);}
function hair(c:Ctx,d:CharacterDNA,back:boolean){const long=['long_loose','bob_cut','braid','hooded_saree','bun'].includes(d.hairStyle);const base=d.hair;if(back){if(long){c.beginPath();c.moveTo(-52,-25);c.bezierCurveTo(-63,-89,32,-94,57,-36);c.lineTo(57,long&&d.hairStyle!=='bob_cut'?72:45);c.quadraticCurveTo(12,57,-56,52);c.closePath();c.fillStyle=gradient(c,-55,-40,50,30,base);c.fill();}return;}
 if(d.hairStyle==='balding_elder'){path(c,[[-51,-15],[-48,-40],[-34,-47],[-37,-6],[-49,14]],base);return;}
 c.beginPath();c.moveTo(-51,-5);c.bezierCurveTo(-62,-70,-28,-87,12,-76);c.bezierCurveTo(55,-76,64,-45,46,-17);c.quadraticCurveTo(38,-49,17,-47);c.quadraticCurveTo(-12,-37,-32,-5);c.lineTo(-40,8);c.closePath();c.fillStyle=gradient(c,-48,-65,45,-5,base);c.fill();c.strokeStyle='#17212a';c.lineWidth=2;c.stroke();
 for(let i=0;i<7;i++){c.beginPath();c.moveTo(-38+i*10,-46-i%2*5);c.quadraticCurveTo(-13+i*8,-79,31+i*2,-43);c.strokeStyle=shade(base,.18);c.lineWidth=1.3;c.stroke();}
 if(d.hairStyle==='cap_worker'||d.hairStyle==='turban'){c.beginPath();c.ellipse(1,-56,56,27,0,PI,TAU);c.lineTo(56,-45);c.lineTo(-55,-45);c.closePath();c.fillStyle=d.accentColor;c.fill();curve(c,[[-50,-47],[60,-45],[76,-36]],shade(d.accentColor,-.35),5);}
}
function face(c:Ctx,d:CharacterDNA,em:Emotion,t:number,blink:boolean,mouth:number,turn=0){
 const skin=d.skin,rx=d.faceShape==='round'?53:d.faceShape==='long'?43:47,ry=d.faceShape==='long'?66:59;
 c.save();c.translate(turn*4,0);hair(c,d,true);
 ellipse(c,-rx+2,2,10,16,shade(skin,-.1));curve(c,[[-rx-2,-4],[-rx+4,2],[-rx+1,8]],shade(skin,-.27),1.5);
 c.beginPath();c.moveTo(-rx,-18);c.bezierCurveTo(-rx-5,-83,rx-6,-82,rx+4,-23);c.quadraticCurveTo(rx+8,18,rx*.55,36);c.quadraticCurveTo(9,ry,-15,ry-2);c.quadraticCurveTo(-rx*.8,40,-rx,-18);c.closePath();c.fillStyle=gradient(c,-rx,-22,rx,35,skin);c.fill();c.strokeStyle='#27323c';c.lineWidth=2;c.stroke();
 c.save();c.clip();ellipse(c,-22,19,20,9,shade(skin,-.07));path(c,[[22,-18],[41,2],[35,33],[12,48],[26,20]],shade(skin,-.16),shade(skin,-.16),.1);c.restore();
 const worried=em==='scared'||em==='worried'||em==='sad',angry=em==='angry'||em==='sinister'||em==='possessed',wide=em==='scared'?1.18:1;
 for(const [ex,ew] of [[-12,18],[28,13]] as XY[]){
  const y=-9,eh=6.3*wide,dy=worried?-3:angry?2:0;
  c.beginPath();c.moveTo(ex-ew/2,y);c.quadraticCurveTo(ex,y-eh*1.5,ex+ew/2,y+1);c.quadraticCurveTo(ex,y+eh,ex-ew/2,y);c.closePath();c.fillStyle='#e4e0d5';if(!blink)c.fill();c.strokeStyle='#30333b';c.lineWidth=1.6;c.stroke();
  if(!blink){ellipse(c,ex+2,y,3.6,4.7,em==='possessed'?'#802829':'#5b5a53');ellipse(c,ex+2,y,2,3.3,'#162128');ellipse(c,ex+1,y-1.5,1.2,1.2,'#e3e6df');}else curve(c,[[ex-ew/2,y],[ex,y+1],[ex+ew/2,y]],'#242c33',2);
  c.beginPath();c.moveTo(ex-ew*.6,y-13-dy);c.quadraticCurveTo(ex,y-17+dy,ex+ew*.6,y-12+dy);c.strokeStyle=d.hair;c.lineWidth=2.7;c.stroke();
 }
 curve(c,[[14,-4],[19,12],[23,16],[12,19]],shade(skin,-.36),1.8);curve(c,[[13,21],[22,20]],shade(skin,-.2),1.2);
 const my=33,sm=worried?-3:em==='smile'?3:0;
 if(mouth>.09){ellipse(c,12,my+2,9+mouth*2,2+mouth*6,'#34232a');curve(c,[[6,my],[18,my]],'#e4d5c9',1.3);}else{c.beginPath();c.moveTo(3,my+sm);c.quadraticCurveTo(12,my-sm,24,my+sm);c.strokeStyle=shade(skin,-.47);c.lineWidth=2;c.stroke();}
 if(d.beard!=='none'){for(let i=0;i<17;i++){const x=-30+i*4,y=30+14*Math.sin(i/17*PI);curve(c,[[x,y],[x+1,y+4]],shade(d.hair,.2),1.4);}}
 if(d.glasses!=='none'){for(const ex of [-12,28]){c.strokeStyle='#273339';c.lineWidth=2;c.strokeRect(ex-14,-20,27,22);}curve(c,[[2,-12],[14,-12]],'#273339',2);}
 hair(c,d,false);c.restore();
}
function torso(c:Ctx,d:CharacterDNA,y:number,h:number,b:number,lean:number,t:number){const x=lean,cl=d.outfitColor;const p:XY[]=[[-42*b,y+14],[-25*b,y],[-13,y-4],[15,y-4],[40*b,y+12],[48*b,y+46],[33*b+x,y+h*.68],[42*b+x,y+h],[-40*b+x,y+h],[-33*b+x,y+h*.68],[-47*b,y+50]];
 c.beginPath();p.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fillStyle=gradient(c,-44*b,y,50*b,y+70,cl);c.fill();c.strokeStyle='#1c2730';c.lineWidth=2.4;c.stroke();
 path(c,[[-18,y],[-3,y+28],[-24,y+21]],shade(cl,.18));path(c,[[16,y],[-2,y+28],[24,y+21]],shade(cl,.1));curve(c,[[-2,y+29],[x+2,y+h-3]],shade(cl,-.28),2);
 for(let i=0;i<4;i++)ellipse(c,1+x*i/4,y+43+i*30,1.8,2,shade(cl,.28));path(c,[[12,y+54],[31*b,y+52],[30*b,y+75],[13,y+76]],shade(cl,-.09),shade(cl,-.25),1.2);
 for(const l of [-1,1]){curve(c,[[l*32*b,y+48],[l*21*b+x,y+84],[l*37*b+x,y+110]],shade(cl,-.25),1.4);curve(c,[[l*25*b+x,y+h-30],[l*35*b+x,y+h-10]],shade(cl,.1),1.1);}
 if(['saree','shawl','salwar','hooded_saree'].includes(d.outfit)){path(c,[[-34,y+3],[-6,y],[28+x,y+h],[-5+x,y+h]],d.accentColor,shade(d.accentColor,-.3),1);}
}
type RigOpts={x:number;groundY:number;scale:number;actor:ShotActor;action:HorrorAction;phase:number;t:number;mouth:number;blink:boolean};
export function drawCinematicActor(c:Ctx,d:CharacterDNA,o:RigOpts){
 const {actor:a,action,t}=o;const moving=a.posture==='walking',run=action==='run',sit=a.posture==='sitting',b={slim:.87,average:1,broad:1.12,stout:1.19}[d.bodyBuild],k=o.scale*d.heightScale;
 const wave=t*(run?12:7),bob=moving?Math.abs(Math.sin(wave))*10:Math.sin(t*2.2)*1.4,lean=run?18:moving?4:a.posture==='leaning'?13:0,hip=sit?-132:-244,top=hip-182;
 c.save();c.translate(o.x,o.groundY);c.scale(a.facing==='left'?-k:k,k);ellipse(c,5,1,77*b,13,'#10151a66');c.translate(0,-bob);
 const pants=shade(d.outfitColor,-.5);
 for(const side of [1,-1]){
  const q=wave+(side===1?PI:0),stride=moving?Math.sin(q)*(run?.8:.45):side*.035,h:XY=[side*19*b,hip];
  const knee=sit?joint(h,1.49,112):joint(h,stride,119);
  const ankle=sit?joint(knee,.06,114):joint(knee,stride-Math.max(0,Math.cos(q))*(moving?(run?.95:.43):0),120);
  const col=side===1?shade(pants,-.13):pants;segment(c,h,knee,17*b,13,col);segment(c,knee,ankle,13,9,col);shoe(c,ankle[0],ankle[1],shade(pants,-.35));
 }
 const arms:XY[]=[[-43*b,top+24],[43*b,top+24]];
 const arm=(side:number)=>{
  const s=arms[side===1?1:0]!,q=wave+(side===1?PI:0);let up=moving?Math.sin(q)*(run?.8:.37):side*.05,fore=up*.65+.12;
  if(side===1){if(action==='phone'){up=.55;fore=2.63;}else if(action==='knock'||action==='door_open'||action==='door_close'||action==='light'||action==='read'){up=.6+.72*o.phase;fore=1.36+.27*Math.sin(o.phase*PI);}else if(action==='speak'){up=.32+o.mouth*.3;fore=.8+o.mouth*.7;}else if(a.emotion==='scared'&&!moving){up=.8;fore=2.15;}}
  if(sit){up=1;fore=1.45;}
  const el=joint(s,up,91),wr=joint(el,fore,88),cl=side===-1?shade(d.outfitColor,-.2):d.outfitColor;segment(c,s,el,13.5,11.8,cl);segment(c,el,wr,11.5,8,cl);hand(c,wr[0],wr[1],fore,d.skin);
  if(side===1&&(action==='phone'||action==='light'||action==='read')){c.save();c.translate(wr[0]+7,wr[1]+9);c.rotate(-.5);if(action==='phone'){path(c,[[-9,-27],[13,-27],[13,17],[-9,17]],'#1a2530');path(c,[[-6,-23],[10,-23],[10,9],[-6,9]],'#83b8c3','#19252d',.8);}else if(action==='light'){path(c,[[-7,-13],[9,-13],[17,-3],[9,8],[-7,8]],'#3e4247');ellipse(c,14,-3,5,7,'#dfca8b');}else{path(c,[[-20,-20],[22,-14],[18,17],[-23,12]],'#c5bfa6');curve(c,[[-12,-10],[14,-6]],'#766c5a',1);}c.restore();}
 };
 arm(-1);torso(c,d,top,182,b,lean,t);path(c,[[-13,top-22],[14,top-22],[15,top+11],[-13,top+10]],shade(d.skin,-.13));c.save();c.translate(4+lean*.35,top-59);c.rotate(moving?.04*Math.sin(wave):a.emotion==='worried'?-.06:.015*Math.sin(t*2));face(c,d,a.emotion,t,o.blink,o.mouth);c.restore();arm(1);c.restore();
}
export function drawCinematicPortrait(c:Ctx,d:CharacterDNA,o:{cx:number;cy:number;scale:number;actor:ShotActor;t:number;blink:boolean;mouth:number;back?:boolean}){
 c.save();c.translate(o.cx,o.cy);c.scale(o.actor.facing==='left'?-o.scale:o.scale,o.scale);
 torso(c,d,64,205,1.15,0,o.t);path(c,[[-15,43],[17,43],[18,86],[-15,84]],shade(d.skin,-.13));
 if(o.back){hair(c,d,true);c.beginPath();c.ellipse(0,-4,53,66,0,0,TAU);c.fillStyle=gradient(c,-45,-30,50,20,d.hair);c.fill();hair(c,d,false);}else face(c,d,o.actor.emotion,o.t,o.blink,o.mouth);
 c.restore();
}
