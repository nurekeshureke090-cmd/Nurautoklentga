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
  const loc=s.location, n=s.location.length, drift=Math.sin(t*.75)*40;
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
    for(let i=0;i<15;i++)building(c,-70+i*104+drift,270-rand(i+n)*135,85,360,'#526e76',night&&!(s.prop==="flashlight"&&loc==="street"),i);
    for(let i=0;i<8;i++)building(c,-120+i*202,360-rand(i+24+n)*120,155,360,['#324e59','#435d64','#536c6f'][i%3]!,night&&!(s.prop==="flashlight"&&loc==="street"),i+42);
    if(loc==='roof'){rect(c,-160,520,1600,240,'#798b87');rect(c,-160,487,1600,38,'#293f47');for(let i=0;i<5;i++)rect(c,20+i*300,433,10,55,'#30434b');}
    else{poly(c,[[-160,510],[1440,510],[1440,800],[-160,800]],'#676e6b',ink,0);line(c,[[20,530],[1300,530]],'#acaa8e',6);for(let i=0;i<7;i++)rect(c,i*205-100,635,100,7,'#d1c29b');rect(c,1050,365,12,190,'#293b43');line(c,[[1056,365],[1100,350]],'#293b43',9);ellipse(c,1100,350,15,6,'#e1b577');}
  }
}
function actor(c:C,x:number,y:number,scale:number,s:Shot,t:number,role=''){c.save();c.translate(x,y);c.scale(role?-scale:scale,scale);
  const jacket=({Mara:'#a95255',Len:'#486d8d',Daniel:'#34805f',Kit:'#d9a743',Elder:'#3b5247',Ellis:'#664280'} as Record<string,string>)[role]||'#b5794d';
  const moving=['walk','run','climb'].includes(s.action),speed=s.action==='run'?13:7,wave=moving?Math.sin(t*speed):0,bob=moving?Math.abs(wave)*7:Math.sin(t*2.8)*5;
  ellipse(c,0,4,61,13,'#24343b66');c.translate(0,-bob);if(s.action==='crouch'||s.action==='rest')c.translate(0,39);
  const leg=(x:number,a:number)=>{line(c,[[x,-128],[x+a*15,-64],[x+a*32,-9]],ink,24);line(c,[[x,-128],[x+a*15,-64],[x+a*32,-9]],'#374d57',16);ellipse(c,x+a*32+8,-6,22,10,'#243039',ink);};leg(-22,wave);leg(22,-wave);
  poly(c,[[-54,-249],[-67,-150],[-35,-122],[41,-125],[57,-229],[36,-253]],jacket,ink,5);
  rect(c,-59,-228,25,88,'#5b716b');line(c,[[-30,-238],[-25,-154]],'#e0bd85',5);line(c,[[32,-238],[31,-154]],'#e0bd85',5);
  poly(c,[[-34,-252],[-33,-288],[39,-291],[48,-253],[19,-229],[-24,-236]],'#d4a178',ink,4);
  c.save();c.translate(0,-268);c.rotate(.057*Math.sin(t*2.2)+(s.gesture==='listen'?.16:s.gesture==='write'?.21:0));c.translate(0,268);
  ellipse(c,3,-300,50,59,'#d8ad85',ink,5);poly(c,[[-48,-300],[-51,-335],[-22,-362],[21,-361],[50,-335],[52,-301],[30,-328],[-4,-338],[-24,-308]],'#33565c',ink,4);
  if(role==='Mara')ellipse(c,-40,-337,24,22,'#452934',ink);
  if(role==='Kit')ellipse(c,1,-342,50,28,'#c23736',ink);
  if(role==='Len'||role==='Ellis'||role==='Elder'){ellipse(c,0,-340,49,22,'#c2c9cb',ink);for(const dx of [-8,21])ellipse(c,dx,-303,15,13,'transparent',ink,3);}
  const face=5+5*Math.sin(t*2),eye=t%2.3<.12?1:6;ellipse(c,-12+face,-303,4,eye,ink);ellipse(c,17+face,-303,4,eye,ink);line(c,[[-18+face,-316],[-4+face,-319]],ink,3);line(c,[[10+face,-319],[24+face,-316]],ink,3);if(s.gesture==='talk' || s.gesture==='call')ellipse(c,6,-284,9,2+Math.abs(Math.sin(t*12))*5,'#613943');
  else line(c,[[-3,-284],[5,/smil|happy/i.test(s.text)?-279:-285],[14,-285]],'#795446',3);
  if(role==='Elder')line(c,[[-10,-290],[4,-293],[17,-289]],'#ddddca',6);
  c.restore();
  poly(c,[[-36,-245],[35,-250],[45,-232],[13,-211],[-33,-224]],'#216f77',ink,3);
  const reach=['reach','inspect','signal','carry'].includes(s.action);
  line(c,[[-48,-225],[-68,-187],[-52+wave*21,-133]],ink,24);line(c,[[-48,-225],[-68,-187],[-52+wave*21,-133]],jacket,17);
  const g=role&&role!==s.cast?'none':s.gesture;
  const q=Math.max(0,Math.min(1,(t-s.start)/Math.max(.1,s.end-s.start))),ease=.5-.5*Math.cos(q*Math.PI);
  let hx=55-wave*22,hy=-128+Math.abs(wave)*20;
  const beat=Math.sin(t*7);
  if(reach||g==='hold'){hx=91+7*beat;hy=-204+10*Math.cos(t*3);}
  switch(g){
    case 'brush':hx=65+10*Math.sin(t*19);hy=-279;break;
    case 'wave':hx=96+25*beat;hy=-316+13*Math.cos(t*7);break;
    case 'call':case 'listen':hx=60;hy=-301+2*beat;break;
    case 'tap':hx=105+12*Math.sin(q*Math.PI*6);hy=-204;break;
    case 'lift':case 'drink':hx=82-39*ease;hy=-163-104*ease;break;
    case 'write':hx=100+19*Math.sin(t*9);hy=-177+4*beat;break;
    case 'turn':hx=102+24*Math.cos(q*6);hy=-209+24*Math.sin(q*6);break;
    case 'point':hx=113+23*ease;hy=-239-12*ease;break;
    case 'talk':hx=87+9*beat;hy=-190-21*Math.cos(t*4);break;
  }
  if(g==='write')prop(c,94,-156,'note',.62,t);
  if(g==='tap'){prop(c,145,-196,'cup',.6,t);if(Math.sin(q*Math.PI*6)>.78)glow(c,120,-208,31);}
  if(g==='turn')dial(c,105,-208,48,t);
  const elbow:[number,number]=[Math.max(65,(45+hx)*.5+22),(-225+hy)*.5+34];
  const sleeve:[number,number][]=[[45,-225],elbow,[hx,hy]];
  line(c,sleeve,ink,26);line(c,sleeve,jacket,18);
  if(g==='brush'){
    line(c,[[hx,-280],[hx-64,-284]],'#38bad5',7);
    for(let i=0;i<6;i++)ellipse(c,1+i*4,-284+3*Math.sin(i+t*13),5,5,'#fffbe5');
  }else if(g==='call'){
    line(c,[[48,-323],[64,-319],[75,-278],[57,-269]],'#101924',12);
    ellipse(c,47,-319,11,16,ink);ellipse(c,55,-269,12,9,ink);
    line(c,[[65,-267],[91,-170],[105,-162],[118,-208]],ink,3);
  }else if(g==='write')line(c,[[hx-10,hy+16],[hx+22,hy-30]],'#ffe691',6);
  else if(g==='point')line(c,[[hx,hy],[hx+26,hy-7]],'#d4a178',10);
  else if((reach||g==='lift'||g==='drink'||g==='hold')&&s.prop&&(!g||['hold','none','lift','drink'].includes(g)))prop(c,hx+4,hy-10,s.prop,.42,t);
  ellipse(c,hx,hy,12,11,'#d4a178',ink);c.restore();

}
function prop(c:C,x:number,y:number,p:string,scale:number,t:number){c.save();c.translate(x,y);c.scale(scale,scale); const name=p.toLowerCase();
  if(name==='phone'){
    rect(c,-65,-25,130,85,'#111e29');ellipse(c,0,13,39,39,'#b47137','#ffd080',3);
    for(let i=0;i<10;i++)ellipse(c,26*Math.cos(i*.628+t),13+26*Math.sin(i*.628+t),6,6,ink);
    const y=-45+3*Math.sin(t*40);line(c,[[-63,y+10],[-49,y-7],[49,y-7],[63,y+10]],'#08101a',20);
    for(const x of [-58,58])ellipse(c,x,y+12,22,14,'#15131e','#665141');
    glow(c,43,-32,12,'#ff6437');
  }else if(name==='photo'){
    rect(c,-85,-62,170,135,'#fbe7c7');rect(c,-78,-55,156,100,'#df9964');ellipse(c,47,-25,13,13,'#fce5ad');
    for(let j=0;j<4;j++)rect(c,j*38-78,-8+j%2*16,36,38,'#735747');
    rect(c,-78,21,156,24,'#9e7852');ellipse(c,0,-4,10,12,'#3c3641');rect(c,-12,6,24,33,'#3c3641');
  }else if(name==='cup'){
    ellipse(c,43,0,28,29,'transparent','#e6b96a',9);rect(c,-49,-42,97,99,'#ba7b38');ellipse(c,0,-42,49,17,'#452933','#fcc779',6);
    for(let i=0;i<3;i++)line(c,[[i*19-19,-49],[i*19-25+9*Math.sin(t*4+i),-71],[i*19-16,-90]],'#fff1da80',4);
  }else if(name==='boot'){
    for(const d of [-15,16]){const x=d*1.6,y=d;poly(c,[[x-27,y-66],[x+14,y-66],[x+14,y+7],[x+48,y+22],[x+48,y+44],[x-27,y+44]],'#905737');rect(c,x-29,y+39,81,11,ink);for(let i=0;i<4;i++)rect(c,x-9,y-44+i*12,26,5,'#e9c590');}
  }else if(name==='rat'){
    line(c,[[-20,20],[-59,18],[-79,31],[-94,20*Math.sin(t*5)]],'#edb7b1',5);
    ellipse(c,0,4,52,33,'#8292a3',ink);ellipse(c,46,0,31,24,'#a1aeb5',ink);ellipse(c,33,-23,14,14,'#f4b8a8',ink);ellipse(c,55,-4,5,5,ink);ellipse(c,77,5,5,4,'#f29d98');
  }else
  if(/crystal|shard/.test(name)){
   c.translate(0,8*Math.sin(t*3));glow(c,0,0,104+21*Math.sin(t*5),'#25dfff');
   poly(c,[[-51,-24],[4,-91],[52,-32],[19,61],[-12,80]],'#249bb8','#b5fbff',3);
   poly(c,[[4,-91],[9,-29],[-12,80],[-28,-24]],'#b7feff','#5ae3ff',2);
   poly(c,[[9,-29],[52,-32],[-12,80]],'#2973bc','#86f7ff',2);
  }else if(/note|clipboard|roster/.test(name)){
   rect(c,-65,-85,130,170,'#906445');rect(c,-57,-79,114,155,'#f4e7c5');rect(c,-27,-88,54,16,'#73949a');
   for(let i=0;i<9;i++){rect(c,-43,-62+i*15,8,8,ink);rect(c,-28,-60+i*15,55+rand(i)*16,3,'#566573');}
   rect(c,-50,-65+Math.floor(t*4%9)*15,96,13,'#ed75394d');
  }else if(/battery/.test(name)){rect(c,-61,-52,122,110,ink);rect(c,-15,-66,30,14,'#dce2dd');for(let i=0;i<4;i++)rect(c,-49,28-i*22,98,16,i<1+t%3?'#ffc263':'#455361');}
  else if(/clock|gauge/.test(name))dial(c,0,0,73,t);
  else if(/key/.test(name)){ellipse(c,-34,-20,27,27,ink,'#ffbd54',12);line(c,[[-12,-5],[54,45],[65,29]],'#ffbd54',14);}
  else if(/bottle|water|canteen/.test(name)){poly(c,[[-34,-51],[-17,-70],[-17,-91],[17,-91],[17,-70],[34,-51],[34,57],[-34,57]],'#94b8b5',ink,5);rect(c,-29,-12,58,62,'#466f82');rect(c,-17,-97,34,13,'#d3b171');}
  else if(/light|lamp|lantern|torch/.test(name)){poly(c,[[-33,-58],[33,-58],[25,12],[18,64],[-18,64],[-25,12]],'#a5ae94',ink,5);ellipse(c,0,-57,35,13,'#f1d38a',ink);c.globalAlpha=.13+.03*Math.sin(t*7);poly(c,[[-30,-66],[30,-66],[180,-260],[-180,-260]],'#f5e0aa',ink,0);c.globalAlpha=1;}
  else if(/map|paper|note/.test(name)){poly(c,[[-64,-65],[-8,-48],[45,-67],[72,-46],[68,59],[12,42],[-40,62],[-68,42]],'#d5c39b',ink,4);line(c,[[-42,10],[-8,-20],[19,10],[52,-31]],'#477e82',6);}
  else if(/bag|pack/.test(name)){ellipse(c,0,0,52,66,'#6d8276',ink,5);rect(c,-35,5,70,40,'#b5794d');}
  else if(/radio/.test(name)){rect(c,-53,-53,106,106,'#3c555d');line(c,[[-35,-55],[-48,-100]],ink,5);rect(c,-37,-35,74,31,'#a0b48e');for(let i=0;i<4;i++)line(c,[[-28,9+i*8],[10,9+i*8]],'#9db0a3',3);ellipse(c,28,20,11,11,'#d4a66d');for(let i=0;i<10;i++)rect(c,-32+i*7,-20,4,11*Math.sin(t*13+i),ink);}c.restore();}
function map(c:C,s:Shot,t:number){rect(c,0,0,W,H,'#263d46');for(let i=0;i<13;i++)for(let j=0;j<8;j++){if(rand(i*17+j*13)>.22)rect(c,95+i*89,60+j*75,64,51,['#708b82','#587775','#91a194'][(i+j)%3]!);}poly(c,[[0,0],[250,0],[700,720],[430,720]],'#395f73',ink,0);const points:[number,number][]=[[235,590],[385,490],[620,470],[770,330],[1050,160]];line(c,points,'#1c2e36',15);line(c,points,'#e4b270',7);for(const [x,y] of points)ellipse(c,x,y,9,9,'#e7c880',ink);const k=Math.min(3,Math.floor(t/1.4)%4),f=t/1.4%1;ellipse(c,points[k]![0]+(points[k+1]![0]-points[k]![0])*f,points[k]![1]+(points[k+1]![1]-points[k]![1])*f,17,17,'#f6dfaf',ink,4);rect(c,56,42,295,45,'#172a34');c.fillStyle='#e2d8bb';c.font='bold 20px sans-serif';c.fillText('STORY ROUTE • SCHEMATIC',72,70);}
export function renderSurvival(c:C,shots:Shot[],time:number,width=W,height=H){
 c.save();c.scale(width/W,height/H);rect(c,0,0,W,H,'#182a33');const s=shots.find(x=>time>=x.start&&time<x.end)??shots.at(-1);if(!s){c.restore();return;} const offset=Math.max(0,time-s.start),p=Math.min(1,offset/Math.max(.1,s.end-s.start));
 const t=time;
 if(s.scene==='cycle'||s.scene==='transit'){
   background(c,{...s,location:'street'},t);
   c.save();c.translate(310+p*605,519);
   const bike=s.scene==='cycle',gap=bike?120:278;
   if(!bike){
     rect(c,-386,-240,772,232,'#df923d');rect(c,-386,-84,772,22,ink);
     for(let i=0;i<7;i++)rect(c,-370+i*108,-218,96,113,'#284452');
     for(let i=0;i<3;i++)actor(c,-320+i*215,-108,.27,{...s,action:'observe'},t+i,'Kit');
     glow(c,380,-53,91);
   }
   for(const x of [-gap,gap]){
     c.save();c.translate(x,0);c.rotate(p*10);
     ellipse(c,0,0,61,61,bike?'transparent':ink,ink,11);
     for(let k=0;k<10;k++){c.rotate(.6283);line(c,[[0,0],[55,0]],'#b6c6c8',3);}
     ellipse(c,0,0,10,10,'#deb985');c.restore();
   }
   if(bike){
    line(c,[[-120,0],[-35,-94],[4,0],[-120,0],[-35,-94],[90,-101],[4,0],[90,-101],[120,0]],'#e78937',10);
    line(c,[[90,-101],[84,-137],[54,-137]],ink,9);
    const a=p*15;
    for(const d of [0,Math.PI])line(c,[[-32,-98],[28+Math.sin(a+d)*16,-64],[6+22*Math.cos(a+d),21*Math.sin(a+d)]],ink,18);
    line(c,[[-33,-103],[-4,-188]],'#a54745',57);line(c,[[-5,-182],[12,-139],[62,-138]],'#bd6851',19);
    ellipse(c,1,-231,42,47,'#e1af84',ink,5);ellipse(c,-32,-236,18,36,'#583c39',ink);
    ellipse(c,0,-263,45,19,'#f3be54',ink);ellipse(c,21,-233,4,6,ink);
   }
   c.restore();
 }
 else if(s.scene==='section')sectionView(c,t,p,s);
 else if(s.angle==='map')map(c,s,p*5.599);
 else if(s.angle==='insert'&&/generator|engine|wheel/i.test(s.prop))turbine(c,time,p);

 else{
  c.save();
  const dir=s.index%2?1:-1, phase=dir===1?p:1-p;
  const zoom=(s.angle==='close'?1.25:1.09)+(phase*phase*(3-2*phase))*(s.angle==='wide'?.08:.15);
  c.translate(640+dir*(p-.5)*88,360+Math.sin(t*5)*(s.action==='run'?12:4));c.scale(zoom,zoom);c.translate(-640,-360);
  if(s.location==='train')railway(c,s,t,p);else staged(c,s,t,p);
  if(['street','roof'].includes(s.location)&&s.weather==='night'){
    const strength=Math.max(0,Math.sin(t*6));
    glow(c,935,320,35+strength*120);ellipse(c,935,320,5+strength*6,6,'#fff5ad');
  }
  if(s.angle==='insert'){
    rect(c,-80,-80,1450,880,'#07162bbf');glow(c,640,330,270,'#56a3ac');
    c.save();c.translate(640,350+Math.cos(t*3)*9);c.rotate((p-.5)*.32);if(/light/i.test(s.prop)&&p<.65)glow(c,0,-120,Math.sin(p*20)>0?300:20);prop(c,0,0,s.prop,1.6+.54*(1-Math.exp(-9*p)),t);c.restore();
    c.fillStyle='#ffdf99';c.font='900 32px sans-serif';c.textAlign='center';c.fillText(s.prop.toUpperCase().slice(0,32),640,539,860);
  }
  else if(s.location==='train'&&(s.angle==='wide'||s.angle==='pov')){/* composed by railway */}
  else if(s.angle==='pov'){c.translate(26*Math.sin(t*3),65*(1-p)+16*Math.cos(t*4));poly(c,[[0,730],[145,575],[355,460],[415,535],[250,740]],'#b5794d',ink,5);poly(c,[[1280,730],[1130,575],[920,460],[865,535],[1040,740]],'#b5794d',ink,5);ellipse(c,390,504,38,29,'#d8ad85',ink);ellipse(c,890,504,38,29,'#d8ad85',ink);if(s.prop)prop(c,885,450,s.prop,1,t);}
  else {
   const moving=['walk','run','climb'].includes(s.action),close=s.angle==='close';
   const x=moving?305+p*(s.action==='run'?635:430):640+dir*(close?105:192)+42*Math.sin(p*3);
   const featured=s.cast&&s.cast!=='group'&&(s.cast==='Elder'||s.gesture!=='none');
   if(s.cast&&!close&&!featured){
    const others=s.cast==='group'?['Kit','Mara','Len','Daniel']:[s.cast];
    others.forEach((role,k)=>actor(c,others.length===1?(x<640?932:331):194+k*304,565,(role==='Kit'?.78:.93)*(s.angle==='wide'?.89:1.1),{...s,gesture:'none',action:'observe',prop:''},t+k+.3,role));
   }
   actor(c,featured?705:s.scene==='wash'?540:x,(close?1125:642)-(s.action==='climb'?p*148:0),close?2.7:s.angle==='wide'?.88:1.36,s,t,featured?s.cast:'');
  }
  c.restore();
  if(s.weather==='rain'||s.weather==='snow'||s.weather==='dust'||s.weather==='fog'){for(let i=0;i<90;i++){let x=(rand(i+19)*W+t*(s.weather==='rain'?130:20))%W,y=(rand(i+42)*H+t*(s.weather==='rain'?450:40))%H;if(s.weather==='rain')line(c,[[x,y],[x-10,y+28]],'#b1d2d376',1.5);else ellipse(c,x,y,s.weather==='fog'?30:2.7,s.weather==='fog'?13:2.7,s.weather==='fog'?'#c5d3d00c':'#e2e5d7ac');}}
 }
 const vignette=c.createRadialGradient(640,330,220,640,330,740);vignette.addColorStop(0,'transparent');vignette.addColorStop(1,'#10202c80');c.fillStyle=vignette;c.fillRect(0,0,W,H);
 rect(c,32,28,Math.max(170,s.elapsed.length*13+24),34,'#142931dc');c.font='bold 17px sans-serif';c.fillStyle='#f5deb1';c.fillText(s.elapsed.toUpperCase().slice(0,42),44,51);
 c.fillStyle='white';c.font='bold 34px sans-serif';c.textAlign='center';c.strokeStyle='#061221';c.lineWidth=7;c.lineJoin='round';
 c.strokeText(s.text,640,650,1120);c.fillText(s.text,640,650,1120);
 c.restore();
}

function glow(c:C,x:number,y:number,r:number,color='#ffae42'){
 const g=c.createRadialGradient(x,y,0,x,y,r);
 g.addColorStop(0,color+'b0');g.addColorStop(1,color+'00');c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
}
function dial(c:C,x:number,y:number,r:number,t:number){
 ellipse(c,x,y,r,r,'#122334','#759099',6);
 for(let i=0;i<21;i++){const a=2.5+i*.22;const dx=Math.cos(a)*r,dy=Math.sin(a)*r;
 line(c,[[x+dx*.74,y+dy*.74],[x+dx*.86,y+dy*.86]],i<5?'#ff6848':'#ffe3ac',3);}
 const a=4.5+Math.sin(t*2)*1.32+.05*Math.sin(t*31);
 line(c,[[x,y],[x+Math.cos(a)*r*.7,y+Math.sin(a)*r*.7]],'#ffae4a',6);ellipse(c,x,y,8,8,'#fff4bd');
}
function turbine(c:C,t:number,p:number){
 rect(c,0,0,W,H,'#0c1b30');
 for(let i=0;i<30;i++){rect(c,i*50,0,1,H,'#20314a');rect(c,0,i*50,W,1,'#20314a');}
 c.save();c.translate(640,362);c.scale(.9+.12*p,.9+.12*p);c.translate(-640,-362);
 rect(c,136,207,990,324,'#547280');rect(c,149,218,964,300,'#172532');
 for(let i=0;i<15;i++){rect(c,168+i*63,531,40,13,'#688893');}
 for(let j=0;j<3;j++){
  const x=210+j*113,y=315+44*Math.sin(t*9+j*2);
  rect(c,x,252,92,212,'#733c32');rect(c,x+8,258,76,197,'#f18639');
  rect(c,x+9,y,74,36,'#f9d485');rect(c,x+35,y+36,22,489-y-36,'#8ba5aa');glow(c,x+46,y,85);
 }
 glow(c,665,371,184);
 c.save();c.translate(665,371);c.rotate(t*4);
 ellipse(c,0,0,134,134,'#5a3128','#ffbc55',10);
 for(let i=0;i<10;i++){c.rotate(Math.PI/5);poly(c,[[0,0],[22,-112],[58,-100],[35,-47]],'#ee8735','#ffc76d',3);}
 ellipse(c,0,0,34,34,'#fff5bd','#d67931',8);c.restore();
 dial(c,954,336,83,t);
 for(let i=0;i<4;i++){const x=815+(i*60+t*102)%240;line(c,[[x,438],[x+15,452],[x,466]],'#ffe296',7);}
 c.restore();
 c.textAlign='center';c.font='900 48px sans-serif';c.fillStyle='#ffe1a1';c.fillText('GENERATOR',640,135);
}
function railway(c:C,s:Shot,t:number,p:number){
 const sky=c.createLinearGradient(0,0,0,540);sky.addColorStop(0,'#0a1534');sky.addColorStop(.66,'#507faf');sky.addColorStop(1,'#ffbb85');c.fillStyle=sky;c.fillRect(-100,-100,1480,940);
 glow(c,920,175,175,'#cbeaff');ellipse(c,920,175,55,55,'#ffefcd');
 for(let j=0;j<3;j++){
  const speed=[12,33,86][j]!,span=380-j*72;
  for(let i=-1;i<11;i++){
   const id=i+Math.floor(t*speed/span),x=i*span-t*speed%span,y=55+j*122+rand(id+73*j)*151;
   poly(c,[[x-span,590],[x-83,y+102],[x,y],[x+60,y+94],[x+span,600]],['#648ab0','#345885','#203d65'][j]!,ink,0);
   poly(c,[[x-80,y+99],[x,y],[x+60,y+94],[x+3,y+39],[x-47,y+104],[x-28,y+58]],['#dcecf3','#8db8d7','#5280a0'][j]!,ink,0);
   poly(c,[[x,y],[x+span,600],[x+62,560],[x+16,y+106],[x+49,y+103]],'#0b24464f',ink,0);
  }
 }
 rect(c,-130,515,1540,310,'#142944');
 for(let i=0;i<32;i++)tree(c,i*52-95-t*115%52,540,55+rand(i+Math.floor(t*115/52))*113,'#10283e');
 if(s.angle!=='wide'){
  rect(c,-80,0,1450,77,'#10202f');rect(c,-80,466,1450,344,'#14202b');
  for(const x of [36,760,1195]){rect(c,x,60,39,420,'#132337');rect(c,x,60,6,420,'#c08457');}
  line(c,[[770,468],[770+316*Math.sin(t*3),162]],ink,10);
  rect(c,-70,474,1450,9,'#dc894b');
  for(let i=0;i<4;i++)dial(c,300+i*212,565,68,t+i);
  glow(c,190,385,330);glow(c,1020,524,170);
  if(s.angle==='pov'){
   const x=1010-145*p;line(c,[[987,680],[x,378+75*p]],'#566b79',22);ellipse(c,x,378+75*p,32,32,'#f17b39',ink,5);
   line(c,[[1260,770],[x+35,428+75*p]],'#bc7241',100);ellipse(c,x+7,404+75*p,47,32,'#f0bc88',ink,6);
  }
  return;
 }
 for(let i=0;i<11;i++){
  const x=i*180-180-t*250%180;
  line(c,[[x,505],[x+90,618],[x+180,505],[x+180,740]],'#071629',17);
  rect(c,x,612,182,12,'#071629');
 }
 rect(c,-140,502,1560,15,'#091426');rect(c,-140,499,1560,5,'#bcdfe9');
 const nose=680+290*p;
 c.save();c.translate(nose,Math.sin(t*23)*1.4);
 for(let i=0;i<6;i++){
  const x=-230-i*242;
  rect(c,x-14,465,242,9,'#07192b');rect(c,x,409,230,65,'#15263a');rect(c,x,450,230,12,'#dc6335');rect(c,x,404,226,7,'#cee4e7');
  for(let k=0;k<7;k++){const a=x+11+k*30;rect(c,a,418,21,21,'#ffce77');rect(c,a,422,21,4,'#fff3be');glow(c,a+10,428,32);}
  for(let k=0;k<4;k++){const a=x+26+k*57;ellipse(c,a,485,14,14,'#0e1726','#637383',3);line(c,[[a,485],[a+11*Math.cos(t*16),485+11*Math.sin(t*16)]],'#dcab78',4);}
 }
 poly(c,[[-54,406],[0,406],[40,454],[40,478],[-54,478]],'#cb5734');
 poly(c,[[-41,413],[-6,413],[13,437],[-41,437]],'#ffe09d');
 poly(c,[[37,455],[520,369],[520,514],[37,466]],'#ffe4a641',ink,0);glow(c,40,459,115);ellipse(c,40,459,9,7,'#fffdde');
 for(let i=0;i<22;i++){const f=(i/22+t*.68)%1;c.globalAlpha=.55*(1-f);ellipse(c,-130-f*452,399-Math.sqrt(f)*83+13*Math.sin(i),9+f*65,8+f*29,'#c0d7e2');}
 c.restore();
 for(let i=0;i<9;i++)tree(c,i*245-320-t*510%245,815,195+rand(i+Math.floor(t*510/245))*135,'#081528');
}

// Persistent environmental changes are driven by the story timeline, including on seek.
function environment(c:C,s:Shot,t:number,p:number){
 const indoor=['warehouse','apartment','shelter','tunnel'].includes(s.location);
 const progress=s.progress+p*.025;
 if(s.theme==='flood'&&!indoor){
  const y=(s.location==='roof'?476:607)-progress*130;
  const g=c.createLinearGradient(0,y,0,790);g.addColorStop(0,'#4998b7cd');g.addColorStop(1,'#092c48');c.fillStyle=g;c.fillRect(-100,y,1500,800-y);
  for(let j=0;j<40;j++){
   const x=(rand(j+311)*1560+t*(35+rand(j)*80))%1560-140,h=y+rand(j+77)*220;
   line(c,[[x,h],[x+28,h+Math.sin(t*3+j)*5],[x+55,h]],j%3?'#b4dfee8c':'#203c56',3);
  }
  for(let i=0;i<4;i++){const x=(i*426+t*92)%1650-180;line(c,[[x,y+43+i*17],[x+84,y+38+i*17+Math.sin(t*4)*9]],'#895c42',13);}
  if(Math.sin(t*1.6)>.985)rect(c,0,0,W,H,'#cdefff44');
 }else if(s.theme==='heat'&&!indoor){
  rect(c,0,0,W,H,'#fb6c242f');glow(c,940,175,362);ellipse(c,940,175,74,74,'#fff3b0');
  for(let i=0;i<56;i++){
   const x=(rand(i+411)*1600+t*310)%1600-265,y=410+rand(i+135)*261;
   line(c,[[x,y],[x+150,y+7*Math.sin(i+t*4)]],'#ffd29a66',3);
  }
  poly(c,[[0,570],[300+progress*372,531],[1024,720],[0,720]],'#3221316f',ink,0);
 }else if(s.theme==='ice'&&!indoor){
  rect(c,0,0,W,H,'#78baff47');
  for(let i=0;i<110;i++){
   const x=1400-(rand(i)*1580+t*(190+rand(i)*220))%1580,y=(rand(i+255)*820+t*152)%820-60;
   line(c,[[x,y],[x-13,y+7]],'#edfaffb8',1+i%4);
  }
  for(let i=0;i<14;i++){const x=i*100;poly(c,[[x,0],[x+76,0],[x+22,55+rand(i)*140*progress]],'#c6ecffae',ink,0);}
 }else if(s.theme==='shelter'&&indoor){
  if(s.room&&s.room!=='hatch'){bunker(c,s,t);return;}
  if(s.location==='shelter'){
   rect(c,0,0,W,720,'#132633');
   for(let i=0;i<11;i++){rect(c,120*i,0,6,720,'#314655');rect(c,0,86*i,1280,3,'#273945');}
   for(let i=0;i<4;i++)line(c,[[0,107+i*24],[380,107+i*24],[460,25+i*24],[1280,25+i*24]],i%2?'#827466':'#546477',16);
  }
  const x=893,y=371;
  ellipse(c,x,y,187,187,'#334b58','#778b8f',15);
  ellipse(c,x,y,153,153,'#101f2d','#506976',17);
  c.save();c.translate(x,y);c.rotate(p*2.2);
  for(let i=0;i<6;i++){c.rotate(Math.PI/3);line(c,[[0,0],[116,0]],'#be6946',13);}
  ellipse(c,0,0,116,116,'transparent','#e28050',15);ellipse(c,0,0,23,23,'#eea872');c.restore();
  glow(c,890,138,176+Math.sin(t*6)*111,'#ff4422');rect(c,864,123,52,25,'#ffa264');
 }else if(s.theme==='dark'){
  rect(c,0,0,W,H,'#06132899');
  const x=640+390*Math.sin(t*1.3);glow(c,x,353+93*Math.sin(t*2),242,'#fdd78b');
  poly(c,[[600,720],[x-120,339],[x+120,339],[654,720]],'#fff5b51f',ink,0);
 }
}

function bunker(c:C,s:Shot,t:number){
 rect(c,-80,-80,1440,870,'#101e2c');
 for(let i=0;i<11;i++){
  const x=i*126;
  rect(c,x,0,119,542,i%2?'#243949':'#203446');
  for(let j=1;j<6;j++)ellipse(c,x+9,j*85,3,3,'#536574');
  line(c,[[640+(x-640)*.68,542],[x,765]],'#304657',4);
 }
 for(let i=0;i<4;i++){
  const y=35+i*13;
  line(c,[[0,y],[330,y],[410,y+66],[1300,y+66]],i===1?'#ba6747':'#617887',9);
 }
 for(const x of [174,710,1100]){
  glow(c,x,155,224,'#ffd991');rect(c,x-83,144,166,10,'#fff2cd');
  poly(c,[[x-76,154],[x+76,154],[x+258,593],[x-260,593]],'#ffe2ae10',ink,0);
 }
 if(s.room==='exchange'){
  rect(c,90,198,1100,335,'#533d32');rect(c,110,220,1060,285,'#231d24');
  for(let i=0;i<14;i++){
   const x=145+i*76;
   rect(c,x-20,234,40,234,'#49383a');
   for(let j=0;j<5;j++)ellipse(c,x,259+j*44,10,10,'#17171e','#c08d5e',4);
   if(i%2)line(c,[[x,259],[x+17,413+12*Math.sin(t+i)],[x-35,450],[x-76,347]],i%3?'#dc693c':'#438995',6);
   if((i+Math.floor(t*5))%4===0)glow(c,x,258,47);
  }
  rect(c,425,166,430,420,'#172234');rect(c,449,187,382,379,'#102832');
  glow(c,640,340,242,'#14d4f5');prop(c,640,390,'crystal',1.65,t);
  for(const x of [461,810])rect(c,x,193,20,367,'#a1faff33');
 }else if(s.room==='desk'||s.room==='mess'){
  const food=s.room==='mess';
  rect(c,185,196,910,244,food?'#723829':'#755637');
  for(let i=0;i<6;i++){
   const x=220+148*i;
   if(food){rect(c,x,225,92,135,'#ac5d36');ellipse(c,x+46,272,12,12,'#f1b951');rect(c,x-16,356,137,16,'#d09562');}
   else{c.save();c.translate(x+36,290+i%2*40);c.rotate(.18*Math.sin(i*14));prop(c,0,0,i%2?'photo':'note',.78,t);c.restore();}
  }
  poly(c,[[154,408],[1126,408],[1300,605],[-20,605]],'#a46940');rect(c,0,605,1280,42,'#573428');
  for(let i=0;i<5;i++){const x=194+i*219;ellipse(c,x,528,91,18,'#4f291c77');prop(c,x,464,food?'cup':i===2?'phone':'note',.83,t);}
  glow(c,578,304,340,'#ffb343');
 }else if(s.room==='glass'){
  rect(c,125,135,1030,420,ink);rect(c,139,148,1000,382,'#ffc892');
  ellipse(c,858,252,67,67,'#fff6c6');
  for(let i=0;i<9;i++){
   const x=143+i*110,y=343+64*rand(i);
   rect(c,x,y,110,530-y,'#ab5f48');poly(c,[[x,y],[x+53,y-62],[x+110,y]],'#673748');
   for(let j=0;j<3;j++)rect(c,x+13+j*31,y+16,18,39,'#ffdb90');
  }
  for(let i=0;i<3;i++){const x=269+i*329+50*Math.sin(t);poly(c,[[x,149],[x+50,149],[x-90,528],[x-140,528]],'#fff8df4f',ink,0);}
  rect(c,636,149,14,385,ink);rect(c,138,313,1000,14,ink);glow(c,850,230,266);
 }else
 if(s.room==='bunks'){
  for(let j=0;j<3;j++)for(let k=0;k<3;k++){
   const x=49+j*409,y=248+k*136;
   rect(c,x,y-59,10,156,'#7f8e90');rect(c,x+356,y-59,10,156,'#738487');rect(c,x,y+47,360,12,'#75919c');
   rect(c,x+10,y+22,345,24,'#ceb391');ellipse(c,x+57,y+11,38,16,'#ddd2b7');
   ellipse(c,x+71,y-1,25,20,'#bf865e',ink);line(c,[[x+73,y-1],[x+83,y-1]],ink,2);
   const h=4*Math.sin(2*t+j+k);
   poly(c,[[x+88,y+20],[x+109,y-22+h],[x+170,y-27+h],[x+214,y-14],[x+330,y-8],[x+348,y+27]],j%2?'#476e73':'#53687c');
  }
 }else if(s.room==='stores'){
  for(let j=0;j<3;j++)for(let k=0;k<8;k++){
   const x=48+k*87,y=230+j*125;
   rect(c,x,y+83,90,12,'#879596');
   if(rand(j*8+k)<s.progress*.6)continue;
   rect(c,x+4,y,73,82,k%3?'#a67143':'#85916b');rect(c,x+4,y+9,73,9,'#d1b177');rect(c,x+21,y+33,43,21,'#eee0b4');
  }
  for(let i=0;i<2;i++){
   const x=810+i*192;
   rect(c,x,224,176,340,'#628697');ellipse(c,x+88,224,88,26,'#abc4ca');ellipse(c,x+88,564,88,23,'#395565');
   rect(c,x+69,252,38,281,ink);const h=240*(1-s.progress*.8)+4*Math.sin(t*3);rect(c,x+74,528-h,27,h,'#56dadd');
   for(let j=0;j<9;j++)rect(c,x+106,272+j*30,21,3,'#aed3d8');
  }
 }else if(s.room==='air'){
  for(const x of [290,886]){
   ellipse(c,x,381,182,182,'#0c1722','#728991',16);
   c.save();c.translate(x,381);c.rotate(t*3);
   for(let i=0;i<6;i++){c.rotate(Math.PI/3);poly(c,[[0,0],[52,-141],[112,-101],[64,-28]],'#4e727e');}
   c.restore();ellipse(c,x,381,36,36,'#cb724c',ink,7);
   for(let i=-4;i<=4;i++){const h=Math.sqrt(170**2-(i*36)**2);rect(c,x+36*i,381-h,5,2*h,'#869ba7');}
  }
  for(let i=0;i<44;i++)rect(c,(rand(i)*1480+t*410)%1480-140,180+rand(77+i)*378,44,3,'#e1fcff66');
 }else{
  rect(c,141,225,985,302,'#081622');rect(c,110,516,1060,37,'#996345');
  for(let j=0;j<3;j++){
   const x=177+j*317;rect(c,x,257,286,185,'#15393c');
   for(let k=0;k<8;k++)rect(c,x+12,270+k*22,264,1,'#29555b');
   for(let k=0;k<64;k++){
    const h=5+Math.abs(Math.sin(k*.3+t*6+j)*Math.cos(k*.06+t))*61;
    rect(c,x+15+k*4,347-h,2,h*2,j===1?'#ffb562':'#7af0ce');
   }
   for(let k=0;k<10;k++)ellipse(c,x+20+k*25,473,6,6,Math.sin(t*5+k)>.4?'#ffb861':'#447173');
  }
  glow(c,660,355,206,'#4bbba2');
 }
}
function staged(c:C,s:Shot,t:number,p:number){
 const drift=(p-.5)*48;
 if(s.scene==='bakery'){
  const sky=c.createLinearGradient(0,0,0,600);sky.addColorStop(0,'#855262');sky.addColorStop(1,'#ffce84');c.fillStyle=sky;c.fillRect(-90,-90,1500,900);
  ellipse(c,1010+drift,214,88,88,'#ffda97');glow(c,1010+drift,214,250);
  for(let i=0;i<12;i++){const x=i*148-160+drift,y=215+rand(i)*88;
   building(c,x,y,146,395,'#535366',true,i);poly(c,[[x-5,y],[x+69,y-98],[x+152,y]],'#443448');}
  rect(c,-100,508,1580,330,'#65535a');
  for(let i=0;i<8;i++)line(c,[[-100,520+i*33],[1480,520+i*33]],'#473e49',3);
  rect(c,105,38,852,490,'#a95d40');
  for(let j=0;j<13;j++)for(let i=0;i<9;i++)rect(c,108+i*93+j%2*32,43+j*36,89,31,'#bb7050');
  rect(c,139,115,780,375,ink);
  for(let i=0;i<5;i++){const x=156+i*152;rect(c,x,158,138,316,'#ffb45c');
    for(let j=0;j<3;j++){rect(c,x,307+j*68,138,12,'#653f32');for(let k=0;k<3;k++)ellipse(c,x+24+45*k,296+j*68,20,11,'#bf6831','#743f29',2);}}
  rect(c,599,170,170,355,'#492e2c');rect(c,615,212,135,200,'#78473a');ellipse(c,741,426,7,7,'#ffcf85');
  for(let i=0;i<16;i++){const x=109+i*53;rect(c,x,142,53,57+Math.sin(t*2+i*.6)*5,i%2?'#e8c48e':'#a13936');}
  rect(c,289,56,462,78,'#402d31');c.fillStyle='#ffe8ab';c.font='bold 54px serif';c.textAlign='center';c.fillText('BAKERY',520,114);
  for(let j=0;j<3;j++)rect(c,530-24*j,518+25*j,310+48*j,20,'#bd9074');
  glow(c,355,301,223);return;
 }
 if(s.scene==='passage'){
  rect(c,-90,-90,1500,900,'#0b1724');
  for(let i=0;i<8;i++){
   const k=Math.pow(.72,i-p),x=640-700*k,y=340-380*k;
   line(c,[[x,340+380*k],[x,y],[1280-x,y],[1280-x,340+380*k]],'#335365',42*k);
   line(c,[[x,340+380*k],[1280-x,340+380*k]],'#486579',9*k);
   rect(c,640-115*k,y,230*k,12*k,'#fff4b7');glow(c,640,y,113*k);
  }return;
 }
 if(s.scene==='wash'){
  rect(c,-100,-100,1500,900,'#284752');
  for(let i=0;i<18;i++)for(let j=0;j<10;j++)rect(c,i*78-36,j*78-30,75,75,(i+j)%3?'#48727a':'#547e81');
  rect(c,366,78,568,415,ink);rect(c,378,91,544,388,'#96bab9');
  for(let i=0;i<4;i++)line(c,[[400+i*63+drift,460],[658+i*63+drift,111]],'#c1e1da88',23);
  rect(c,420,62,460,16,'#ffffdb');glow(c,650,72,275);
  rect(c,125,511,1040,237,'#223f49');ellipse(c,643,514,309,55,'#b9d4cb',ink);
  line(c,[[633,523],[633,432],[689,432],[689,458]],'#405864',21);
  line(c,[[689,459],[690,525]],'#9adfea',6);
  ellipse(c,690,525,10+7*Math.sin(t*16),4,'transparent','white',2);
  prop(c,236,244,'radio',1.13,t);prop(c,1018,462,'bottle',.8,t);return;
 }
 if(s.scene==='booth'||s.scene==='line'){
  rect(c,-100,-100,1520,920,'#152433');
  for(let i=0;i<13;i++){const x=i*112-70;rect(c,x,0,102,540,'#293947');
    for(let j=0;j<14;j++)rect(c,x+8,60+j*31,84,4,'#17232e');}
  rect(c,169,112,937,374,'#091522');rect(c,186,130,902,335,'#3e6066');
  for(let i=0;i<9;i++)tree(c,222+i*103+drift,454,117+rand(i)*181,'#1f3945');
  for(let i=0;i<3;i++)rect(c,368+i*257,122,17,353,ink);
  rect(c,56,459,1174,152,'#6c4736');rect(c,56,450,1174,17,'#be8660');
  for(const x of [280,990]){glow(c,x,355,210);prop(c,x,372,s.scene==='line'?'phone':'radio',1.2,t);}
  for(let i=0;i<25;i++)rect(c,433+i*16,435,11,-Math.abs(Math.sin(i+t*6)*68),'#99e9c5');
  return;
 }
 background(c,s,t);environment(c,s,t,p);
}
function sectionView(c:C,t:number,p:number,s:Shot){
 rect(c,0,0,W,H,'#101c2a');
 for(let i=0;i<25;i++)tree(c,i*56-20+p*12,177,67+rand(i)*94,'#304859');
 for(let j=0;j<14;j++)rect(c,0,180+j*37,W,32,j%2?'#493b38':'#403637');
 rect(c,125,358,1030,58,ink);
 for(const x of [112,795]){
  rect(c,x+96,109,65,291,ink);
  for(let i=0;i<13;i++)rect(c,x+103,124+18*i,51,5,'#bd936e');
  rect(c,x,246,372,284,ink);rect(c,x+10,256,352,264,x===112?'#985b38':'#285066');
  for(let j=0;j<2;j++){
   const y=366+126*j;rect(c,x+9,y,354,10,ink);glow(c,x+176,y-80,104,x===112?'#ffbe53':'#6ecdeb');
   for(let k=0;k<3;k++)actor(c,x+55+k*96,y,.26,{...s,action:'walk',gesture:'none',prop:''},t+k);
  }
 }
 for(let i=0;i<5;i++){const x=490+((t*139+i*62)%300);glow(c,x,388,31);ellipse(c,x,388,5,5,'#fff3ae');}
}
