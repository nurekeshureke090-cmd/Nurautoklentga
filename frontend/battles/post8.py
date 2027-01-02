from PIL import Image,ImageDraw,ImageFont,ImageFilter,ImageChops
import numpy as np,math,random,sys,os,time
from math import *
W,H=896,504
font='/usr/share/fonts/truetype/artifacts/'
def title(sz):return ImageFont.truetype(os.getenv('ALESIA_TITLE_FONT',font+'cormorant-garamond/CormorantGaramond_700Bold.ttf'),sz)
def sans(sz):return ImageFont.truetype(os.getenv('ALESIA_LABEL_FONT',font+'inter/Inter_700Bold.ttf'),sz)
def sat(v):return min(1,max(0,v))
yy,xx=np.mgrid[:H,:W];x=(xx-W*.5)/W;y=yy/H
vign=np.uint8(255*np.clip((x**2*1.2+(y-.5)**2*.95)*.67+np.clip((y-.66)*1.44,0,.47),0,.83))
edge=Image.fromarray(vign)
glare=Image.fromarray(np.uint8(255*np.exp(-((x-.38)**2+(y+.09)**2)*5)))
rng=np.random.default_rng(87)
haze=Image.fromarray(rng.integers(0,255,(12,32),dtype=np.uint8)).resize((W*2,H),3).filter(ImageFilter.GaussianBlur(17))
gold=(255,207,124);white=(255,246,220)
import json
# billowing noise sprite atlas for projected plumes
atlas=[]
for k in range(18):
 g=np.zeros((128,128))
 for n,amp in [(6,.6),(13,.34),(29,.21),(72,.085)]:
  a=Image.fromarray(np.uint8(rng.random((n,n))*255)).resize((128,128),3)
  g+=amp*(np.asarray(a)/255-.5)
 v,w=np.mgrid[-1:1:128j,-1:1:128j]
 atlas.append(Image.fromarray(np.uint8(255*np.clip((1-v*v-w*w+g*1.65)*1.2,0,1)*np.clip((1-v*v-w*w)*2,0,1))))
def plume(i,lay):
 t=i/24
 anchors=json.load(open('frames/%04d.json'%i))
 overview=5.6<=t<18.3 or 53.4<=t<56.2
 for j,(x0,y0,x1,y1) in enumerate(anchors):
  if abs(x0-.5)>1 or y0<=0:continue
  if not overview and (9.8<=t<18.3 or 23<=t<26.7 or t>=56.2):continue
  if overview and j==3:continue
  if overview and .02<x0<.98 and y0<.93:
   d=ImageDraw.Draw(lay)
   for l in range(8):
    px=x0*W+4*sin(l*2.4);py=y0*H+sin(3*l)
    h=(6+6*sin(l*4+t*19)+2*cos(t*15+l))*(1.15-l*.065)
    d.polygon([(px-2,py),(px+2+1.5*cos(16*t+l),py-h),(px+2,py)],fill=(255,98+17*l,28+15*l,215))
  for k in range(floor(t*6)-17,floor(t*6)+1):
   a=(t*6-k)/18
   size=min(165,int((.055+.247*a)*H*min(1.4,hypot(1.78*(x1-x0),y1-y0))))
   if size<2:continue
   u=a*.94+(0 if overview else .27)
   x=round(W*(x0+(x1-x0)*u)+size*.12*sin(j*7+k*2.3+t))-size//2
   y=round(H*(y0+(y1-y0)*u))-size//2
   if not overview and y+size*.5>H*.42:continue
   if y+size<0 or x+size<0 or x>W:continue
   m=atlas[(k*7+j)%18].resize((size,size),2)
   strength=(.32 if overview else .23)*sin(pi*a)**.65
   if not overview:strength*=sat((.42-(y+size*.5)/H)*12)
   value=int(38+a*50+11*sin(k*3.6))
   stamp=Image.new('RGBA',m.size,(value,value-2,value-3))
   stamp.putalpha(m.point(lambda p:p*strength))
   lay.alpha_composite(stamp,(x,y))
 if 26.7<=t<30 or 39.5<=t<50.3:
  for j in range(21):
   phase=(t*.78+j*.576)%1
   x0=int(W*((j*.717+.042*t)%1));y0=int(H*(.75+.12*sin(4*j)-.085*phase-.22*x0/W))
   size=int(32+phase*104)
   stamp=Image.new('RGBA',(size,size),(169,149,121))
   stamp.putalpha(atlas[j%18].resize((size,size)).point(lambda a:a*.16*sin(phase*pi)))
   lay.alpha_composite(stamp,(x0-size//2,y0-size//2))
def draw(i,im):
 t=i/24
 im=Image.composite(Image.new("RGB",im.size,(6,11,18)),im,edge.resize(im.size))
 lay=Image.new('RGBA',(W,H));d=ImageDraw.Draw(lay)
 plume(i,lay)
 if 9.8<=t<18.3:
  inner=t<14.8
  u=(t-9.8)/5 if inner else (t-14.8)/3.5
  rad,h,l,radius=(24,28+13*u,40,15) if inner else (28,62,34,22)
  a=.138*t;dist=hypot(rad,h-3)
  def proj(b):
   x,y=radius*1.1*cos(b),radius*.89*sin(b)
   f=x*cos(a)+y*sin(a);w=y*cos(a)-x*sin(a)
   k=W*l/36/(dist-(rad*f-2*(h-3))/dist)
   return (W/2+w*k,H/2+k*((h-3)*f+2*rad)/dist)
  pts=[proj(1.76-tau*k/180) for k in range(1+int(180*sat(u*1.55)))]
  if len(pts)>1:
   d.line(pts,fill=(255,210,109,218),width=3)
   cx,cy=pts[-1];d.ellipse((cx-4,cy-4,cx+4,cy+4),fill=white)
  d.text((W/2,64),('I    /    INNER WALL' if inner else 'II    /    OUTER WALL'),fill=white,font=sans(16),anchor='mm',stroke_width=2,stroke_fill=(29,22,18,185))
 if 5.6<=t<9.8:
  k=sat((t-5.6)*2.3)*sat((9.8-t)*2.7)
  d.text((W/2,334+10*(1-k)),'A L E S I A',fill=(*white,int(255*k)),font=title(72),anchor='mm',stroke_width=1,stroke_fill=(18,14,10,int(k*125)))
  d.line((448-121*k,384,448+121*k,384),fill=(*gold,int(255*k)),width=2)
  d.text((448,407),'G A U L     /     5 2   B C',fill=(*white,int(k*255)),font=sans(16),anchor='mm')
 for a,b,tag,name in [(18.4,22.8,'GALLIC FORCES','The relief army'),(23,26.6,'ROMAN COMMAND','Julius Caesar'),(27,29.94,'THE WEAK POINT','Northern slope'),(39.7,43.5,'COUNTERATTACK','Roman cavalry'),(56.25,59.85,'THE SURRENDER','Vercingetorix')]:
  if a<=t<b:
   f=sat((t-a)*3)*sat((b-t)*3);ox=59-14*(1-f)
   d.line((ox-12,374,ox-12,374+62*f),fill=(*gold,int(255*f)),width=3)
   for h,txt,ft,c in [(372,tag,sans(13),gold),(385,name,title(39),white)]:
    d.text((ox,h),txt,font=ft,fill=(*c,int(f*255)),stroke_width=1,stroke_fill=(16,14,12,int(130*f)))
 if t>=56.25:
  d.text((852,486),'Head scan adapted from Infinite by Lee Perry-Smith  ·  CC BY 3.0',font=sans(10),fill=white,anchor='rs',stroke_width=1,stroke_fill='black')
 lay=lay.resize(im.size,Image.Resampling.BICUBIC)
 im.paste(lay,mask=lay.getchannel('A'))
 return im
from pathlib import Path
import subprocess as sp
def encode(start):
 fx='format=yuv420p,hqdn3d=2:2:1:1,eq=contrast=1.01:saturation=0.82,hqdn3d=3:2.4:2.2:2,unsharp=5:5:0.56:3:3:0'
 if start==0:fx+=',fade=t=in:d=0.26'
 if start==1392:fx+=',fade=t=out:st=1.15:d=0.84'
 out=Path('v8-reels/%04d.mp4'%start)
 tmp=out.with_suffix('.tmp.mp4')
 with sp.Popen(['ffmpeg','-nostdin','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-video_size','1920x1080','-framerate','24','-i','-','-filter_threads','2','-vf',fx,'-an','-c:v','libx264','-threads','2','-crf','16','-maxrate','9300k','-bufsize','10500k','-preset','medium','-bf','0','-video_track_timescale','24000',str(tmp)],stdin=sp.PIPE) as ff:
  dispose=[]
  for i in range(start,start+48):
   p=Path('frames/f%04d.png'%i)
   ready=Path(str(p)+'.done')
   while not ready.exists():time.sleep(.2)
   im=Image.open(p).convert('RGB')
   assert im.size==(1920,1080)
   ff.stdin.write(draw(i,im).tobytes())
   dispose.extend((p,ready,Path('frames/%04d.json'%i)))
  ff.stdin.close()
  if ff.wait():raise RuntimeError(start)
 assert sp.check_output(['ffprobe','-v','error','-select_streams','v:0','-count_frames','-show_entries','stream=nb_read_frames','-of','csv=p=0',str(tmp)]).strip()==b'48'
 tmp.replace(out)
 print(start,flush=True)
 if os.getenv('ALESIA_PIPE'):
  for f in dispose:f.unlink()
if __name__=='__main__':
 for start in (list(map(int,sys.argv[1:])) if len(sys.argv)>1 else range(0,1440,48)):encode(start)
