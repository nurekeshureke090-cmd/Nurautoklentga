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
def draw(i,im):
 t=i/8
 im=Image.composite(Image.new("RGB",im.size,(6,11,18)),im,edge.resize(im.size))
 im=ImageChops.screen(im,Image.merge('RGB',[glare.point(lambda k:k*.22),glare.point(lambda k:k*.115),glare.point(lambda k:k*.04)]).resize(im.size))
 lay=Image.new('RGBA',(W,H));d=ImageDraw.Draw(lay)
 # Animated atmospheric particulate
 if not (5.6<=t<18.3 or 53.4<=t<56.2):
  xs=int(102+t*11)
  fog=ImageChops.multiply(haze.crop((xs,0,xs+W,H)),Image.fromarray(np.uint8(88*np.exp(-((y-.79)*4.1)**2))))
  im=Image.composite(Image.new('RGB',im.size,(226,172,102)),im,fog.resize(im.size))
  R=random.Random(389)
  for j in range(68):
   x0=(R.random()*W+t*R.uniform(22,84))%W
   y0=(R.random()*H-t*R.uniform(11,37)+sin(t*2+j)*9)%H
   d.ellipse((x0,y0,x0+j%3,y0+j%3),fill=(255,204,116,int(110*(.6+.4*sin(j+t*3)))))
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
 for a,b,tag,name in [(18.4,22.8,'GALLIC FORCES','The relief army'),(23,26.6,'ROMAN COMMAND','Julius Caesar'),(29.4,33,'THE WEAK POINT','Northern slope'),(39.7,43.5,'COUNTERATTACK','Roman cavalry'),(56.25,59.85,'THE SURRENDER','Vercingetorix')]:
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
for i in range(*map(int,sys.argv[1:])):
 p='frames/f%04d.png'%i
 while i<479 and not os.path.exists('frames/f%04d.png'%(i+1)):time.sleep(.22)
 while True:
  try:im=Image.open(p).convert('RGB');break
  except (FileNotFoundError,OSError,SyntaxError,ValueError):time.sleep(.3)
 draw(i,im).save('post/%04d.png'%i,compress_level=1)
