import type { Shot } from './story';
const W=1280,H=720, ink='#172734';
type C=CanvasRenderingContext2D;
const rect=(c:C,x:number,y:number,w:number,h:number,color:string)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
function poly(c:C,points:[number,number][],fill:string,stroke=ink,width=3){c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fillStyle=fill;c.fill();if(width){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}}
function line(c:C,points:[number,number][],color:string,width:number){c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.strokeStyle=color;c.lineWidth=width;c.lineCap='round';c.lineJoin='round';c.stroke();}
function ellipse(c:C,x:number,y:number,rx:number,ry:number,fill:string,stroke='',sw=3){c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=sw;c.stroke();}}
const rand=(n:number)=>{const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v);};
function building(c:C,x:number,y:number,w:number,h:number,col:string,lit:boolean,seed:number){rect(c,x,y,w,h,col);rect(c,x+w-9,y,9,h,'#263d48');for(let j=0;j<h/34-1;j++)for(let i=0;i<w/25-1;i++)rect(c,x+9+i*25,y+12+j*34,12,16,lit&&rand(seed+i*19+j*13)>.76?'#e8bc78':'#374956');}
function tree(c:C,x:number,floor:number,h:number,col:string){rect(c,x-6,floor-h*.65,12,h*.65,'#34434a');for(let j=0;j<3;j++)poly(c,[[x,floor-h+j*h*.2],[x-h*.25-j*8,floor-h*.40+j*h*.13],[x+h*.25+j*8,floor-h*.40+j*h*.13]],col,ink,2);}
function background(c:C,s:Shot,t:number){
  const night=s.weather==='night'||s.weather==='fog', cold=s.weather==='snow'||s.location==='snowfield', wet=s.weather==='rain'||s.location==='river';
  const sky=c.createLinearGradient(0,0,0,600);sky.addColorStop(0,night?'#132630':cold?'#a6bdc5':wet?'#536d76':s.location==='desert'?'#d5a778':'#779a9d');sky.addColorStop(1,night?'#557078':cold?'#e1e5dc':'#c3c3a9');c.fillStyle=sky;c.fillRect(-200,-100,1680,900);
  const loc=s.location, n=s.index%5, drift=Math.sin(t*.12)*14;
  if(['forest','snowfield','desert','river','cliff','shelter'].includes(loc)){
    for(let k=0;k<3;k++)poly(c,Array.from({length:15},(_,i):[number,number]=>[-170+i*125,310+k*53-rand(i+k*99+n)*140]).concat([[1500,720],[-180,720]]),['#607c81','#617b77','#38555b'][k]!,ink,0);
    if(loc==='forest'||loc==='shelter')for(let i=0;i<13;i++)tree(c,-70+i*115+drift,555,155+rand(i+n)*160,i%2?'#28474b':'#385c57');
    if(loc==='river'){poly(c,[[-200,470],[420,420],[860,430],[1480,530],[1480,790],[-200,790]],'#426c79',ink,0);for(let i=0;i<22;i++){const x=(i*149+t*18)%1450-80;line(c,[[x,480+i*10],[x+75,478+i*10]],'#92b3b1',2);}poly(c,[[-200,480],[410,450],[600,590],[350,760],[-200,760]],'#55665b');}
    else {poly(c,[[-100,505],[340,478],[700,512],[1360,470],[1510,800],[-100,800]],cold?'#d6dfd9':loc==='desert'?'#b58b60':'#637368',ink,0);poly(c,[[470,515],[730,512],[960,730],[250,730]],cold?'#b5c7c8':'#988a70',ink,0);}
    if(loc==='cliff')poly(c,[[850,390],[1450,350],[1450,800],[780,800],[820,620],[760,520]],'#4f6565');
    if(loc==='shelter'){rect(c,740,347,300,190,'#8d8870');poly(c,[[710,347],[890,218],[1070,347]],'#354e50');rect(c,850,407,70,130,'#283b40');}
  }else if(['apartment','warehouse','tunnel','train'].includes(loc)){
    rect(c,-100,0,1480,520,loc==='tunnel'?'#273e48':'#697d7b');poly(c,[[-100,520],[1380,520],[1500,800],[-120,800]],'#9a9782',ink,0);
    for(let i=0;i<8;i++)line(c,[[640,480],[-250+i*250,800]],'#536864',2);
    if(loc==='apartment'||loc==='train'){for(let i=0;i<(loc==='train'?4:2);i++){let x=70+i*(loc==='train'?320:640);rect(c,x,110,270,220,'#293b43');rect(c,x+12,122,246,196,night?'#314a59':'#9bb3b0');rect(c,x+127,122,8,196,'#293b43');}rect(c,80,465,320,85,'#6e5449');rect(c,95,390,290,80,'#9d8067');rect(c,620,420,450,65,'#525e57');}
    if(loc==='warehouse'){for(let i=0;i<4;i++){const x=30+i*350;rect(c,x,110,260,410,'#293d43');for(let j=0;j<3;j++){rect(c,x,220+j*145,260,12,'#b19d78');for(let k=0;k<3;k++){const h=40+rand(i*11+j*5+k)*55;rect(c,x+15+k*79,220+j*145-h,65,h,['#a0a993','#bc9968','#728d91'][k]!);}}}}
    if(loc==='tunnel'){for(let i=0;i<6;i++){const scale=1-i*.14;const x=640-570*scale; c.beginPath(); c.ellipse(640,350,570*scale,330*scale,0,Math.PI,0);c.strokeStyle=i%2?'#607576':'#4a6267';c.lineWidth=18*scale;c.stroke();line(c,[[x,350],[x,540]],'#4b6569',10*scale);}rect(c,593,360,94,130,'#162a34');}
  }else{
    for(let i=0;i<15;i++)building(c,-70+i*104+drift,270-rand(i+n)*135,85,360,'#526e76',night,i);
    for(let i=0;i<8;i++)building(c,-120+i*202,360-rand(i+24+n)*120,155,360,['#324e59','#435d64','#536c6f'][i%3]!,night,i+42);
    if(loc==='roof'){rect(c,-160,520,1600,240,'#798b87');rect(c,-160,487,1600,38,'#293f47');for(let i=0;i<5;i++)rect(c,20+i*300,433,10,55,'#30434b');}
    else{poly(c,[[-160,510],[1440,510],[1440,800],[-160,800]],'#676e6b',ink,0);line(c,[[20,530],[1300,530]],'#acaa8e',6);for(let i=0;i<7;i++)rect(c,i*205-100,635,100,7,'#d1c29b');rect(c,1050,365,12,190,'#293b43');line(c,[[1056,365],[1100,350]],'#293b43',9);ellipse(c,1100,350,15,6,'#e1b577');}
  }
}
function actor(c:C,x:number,y:number,scale:number,s:Shot,t:number){c.save();c.translate(x,y);c.scale(scale,scale);
  const moving=['walk','run','climb'].includes(s.action),speed=s.action==='run'?13:7,wave=moving?Math.sin(t*speed):0,bob=moving?Math.abs(wave)*7:Math.sin(t*2)*2;
  ellipse(c,0,4,61,13,'#24343b66');c.translate(0,-bob);if(s.action==='crouch'||s.action==='rest')c.translate(0,39);
  const leg=(x:number,a:number)=>{line(c,[[x,-128],[x+a*15,-64],[x+a*32,-9]],ink,24);line(c,[[x,-128],[x+a*15,-64],[x+a*32,-9]],'#374d57',16);ellipse(c,x+a*32+8,-6,22,10,'#243039',ink);};leg(-22,wave);leg(22,-wave);
  poly(c,[[-54,-249],[-67,-150],[-35,-122],[41,-125],[57,-229],[36,-253]],'#b5794d',ink,5);
  rect(c,-59,-228,25,88,'#5b716b');line(c,[[-30,-238],[-25,-154]],'#e0bd85',5);line(c,[[32,-238],[31,-154]],'#e0bd85',5);
  poly(c,[[-34,-252],[-33,-288],[39,-291],[48,-253],[19,-229],[-24,-236]],'#d4a178',ink,4);
  ellipse(c,3,-300,50,59,'#d8ad85',ink,5);poly(c,[[-48,-300],[-51,-335],[-22,-362],[21,-361],[50,-335],[52,-301],[30,-328],[-4,-338],[-24,-308]],'#33565c',ink,4);
  const face=s.angle==='close'?2:8;ellipse(c,-12+face,-303,4,6,ink);ellipse(c,17+face,-303,4,6,ink);line(c,[[-18+face,-316],[-4+face,-319]],ink,3);line(c,[[10+face,-319],[24+face,-316]],ink,3);line(c,[[-3,-284],[14,-285]],'#795446',3);
  poly(c,[[-36,-245],[35,-250],[45,-232],[13,-211],[-33,-224]],'#216f77',ink,3);
  const reach=['reach','inspect','signal','carry'].includes(s.action);let handX=reach?94+Math.sin(t*2)*5:55-wave*22,handY=reach?(s.action==='signal'?-290:-185):-128+Math.abs(wave)*20;
  line(c,[[-48,-225],[-68,-187],[-52+wave*21,-133]],ink,24);line(c,[[-48,-225],[-68,-187],[-52+wave*21,-133]],'#b5794d',17);
  line(c,[[45,-225],[62,-193],[handX,handY]],ink,26);line(c,[[45,-225],[62,-193],[handX,handY]],'#b5794d',18);ellipse(c,handX,handY,12,11,'#d4a178',ink);
  if(reach)prop(c,handX+8,handY-14,s.prop||'radio',.42,t);c.restore();
}
function prop(c:C,x:number,y:number,p:string,scale:number,t:number){c.save();c.translate(x,y);c.scale(scale,scale); const name=p.toLowerCase();
  if(/bottle|water|canteen/.test(name)){poly(c,[[-34,-51],[-17,-70],[-17,-91],[17,-91],[17,-70],[34,-51],[34,57],[-34,57]],'#94b8b5',ink,5);rect(c,-29,-12,58,62,'#466f82');rect(c,-17,-97,34,13,'#d3b171');}
  else if(/light|lamp|lantern|torch/.test(name)){poly(c,[[-33,-58],[33,-58],[25,12],[18,64],[-18,64],[-25,12]],'#a5ae94',ink,5);ellipse(c,0,-57,35,13,'#f1d38a',ink);c.globalAlpha=.13+.03*Math.sin(t*7);poly(c,[[-30,-66],[30,-66],[180,-260],[-180,-260]],'#f5e0aa',ink,0);c.globalAlpha=1;}
  else if(/map|paper|note/.test(name)){poly(c,[[-64,-65],[-8,-48],[45,-67],[72,-46],[68,59],[12,42],[-40,62],[-68,42]],'#d5c39b',ink,4);line(c,[[-42,10],[-8,-20],[19,10],[52,-31]],'#477e82',6);}
  else if(/bag|pack/.test(name)){ellipse(c,0,0,52,66,'#6d8276',ink,5);rect(c,-35,5,70,40,'#b5794d');}
  else{rect(c,-53,-53,106,106,'#3c555d');line(c,[[-35,-55],[-48,-100]],ink,5);rect(c,-37,-35,74,31,'#a0b48e');for(let i=0;i<4;i++)line(c,[[-28,9+i*8],[10,9+i*8]],'#9db0a3',3);ellipse(c,28,20,11,11,'#d4a66d');}c.restore();}
function map(c:C,s:Shot,t:number){rect(c,0,0,W,H,'#263d46');for(let i=0;i<13;i++)for(let j=0;j<8;j++){if(rand(i*17+j*13)>.22)rect(c,95+i*89,60+j*75,64,51,['#708b82','#587775','#91a194'][(i+j)%3]!);}poly(c,[[0,0],[250,0],[700,720],[430,720]],'#395f73',ink,0);const points:[number,number][]=[[235,590],[385,490],[620,470],[770,330],[1050,160]];line(c,points,'#1c2e36',15);line(c,points,'#e4b270',7);for(const [x,y] of points)ellipse(c,x,y,9,9,'#e7c880',ink);const k=Math.min(3,Math.floor(t/1.4)%4),f=t/1.4%1;ellipse(c,points[k]![0]+(points[k+1]![0]-points[k]![0])*f,points[k]![1]+(points[k+1]![1]-points[k]![1])*f,17,17,'#f6dfaf',ink,4);rect(c,56,42,295,45,'#172a34');c.fillStyle='#e2d8bb';c.font='bold 20px sans-serif';c.fillText('STORY ROUTE • SCHEMATIC',72,70);}
export function renderSurvival(c:C,shots:Shot[],time:number,width=W,height=H){
 c.save();c.scale(width/W,height/H);rect(c,0,0,W,H,'#182a33');const s=shots.find(x=>time>=x.start&&time<x.end)??shots.at(-1);if(!s){c.restore();return;} const t=Math.max(0,time-s.start),p=Math.min(1,t/Math.max(.1,s.end-s.start));
 if(s.angle==='map')map(c,s,t);
 else{
  c.save();const zoom=s.angle==='close'?1.4:s.angle==='pov'?1.12:1.025+p*.09;c.translate(W/2+Math.sin(t*.20+s.index)*16,H/2);c.scale(zoom,zoom);c.translate(-W/2,-H/2);
  background(c,s,t);
  if(s.angle==='insert'){rect(c,280,150,720,375,'#243b42c9');prop(c,640,335,s.prop,2.5,t);c.fillStyle='#e6d8b7';c.font='bold 24px sans-serif';c.textAlign='center';c.fillText(s.prop.toUpperCase().slice(0,32),640,490);c.textAlign='left';}
  else if(s.angle==='pov'){poly(c,[[0,730],[145,575],[355,460],[415,535],[250,740]],'#b5794d',ink,5);poly(c,[[1280,730],[1130,575],[920,460],[865,535],[1040,740]],'#b5794d',ink,5);ellipse(c,390,504,38,29,'#d8ad85',ink);ellipse(c,890,504,38,29,'#d8ad85',ink);prop(c,885,450,s.prop||'flashlight',1,t);}
  else {const moving=['walk','run','climb'].includes(s.action);const x=s.angle==='wide'?420+(moving?p*340:40):640+(moving?Math.sin(p*3)*130:0),scale=s.angle==='wide'?.83:s.angle==='close'?1.66:1.22;actor(c,x,s.angle==='close'?760:622,scale,s,t);}
  c.restore();
  if(s.weather==='rain'||s.weather==='snow'||s.weather==='dust'||s.weather==='fog'){for(let i=0;i<90;i++){let x=(rand(i+19)*W+t*(s.weather==='rain'?130:20))%W,y=(rand(i+42)*H+t*(s.weather==='rain'?450:40))%H;if(s.weather==='rain')line(c,[[x,y],[x-10,y+28]],'#b1d2d376',1.5);else ellipse(c,x,y,s.weather==='fog'?30:2.7,s.weather==='fog'?13:2.7,s.weather==='fog'?'#c5d3d00c':'#e2e5d7ac');}}
 }
 const vignette=c.createRadialGradient(640,330,220,640,330,740);vignette.addColorStop(0,'transparent');vignette.addColorStop(1,'#10202c80');c.fillStyle=vignette;c.fillRect(0,0,W,H);
 rect(c,32,28,Math.max(170,s.elapsed.length*13+24),34,'#142931dc');c.font='bold 17px sans-serif';c.fillStyle='#f5deb1';c.fillText(s.elapsed.toUpperCase().slice(0,42),44,51);
 rect(c,0,658,W,62,'#122631dc');c.font='600 19px sans-serif';c.fillStyle='#f5e2c1';c.fillText(s.chapter.slice(0,65),36,686);rect(c,36,701,1208,3,'#78918c');rect(c,36,701,1208*Math.min(1,time/Math.max(1,shots.at(-1)?.end??1)),3,'#e8bc79');
 c.restore();
}
