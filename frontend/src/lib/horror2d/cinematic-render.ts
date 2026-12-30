/** Original, procedural 2D scenery and animation. No external footage or copied plates. */
import {drawFullBodyPuppet34,drawCharacterBust,drawVignette,drawIndianBedroom,drawIndianKitchenRoom,drawIndianDiningRoom,drawIndianCourtyard,drawFlickeringDiya,drawNightWindow,drawPendulumClock,drawSwingingLantern,drawArticulatedHand,drawRadialSpotlight,hashString,isBlinking,type Ctx} from './draw';
import type {DirectedScene,HorrorLocation,HorrorProject,Shot,ShotActor} from './types';
import {mouthAt} from './lipsync';
import {FPS} from './types';
import {drawIllustratedLocation,drawIllustratedDetail,artRevision} from './cinematic-art';
import {drawCinematicActor,drawCinematicPortrait} from './cinematic-actors';
const W=2800,H=1080,G=940;
type P=[number,number];
type Project=Pick<HorrorProject,'cast'|'style'|'shots'>;
const clamp=(v:number,a=0,b=1)=>Math.max(a,Math.min(b,v));
const mix=(a:number,b:number,p:number)=>a+(b-a)*p;
const ease=(p:number)=>p*p*(3-2*p);
const rnd=(n:number)=>{const x=Math.sin(n*12.9898+78.233)*43758.5453;return x-Math.floor(x);};
const ext=new Set<HorrorLocation>(['forest','road','street','courtyard','cemetery','lake']);
function rect(c:Ctx,x:number,y:number,w:number,h:number,f:string,stroke?:string,lw=4){c.fillStyle=f;c.fillRect(x,y,w,h);if(stroke){c.strokeStyle=stroke;c.lineWidth=lw;c.strokeRect(x,y,w,h);}}
function poly(c:Ctx,points:P[],fill:string,stroke?:string,lw=4){c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=lw;c.stroke();}}
function line(c:Ctx,p:P[],color:string,w=4){c.beginPath();p.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.strokeStyle=color;c.lineWidth=w;c.lineJoin='round';c.lineCap='round';c.stroke();}
function oval(c:Ctx,x:number,y:number,rx:number,ry:number,f:string){c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fillStyle=f;c.fill();}
function grad(c:Ctx,x:number,y:number,r:number,from:string,to='rgba(0,0,0,0)'){const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,from);g.addColorStop(1,to);c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);}
function pane(c:Ctx,x:number,y:number,w:number,h:number,night:boolean){rect(c,x-12,y-12,w+24,h+24,'#171e25','#101519',5);rect(c,x,y,w,h,night?'#28414e':'#8eabb5');poly(c,[[x,y],[x+w*.57,y],[x+w*.13,y+h],[x,y+h]],'#ffffff12');line(c,[[x+w/2,y],[x+w/2,y+h]],'#151e25',13);line(c,[[x,y+h/2],[x+w,y+h/2]],'#151e25',13);}
function door(c:Ctx,x:number,y:number,w:number,h:number,open=0,closed='#4a3f3a'){
 rect(c,x-20,y-20,w+40,h+20,'#242831','#101319',6);rect(c,x,y,w,h,'#080c12');
 if(open>0)poly(c,[[x,y+h],[x+w,y+h],[x+w+open*320,y+h+220],[x-open*110,y+h+220]],'#a9c6d21f');
 c.save();c.translate(x,y);c.transform(1-open*.82,open*.17,0,1,0,0);
 rect(c,0,0,w,h,closed,'#171b20',5);rect(c,w*.12,h*.09,w*.76,h*.38,'#ffffff05','#22262b',4);rect(c,w*.12,h*.54,w*.76,h*.36,'#00000018','#22262b',4);oval(c,w*.83,h*.52,12,12,'#bea579');c.restore();
}
function tree(c:Ctx,x:number,ground:number,scale:number,snow:boolean,i:number){c.save();c.translate(x,ground);c.scale(scale,scale);
 rect(c,-21,-280,42,280,'#36302d');const colors=['#1c3134','#243b39','#2d4541'];
 for(let j=0;j<4;j++){const y=-135-j*123,b=150-j*22;poly(c,[[-b,y],[0,y-215],[b,y],[b*.65,y+23],[-b*.65,y+23]],colors[i%3]!,'#101f26',3);if(snow)poly(c,[[-b*.66,y-36],[0,y-215],[b*.67,y-36],[b*.1,y-9],[-b*.16,y-45]],'#b6c4ca');}
 c.restore();}
function house(c:Ctx,x:number,y:number,w:number,h:number,night:boolean,kind='house'){
 rect(c,x,y,w,h,'#5b5c60','#202631',5);poly(c,[[x-35,y],[x+w*.32,y-145],[x+w+45,y]],'#242c36','#111a23',7);
 door(c,x+w*.44,y+h*.32,w*.2,h*.68,0,'#453d3c');pane(c,x+w*.07,y+h*.23,w*.22,h*.34,night);pane(c,x+w*.72,y+h*.23,w*.2,h*.34,night);
 if(kind==='cabin')for(let k=0;k<8;k++)line(c,[[x,y+20+k*h/8],[x+w,y+20+k*h/8]],'#24283166',3);
}
function outside(c:Ctx,s:DirectedScene,night:boolean,seed:number){
 const snowy=s.weather==='snow';const sky=c.createLinearGradient(0,0,0,H);sky.addColorStop(0,night?'#0e1b2a':'#647b87');sky.addColorStop(.58,night?'#40535b':'#a5b3af');sky.addColorStop(1,'#24343a');c.fillStyle=sky;c.fillRect(0,0,W,H);
 if(night){oval(c,2190,160,65,65,'#9eafae');grad(c,2190,160,260,'#a8cad318');}
 for(let j=0;j<3;j++){
  const base=460+j*105;poly(c,Array.from({length:16},(_,i)=>[i*W/15,base-60-rnd(seed+j*77+i*2)*160] as P).concat([[W,H],[0,H]]),['#354850','#304347','#273b3d'][j]!);
 }
 rect(c,0,664,W,416,snowy?'#a1b3b9':'#344142');
 for(let i=0;i<22;i++){const x=i*140+rnd(i+seed)*70;tree(c,x,720+rnd(i+80)*85,.3+rnd(i+1)*.45,snowy,i);}
 if(s.location==='forest'||s.location==='cemetery'||s.location==='courtyard'||s.location==='lake'){
  poly(c,[[1180,655],[1430,650],[2180,1080],[630,1080]],snowy?'#c5d0d3':'#50605c');
  if(s.location==='lake'){poly(c,[[0,745],[1100,690],[2100,710],[W,790],[W,H],[0,H]],'#314c5c');for(let i=0;i<21;i++){const y=750+i*15;line(c,[[rnd(i)*1800,y],[rnd(i)*1800+120+rnd(i+30)*340,y]],'#8ba9b23d',3);}rect(c,1240,740,180,340,'#604d3b');}
  if(s.location==='cemetery')for(let i=0;i<8;i++){const x=200+i*340,y=770+95*rnd(i+seed);c.beginPath();c.roundRect(x,y-120,96,120,[45,45,0,0]);c.fillStyle='#788284';c.fill();c.strokeStyle='#353c40';c.lineWidth=5;c.stroke();line(c,[[x+25,y-60],[x+72,y-60]],'#3f494d',4);}
  if(s.location==='courtyard'){house(c,1900,370,600,380,night);for(let i=0;i<14;i++)rect(c,i*220,700,12,120,'#6a6253');line(c,[[0,735],[W,735]],'#6a6253',11);}
  for(let i=0;i<6;i++){const x=i<3?i*330-50:W-(i-3)*330;tree(c,x,940,.9+rnd(i+seed)*.4,snowy,i);}
 } else {
  const roadColor=snowy?'#6e7c83':'#242d37';
  poly(c,[[1190,660],[1530,660],[2590,H],[180,H]],roadColor,'#4c565d',4);
  for(let i=0;i<7;i++){const z=i/7,y=660+420*z*z;const sw=10+34*z;poly(c,[[1360-sw,y],[1360+sw,y],[1360+sw*1.3,y+12+25*z],[1360-sw*1.3,y+12+25*z]],'#c9b48975');}
  if(s.location==='street'){for(let i=0;i<5;i++){let x=i*570-110;house(c,x,300+rnd(i)*140,455,430-rnd(i)*70,night);}}
  else if(s.location==='road'){house(c,1930,435,650,330,night,'cabin');}
  for(let i=0;i<4;i++){const x=500+i*620;rect(c,x,430,16,372,'#18232a');line(c,[[x,430],[x+90,430]],'#18232a',13);grad(c,x+91,442,180,'#e6bc7160');oval(c,x+90,435,35,13,'#d2aa74');}
 }
 for(let i=0;i<120;i++){const x=rnd(i+seed*3)*W,y=665+rnd(i+seed*9)*415;line(c,[[x,y],[x+5+rnd(i)*30,y-4]],snowy?'#6e7c8329':'#131e2439',2);}
}
function interior(c:Ctx,s:DirectedScene,night:boolean,seed:number){
 const palette=s.location==='hospital'?['#4c6264','#7e9291','#35484c']:s.location==='basement'||s.location==='attic'?['#383a40','#606062','#252e36']:s.location==='office'||s.location==='school'||s.location==='shop'?['#3f4b51','#777d78','#28333b']:['#4b4548','#6d6461','#2e3139'];
 const wall=c.createLinearGradient(0,0,0,840);wall.addColorStop(0,palette[0]!);wall.addColorStop(1,palette[1]!);c.fillStyle=wall;c.fillRect(0,0,W,H);
 poly(c,[[0,0],[W,0],[2150,155],[650,155]],'#252b32');poly(c,[[0,0],[650,155],[650,740],[0,H]],'#292f37');poly(c,[[W,0],[2150,155],[2150,740],[W,H]],'#333942');
 poly(c,[[0,H],[650,740],[2150,740],[W,H]],palette[2]!);
 for(let i=0;i<11;i++){let x=i*320-200;line(c,[[1400+(x-1400)*.37,740],[x,H]],'#111d283c',4);}
 for(let i=0;i<6;i++){const y=740+340*(i/5)**2;line(c,[[0,y],[W,y]],'#111b2636',4);}
 line(c,[[650,740],[2150,740]],'#262c34',24);
 if(s.location==='hallway'||s.location==='hospital'||s.location==='school'||s.location==='station'){
  poly(c,[[0,0],[1150,290],[1650,290],[W,0]],'#252c35');
  poly(c,[[0,H],[1150,760],[1650,760],[W,H]],'#242d36');
  door(c,1230,310,340,450,0,'#474e53');
  for(let i=0;i<3;i++){const x=310+i*250;door(c,x,265+i*40,220-i*30,510-i*40,0,'#4a5257');door(c,W-x-220,265+i*40,220-i*30,510-i*40,0,'#434b50');}
  for(let i=0;i<4;i++){const x=600+i*430;rect(c,x,120,210-i*20,19,'#adbdbb');grad(c,x+90,140,230,'#c8ddcd30');}
  if(s.location==='school')for(let i=0;i<5;i++){rect(c,1750+i*115,530,92,190,'#44626b','#252f36');}
  if(s.location==='hospital'){rect(c,1800,475,220,140,'#bac5c3','#333f45');rect(c,1880,500,60,90,'#a34e52');rect(c,1865,515,90,48,'#a34e52');}
 } else if(s.location==='stairs'){
  door(c,1900,220,330,530);for(let i=0;i<10;i++){const x=450+i*150,y=860-i*60;poly(c,[[x,y],[x+500,y],[x+500,y+65],[x,y+65]],'#49484b','#282d34',3);line(c,[[x,y],[x,y-240]],'#171d25',9);}
  line(c,[[450,620],[1800,80]],'#2d2427',25);
 } else if(s.location==='basement'||s.location==='attic'){
  for(let i=0;i<15;i++){const y=160+i*40;line(c,[[650,y],[2150,y]],'#20253070',4);}
  for(let i=0;i<5;i++){rect(c,720+i*260,605-rnd(i)*125,205,170+rnd(i)*125,'#624c3c','#23272c');line(c,[[740+i*260,655],[900+i*260,655]],'#302f31',3);}
  door(c,1830,240,300,500,0,'#474049');line(c,[[1350,30],[1350,250]],'#14181e',8);grad(c,1350,255,370,'#f3cf7950');oval(c,1350,250,35,20,'#d6bb7e');
 } else if(s.location==='office'||s.location==='shop'){
  pane(c,850,230,570,325,night);door(c,1780,230,310,510);
  rect(c,650,650,1150,55,'#4c403a','#29292d');rect(c,705,705,35,230,'#332e2d');rect(c,1670,705,35,230,'#332e2d');
  if(s.location==='office'){rect(c,970,475,330,175,'#171d22','#111319');rect(c,985,490,300,145,'#466875');rect(c,1120,650,35,30,'#191e25');}
  else for(let i=0;i<6;i++){rect(c,730+i*160,490,115,145,'#685a48','#252d33');rect(c,745+i*160,505,80,30,'#a3a18c');}
  for(let i=0;i<4;i++){rect(c,2200,270+i*110,410,17,'#33353b');for(let j=0;j<5;j++)rect(c,2220+j*75,200+i*110,48,70-rnd(i+j)*20,'#606863','#30383e');}
 } else if(s.location==='vehicle'||s.location==='train'){
  rect(c,280,70,2240,580,'#1d2934','#101820',13);pane(c,460,100,1880,510,night);
  poly(c,[[0,680],[W,680],[W,H],[0,H]],'#21262c','#11181e',5);rect(c,1000,720,800,180,'#44474d','#171b20');
  if(s.location==='vehicle'){oval(c,720,825,240,240,'#171b21');oval(c,720,825,190,190,'#475059');line(c,[[720,825],[550,740]],'#1a2026',42);line(c,[[720,825],[890,740]],'#1a2026',42);line(c,[[720,825],[720,1000]],'#1a2026',42);}
  else for(let i=0;i<4;i++){rect(c,180+i*710,610,280,330,'#46565f','#27313a',7);rect(c,200+i*710,860,240,50,'#293b44');}
 } else { // modern domestic rooms, specific layouts
  pane(c,820,245,560,340,night);door(c,1810,230,310,510,0,'#50423d');
  if(s.location==='bedroom'){rect(c,320,640,950,185,'#423e42','#222830');rect(c,330,590,920,140,'#7d8790','#303c47');rect(c,340,520,240,100,'#a4adaf','#59656e');poly(c,[[650,610],[1250,610],[1320,825],[630,825]],'#566d80','#344653');rect(c,310,820,45,110,'#302b2d');rect(c,1230,820,45,110,'#302b2d');}
  else if(s.location==='kitchen'){rect(c,450,490,1150,80,'#777a77','#292e34');for(let i=0;i<5;i++)rect(c,460+i*224,570,210,250,'#55564f','#34383b');rect(c,600,420,250,74,'#2c3138');oval(c,715,449,86,22,'#798082');rect(c,1220,535,230,280,'#373e44','#1d2328');}
  else {rect(c,420,585,1060,90,'#5b666d','#202a32');rect(c,420,625,1060,200,'#444e59','#242c35');for(let i=0;i<3;i++)rect(c,450+i*340,565,320,145,'#596772','#34414b');rect(c,1490,730,300,38,'#645344');rect(c,1510,765,25,135,'#343135');}
  if(s.location==='cabin')for(let i=0;i<9;i++)line(c,[[650,180+i*62],[2150,180+i*62]],'#221f2360',4);
 }
 for(let i=0;i<85;i++){const x=650+rnd(i+seed)*1500,y=165+rnd(i+seed*2)*540;rect(c,x,y,1+rnd(i)*4,2,'#111b2433');}
}
type Plate=HTMLCanvasElement|OffscreenCanvas;
const plates=new Map<string,Plate>();
function plate(s:DirectedScene,night:boolean):Plate|null{
 const key=s.location+':'+s.weather+':'+night+':'+artRevision();
 const cached=plates.get(key);if(cached)return cached;
 let canvas:Plate;try{canvas=typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(W,H):document.createElement('canvas');canvas.width=W;canvas.height=H;}catch{return null;}
 const c=canvas.getContext('2d') as Ctx|null;if(!c)return null;
 const seed=hashString(key);if(!drawIllustratedLocation(c,s.location,W,H,night)){if(ext.has(s.location))outside(c,s,night,seed);else interior(c,s,night,seed);}
 plates.set(key,canvas);if(plates.size>6)plates.delete(plates.keys().next().value!);return canvas;
}
function drawScene(c:Ctx,s:DirectedScene,night:boolean){const p=plate(s,night);if(p)c.drawImage(p,0,0);else if(ext.has(s.location))outside(c,s,night,hashString(s.location));else interior(c,s,night,hashString(s.location));}
function weather(c:Ctx,s:DirectedScene,t:number,w:number,h:number,inside:boolean){
 if(s.weather==='snow'||s.weather==='rain'){
  if(inside)return;
  for(let layer=0;layer<2;layer++)for(let i=0;i<(layer?26:65);i++){
    const r=layer?2.9:1.3,x=((rnd(i+layer*100)*w+t*(s.weather==='rain'?95:25)*r)%w+w)%w,y=((rnd(i+999)*h+t*(s.weather==='rain'?380:36)*r)%h+h)%h;
    if(s.weather==='snow')oval(c,x,y,r*w/1280,r*w/1280,'rgba(212,229,235,'+(layer?.48:.24)+')');
    else line(c,[[x,y],[x-9*r,y-25*r]],layer?'#c8e0eb55':'#a2c2d42b',r*.85);
  }
 }
 if(s.weather==='fog'){for(let i=0;i<6;i++){const x=((t*20+i*w/5)%(w+w/2))-w/4;grad(c,x,h*.77,w*.42,'#cadbe122');}}
}
function detail(c:Ctx,s:DirectedScene,p:number,t:number,night:boolean){
 if(night&&drawIllustratedDetail(c,s.action,W,H,p)){
   if(s.action==='drive'){for(let i=0;i<45;i++){const x=340+rnd(i+21)*2100,y=100+((rnd(i+91)*600+t*170)%600);line(c,[[x,y],[x-21,y+78]],'#d1e5e73d',2.5);}grad(c,1400,595,450,'#a4badc14');}
   if(s.action==='radio'){grad(c,1460,550,210,'#e8bb6d'+(Math.sin(t*11)>.05?'30':'0b'));for(let i=0;i<6;i++){const x=1260+i*47;rect(c,x,632-(Math.sin(t*13+i)*.5+.5)*40,6,9,'#e2c99e60');}}
   if(s.action==='window'){for(let i=0;i<20;i++){const x=700+rnd(i+20)*1400,y=150+((rnd(i+30)*590+t*41)%590);line(c,[[x,y],[x-7,y+27]],'#c2d4e347',2.2);}}
   return;
 }
 drawScene(c,s,night);c.fillStyle='#07111b75';c.fillRect(0,0,W,H);
 const cx=1400,cy=520;
 grad(c,cx,cy,700,'#bfc3ba33');
 c.save();c.translate(cx,cy);c.scale(1.0+.06*p,1.0+.06*p);
 switch(s.action){
  case 'door_open':case 'door_close':case 'knock':{if(s.action==='knock')c.translate(Math.sin(p*27)*6,0);door(c,-285,-485,570,970,s.action==='door_open'?ease(p):s.action==='door_close'?1-ease(p):0);if(s.action==='knock')drawArticulatedHand(c,-250,170,-.5+Math.sin(p*22)*.14,2,'#b98f78','#455361',['#776657','#54423c'],true);break;}
  case 'phone':{c.rotate(.019*Math.sin(t*26));c.beginPath();c.roundRect(-175,-355,350,710,38);c.fillStyle='#161e29';c.fill();c.strokeStyle='#6e7a83';c.lineWidth=7;c.stroke();rect(c,-153,-305,306,590,'#435b6f');grad(c,0,-115,260,'#c9e9ff44');oval(c,0,-110,46,46,'#c1ced5');for(let i=0;i<3;i++)rect(c,-100,-18+i*65,200-i*20,15,'#c1ced577');oval(c,-80,205,36,36,'#8d454c');oval(c,80,205,36,36,'#49705c');break;}
  case 'radio':{rect(c,-410,-225,820,460,'#333c43','#10161c',10);for(let j=0;j<18;j++)line(c,[[-345,-170+j*19],[-80,-170+j*19]],'#161d24',8);oval(c,195,-18,120,120,'#161d24');oval(c,195,-18,100,100,'#576674');oval(c,195,-18,22,22,'#9badae');rect(c,-35,-174,360,55,'#675d42','#141c22');rect(c,-28+310*p,-165,8,38,'#e4c074');line(c,[[345,-225],[540,-480]],'#73828a',10);for(let j=0;j<4;j++)grad(c,-50+j*110,-125,90,'#e1ce5b0b');break;}
  case 'clock':drawPendulumClock(c,0,-210,12,0,t,3);break;
  case 'window':drawNightWindow(c,0,0,900,870,t,0,s.weather==='snow');break;
  case 'light':drawSwingingLantern(c,0,-360,t,4,true);break;
  case 'read':{c.rotate(-.08+.035*p);rect(c,-350,-380,700,760,'#c2b79d','#4e5557',8);for(let j=0;j<13;j++)line(c,[[-270,-265+j*43],[mix(130,290,rnd(j)), -265+j*43]],'#6e6c64',8);drawArticulatedHand(c,300,300,-.4,2.1,'#a57c66','#435563',['#6a6a68','#55565a'],true);break;}
  case 'drive':{poly(c,[[-850,-340],[850,-340],[660,215],[-660,215]],'#304d5e');poly(c,[[-90,-160],[90,-160],[750,215],[-750,215]],'#2b313b');for(let i=0;i<6;i++){const q=(p+i/6)%1;rect(c,-15-q*18,-110+q*q*330,30+q*36,8+q*33,'#bfb78399');}oval(c,-410,330,235,235,'#101720');oval(c,-410,330,180,180,'#4a5660');line(c,[[-410,330],[-560,235]],'#121b26',46);line(c,[[-410,330],[-260,235]],'#121b26',46);rect(c,-70,245,470,110,'#121b26');break;}
  default:break;
 }
 c.restore();
}
function actorAt(a:ShotActor,p:number){return mix(a.x,a.walkToX??a.x,p);}
export function renderDirected(c:Ctx,project:Project,shot:Shot,t:number,mouth:Float32Array|null,outW:number,outH:number){
 const s=shot.directed!;const p=clamp((t-shot.start)/Math.max(.001,shot.end-shot.start)),ap=mix(s.actionStart,s.actionEnd,p),ep=ease(p);
 const actor=shot.actors?.find(a=>a.castId===s.subject)??shot.actors?.[0];const x=actor?actorAt(actor,p):1400;
 const night=shot.night??true;
 c.save();c.scale(outW/1920,outH/1080);
 if(s.view==='detail'){
   c.save();c.translate(960,540);c.scale(1.08+ep*.09,1.08+ep*.09);c.translate(-1400,-540);detail(c,s,ap,t,night);c.restore();
 }else{
   const zoom=s.view==='establishing'?1.0+ep*.035:s.view==='wide'?1.07+ep*.07:s.view==='medium'?1.37+ep*.09:s.view==='over_shoulder'?1.30+ep*.07:s.view==='pov'?1.15+ep*.13:1.42+ep*.09;
   const camX=clamp(s.view==='establishing'?1400:x+(s.facing==='right'?130:-130)+(ep-.5)*(s.action==='run'?125:80),960/zoom,W-960/zoom);
   const camY=clamp(s.view==='close'?455:550,540/zoom,H-540/zoom);
   c.save();c.translate(960,540);c.scale(zoom,zoom);c.translate(-camX,-camY);drawScene(c,s,night);
   // Door movement belongs to the persistent location; foreground action is not a random insert.
   if(['door_open','door_close','knock'].includes(s.action)&&!ext.has(s.location)&&!night){const hall=['hallway','hospital','school','station'].includes(s.location), cellar=['basement','attic'].includes(s.location), stairs=s.location==='stairs', office=['office','shop'].includes(s.location);door(c,hall?1230:cellar?1830:stairs?1900:office?1780:1810,hall?310:cellar?240:stairs?220:230,hall?340:cellar?300:stairs?330:310,hall?450:cellar?500:stairs?530:510,s.action==='door_open'?ease(ap):s.action==='door_close'?1-ease(ap):0);}
   if(s.view!=='close'&&s.view!=='pov'){
    for(const a of shot.actors??[]){const dna=project.cast.find(v=>v.id===a.castId);if(!dna)continue;const pos=actorAt(a,p);const g=dna.role==='ghost';c.save();if(g)c.globalAlpha=.36+.30*ease(ap);
      drawCinematicActor(c,dna,{x:pos,groundY:G-20,scale:(s.view==='establishing'?.76:1.03),actor:a,action:s.action,phase:ap,t,mouth:a.speaking?(mouth?mouthAt(mouth,t*FPS):.2):0,blink:isBlinking(t,(hashString(dna.id)%1000)/1000)});c.restore();
    }
   }
   if(s.action==='light'){const pos=x+Math.sin(t*.9)*65;poly(c,[[pos,550],[pos+Math.cos(t*.7)*200+720,315],[pos+690,900]],'#e4d2a624');grad(c,pos+50,550,220,'#ffe0a230');}
   if(s.action==='reveal'&&s.view==='pov'){c.save();c.globalAlpha=.25+.50*ease(ap);oval(c,1840,620,92,225,'#121b25');oval(c,1840,360,58,75,'#121b25');c.restore();}
   c.restore();
   if(s.view==='close'||s.view==='over_shoulder'){
    const dna=actor&&project.cast.find(d=>d.id===actor.castId);if(dna){
     if(s.view==='close'){c.fillStyle='#08132120';c.fillRect(0,0,1920,1080);drawCinematicPortrait(c,dna,{cx:s.facing==='right'?740:1180,cy:420,scale:4.1+ep*.15,actor,t,mouth:actor.speaking?(mouth?mouthAt(mouth,t*FPS):.2):0,blink:isBlinking(t,(hashString(dna.id)%1000)/1000)});}
     else {const near=s.facing==='right'?'left':'right';drawCinematicPortrait(c,dna,{cx:near==='left'?150:1770,cy:865,scale:5.5,actor,t,mouth:0,blink:false,back:true});}
    }
   }
 }
 if(s.weather!=='clear')weather(c,s,t,1920,1080,!ext.has(s.location));
 if(s.action==='blackout'){c.fillStyle='rgba(3,9,17,'+(.18+.66*ease(ap))+')';c.fillRect(0,0,1920,1080);}
 if(s.action==='light'&&Math.sin(t*9.1)>0.79){c.fillStyle='#07101f45';c.fillRect(0,0,1920,1080);}
 if(s.action==='reveal'&&s.view==='over_shoulder'){grad(c,1250,560,420,'#94adb017');}
 // Cool evening colour and gentle, non-strobing vignette, no constant random flash.
 c.fillStyle=night?'#08193524':'#1729380f';c.fillRect(0,0,1920,1080);drawVignette(c,1920,1080,.39);c.restore();
}
