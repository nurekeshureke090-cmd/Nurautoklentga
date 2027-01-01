import bpy,sys,os,time,random
from mathutils import Vector as V,Matrix
from math import *
bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene
r=s.render;r.engine='CYCLES';s.cycles.samples=1;s.cycles.use_denoising=False;s.cycles.max_bounces=0;r.use_persistent_data=True
r.resolution_x=896;r.resolution_y=504;r.resolution_percentage=100;r.image_settings.file_format='PNG';r.image_settings.compression=8
s.view_settings.view_transform='AgX';s.view_settings.look='AgX - Medium High Contrast'
def add(n,data):
 o=bpy.data.objects.new(n,data);s.collection.objects.link(o);return o
cam=s.camera=add('Lens',bpy.data.cameras.new('Eye'))
sun=add('Dawn',bpy.data.lights.new('Day','SUN'));sun.data.energy=8;sun.data.angle=.002;sun.data.color=(1,.76,.48)
sun.rotation_euler=V((-.72,.51,-.74)).to_track_quat('-Z','Y').to_euler()
s.world=bpy.data.worlds.new('Air');s.world.color=(1.7,1.39,1.03)
M=bpy.data.materials.new('Bronze');M.use_nodes=True;N=M.node_tree.nodes;L=M.node_tree.links
def node(kind,**kw):
 a=N.new('ShaderNode'+kind)
 for k,v in kw.items():a.inputs[k].default_value=v
 return a
def link(a,b,i=0,j=0):L.new(a.outputs[j],b.inputs[i])
attr=node('VertexColor');attr.layer_name='paint'
noise=node('TexNoise',Scale=7,Detail=3);link(node('NewGeometry'),noise,0)
tex=node('MixRGB');tex.blend_type='MULTIPLY';tex.inputs[0].default_value=.64;link(attr,tex,1);link(noise,tex,2)
amb=node('MixRGB');amb.blend_type='MULTIPLY';amb.inputs[0].default_value=1;amb.inputs[2].default_value=(.26,.33,.49,1);link(tex,amb,1)
diff=node('BsdfDiffuse');link(tex,diff)
glow=node('Emission');link(amb,glow)
both=node('AddShader');link(diff,both);link(glow,both,1)
air=node('Emission',Color=(1.7,1.39,1.03,1));mix=node('MixShader')
mist=node('MapRange');mist.inputs[1].default_value=1;mist.inputs[2].default_value=55;mist.inputs[4].default_value=.88;link(node('CameraData'),mist,0,2)
link(mist,mix);link(both,mix,1);link(air,mix,2);link(mix,N['Material Output'])
X=V((1,0,0));Y=V((0,1,0));Z=V((0,0,1));O=V((0,0,0))
iron=0x75828b;dark=0x26222a;gold=0xe0a44f;hide=0x683424;skin=0xc6805b;red=0xae1816;blue=0x175260
def start():
 global verts,tris,colors
 verts=[];tris=[];colors=[]
def rings(rows,c):
 base=len(verts);n=len(rows[0])
 for j,row in enumerate(rows):
  verts.extend(row);colors.extend(bytes([c>>16,c>>8&255,c&255,255])*n)
  if j:
   for i in range(n):
    a=base+i;b=base+(i+1)%n;tris.extend([(a,b,a+n),(b,b+n,a+n)])
   base+=n
def tube(a,b,r,c,top=None,n=8):
 a=V(a);b=V(b);w=(b-a).normalized();x=w.orthogonal().normalized();y=w.cross(x);q=r if top==None else top
 v=[x*cos(i*tau/n)+y*sin(i*tau/n) for i in range(n)]
 rings([[a]*n,[a+p*r for p in v],[b+p*q for p in v],[b]*n],c)
def lathe(p,profile,c,n=14):
 rings([[V(p)+V((a*cos(i*tau/n),b*sin(i*tau/n),z)) for i in range(n)] for z,a,b in profile],c)
def egg(p,a,b,h,c,n=10):
 lathe(p,[(h*sin(t*pi/6),a*cos(t*pi/6),b*cos(t*pi/6)) for t in range(-3,4)],c,n)
def finish(name,smooth=True):
 m=bpy.data.meshes.new(name);m.from_pydata(verts,[],tris);m.materials.append(M)
 import numpy as np
 col=m.color_attributes.new(name='paint',type='BYTE_COLOR',domain='POINT')
 col.data.foreach_set('color_srgb',np.array(colors,dtype='f')/255)
 if smooth:m.polygons.foreach_set('use_smooth',np.ones(len(tris),dtype=bool))
 m.update();return m
def place(m,p=(0,0,0),a=0,k=1):
 ob=add(m.name,m);ob.location=p;ob.rotation_euler.z=a;ob.scale=(k,)*3;return ob
def shield(p,roman,tilt):
 y=Y*cos(tilt)+Z*sin(tilt);z=Z*cos(tilt)-Y*sin(tilt)
 if roman:
  def loc(i,h):return p+y*(.328*i)+z*h-X*(i*i*.11)
  for a,b,c in [(-.538,-.512,gold),(-.512,.512,red),(.512,.538,gold)]:
   rings([[loc(i*.1,h) for i in list(range(-10,11))+list(range(10,-11,-1))] for h in (a,b)],c)
  for i in (-1,1):
   tube(loc(i,-.53),loc(i,.53),.014,gold)
   for j in (-1,1):
    for l in range(3):
     a=loc(.15*j,i*(.08+l*.072))+X*.008
     tube(a,loc((.88-l*.13)*j,i*(.24+l*.085))+X*.01,.028,gold,.004)
 else:
  tube(p-X*.04,p,.44,blue,n=28)
  for i in range(20):
   a=i*pi/10;b=a+pi/10
   tube(p+(y*sin(a)+z*cos(a))*.44,p+(y*sin(b)+z*cos(b))*.44,.016,gold)
   if i%2==0:tube(p+(y*sin(a)+z*cos(a))*.11,p+(y*sin(b)+z*cos(b))*.36,.027,gold,.003)
 egg(p,.09,.115,.115,iron);egg(p+X*.064,.04,.064,.064,gold)
def warrior(roman,t,mode='fight',chief=False,lod=False):
 start();cloth=red if roman else blue
 run=mode=='run';fight=mode=='fight';rider=mode=='ride';kneel=mode=='kneel'
 v=sin(t);strike=max(0,cos(t))**2 if fight else 0
 wind=max(0,-sin(t))**2 if fight else 0
 back=max(0,cos(t-pi-.5))**4 if fight else 0
 guard=max(0,-cos(t))**3 if fight else 0
 height=.94+(.085*abs(v) if run else .015*v)-.078*fight-.07*back-.048*strike-.38*kneel
 hip=Z*height+X*(strike*.12-.09*back-.047*wind)
 for j in [-1,1]:
  thigh=hip+Y*(.107*j)
  foot=V(((.41*j*v if run else j*(.31 if fight else .13)),.175*j,.09+(.25*max(0,j*cos(t)) if run else 0)))
  knee=(foot+thigh)*.5+X*(.12+(.135*max(0,j*cos(t)) if run else .07*fight))
  if rider:foot=V((.06,j*.37,.25));knee=V((.26,j*.36,.61))
  if kneel:knee=V((.39,.13*j,.11));foot=V((-.31,.13*j,.08))
  tube(thigh,knee,.117,skin if roman else hide,.082);egg(knee,.084,.08,.089,skin if roman else hide)
  tube(knee,foot,.083,skin if roman else dark,.046);tube(foot,foot+(knee-foot)*.64,.056,hide,.081)
  egg(foot+X*.053-Z*.027,.143,.072,.066,hide)
  if not lod:
   for i in (.12,.38,.57):tube(foot+(knee-foot)*i,foot+(knee-foot)*(i+.06),.064+i*.038,0xb7733e)
 chest=hip+X*(.052+.119*strike+.115*kneel-.077*back+.061*run)+Z*.36
 lathe(hip,[(-.21,.17,.246),(.02,.129,.168),(.35,.17,.23),(.47,.10,.15)],cloth)
 if not lod:
  for i in range(15):
   d=V((cos(tau*i/15)*.15,sin(tau*i/15)*.211,0))
   tube(hip+d,hip+d*1.18-Z*(.2+.033*sin(i+t)),.03,hide,.028)
 tube(hip,chest,.163,iron if roman else 0x564639,.21,14)
 egg(chest,.173,.256,.137,iron if roman else cloth)
 for i in range(3 if not lod else 1):
  a=hip+(chest-hip)*(.19*i);tube(a,a+Z*.067,.184+i*.009,hide if i==0 else 0x515762,.187+i*.009,16)
 egg(hip+X*.183+Z*.03,.019,.049,.04,gold)
 if chief:
  rings([[chest+V((-.10-h*(.4+.085*sin(t+6*q)),q*(.25+.18*h),.105-h*(1.04+.085*cos(q*5+t)))) for q in [i*.1 for i in range(-10,11)]] for h in [i*.1 for i in range(11)]],cloth)
 if not lod:
  for j in (-1,1):
   for i in range(4):
    sh=chest+Y*(j*(.202+i*.023))+Z*(.092-i*.034)
    egg(sh,.127-i*.005,.082,.035,0x594236 if not roman else 0x8995a1)
    egg(sh+X*(.122-i*.006),.01,.013,.012,gold)
   stud=chest+X*.138+Y*j*.125+Z*.07
   egg(stud,.026,.038,.037,gold);egg(stud+X*.023,.013,.021,.021,hide)
  for i in range(12):
   a=i*tau/12
   egg(hip+V((.192*cos(a),.192*sin(a),.037)),.014,.014,.014,gold)
  for i in range(5):
   a=hip+Z*(.103+i*.046)+X*(.012+i*.016)
   tube(a,a+Z*.009,.199+i*.003,0x313845,n=18)
  tube(chest+X*.15+Y*.145+Z*.08,hip+X*.18-Y*.13,.031,hide)
 head=chest+Z*.302+X*(.028+strike*.04+.115*kneel)
 tube(chest,head,.089,skin)
 starthead=len(verts)
 # Cranial cross sections, mandible to forehead
 profile=[(-.148,.061,.045,.041),(-.128,.089,.073,.027),(-.093,.099,.082,.016),(-.061,.105,.088,.013),(-.033,.112,.098,.006),(-.005,.104,.097,.003),(.017,.105,.10,.002),(.034,.116,.102,.002),(.074,.111,.105,0),(.125,.094,.091,0),(.156,.052,.06,0),(.166,0,0,0)]
 rings([[head+V((offset+rx*cos(i*pi/10),ry*sin(i*pi/10),z)) for i in range(20)] for z,rx,ry,offset in profile],skin)
 hair=0x4c2b1b if roman else 0x683a21
 if not roman:
  egg(head-X*.059+Z*.044,.104,.123,.156,hair)
  egg(head+Z*.123,.129,.122,.087,hair)
  lathe(head+X*.033,[(-.205,.015,.015),(-.168,.078,.071),(-.122,.093,.091),(-.083,.088,.095)],0x49251a)
 for j in (-1,1):
  eye=head+X*.103+Y*(.043*j)+Z*.007
  egg(eye,.009,.021,.008,0xd0aa89)
  egg(eye+X*.007-Y*.004*j,.006,.008,.008,0x2a1a17)
  tube(eye+Z*.016-Y*.027*j,eye+Z*.028+Y*.026*j,.008,0x452716,.006)
  egg(head+Y*j*.099-Z*.016,.021,.017,.037,skin)
  if not lod:
   egg(eye+X*.012-Y*.005*j+Z*.002,.002,.002,.002,0xffede2,n=6)
   tube(eye+Z*.007-Y*.021*j,eye+Z*.009+Y*.021*j,.0025,dark)
   tube(eye-Z*.011-Y*.011*j,eye-Z*.013+Y*.024*j,.002,0x975138)
   egg(head+X*.127+Y*j*.012-Z*.039,.012,.012,.009,0xb36a47)
   if roman:
    tube(head+Y*.109*j+X*.036+Z*.055,head+Y*.091*j+X*.054-Z*.104,.029,iron,.021)
    tube(head+Y*.138*j+X*.036+Z*.055,head+Y*.113*j+X*.054-Z*.104,.005,gold)
   else:
    for m in range(10):
     a=m*.236
     p=head+V((.126*cos(a),j*.113*sin(a),.122+.015*sin(m*7)))
     tube(p,p+V((-.054,j*.014,-.066-m*.011)),.024,0x59301c if m%2 else hair,.009)
     p=head+V((.128*cos(a),j*.092*sin(a),-.068+.005*cos(m)))
     tube(p,p+V((.013,-j*.012,-.109+.014*sin(m*4))),.017,hair,.003)
    tube(head+X*.126-Z*.059,head+X*.116+Y*.069*j-Z*.09,.017,hair,.009)
 tube(head+X*.107+Z*.027,head+X*.137-Z*.035,.009,skin,.014)
 egg(head+X*.119-Z*.078,.009,.032,.004+strike*.008,0x521e14)
 if not lod:egg(head+X*.12-Z*.086,.007,.028,.005,0xa65543)
 if roman:
  lathe(head,[(.038,.149,.14),(.07,.15,.137),(.142,.117,.118),(.192,.065,.065),(.202,0,0)],iron,18)
  tube(head+Z*.042,head+Z*.061,.153,gold,n=20)
  if not lod:
   for i in range(-6,7):
    a=i*.224;egg(head+Z*.051+V((.154*cos(a),.154*sin(a),0)),.006,.006,.006,0xffdf85,n=6)
   tube(head+Z*.069,head+Z*.075,.145,0x343332,n=22)
  egg(head-X*.078+Z*.014,.117,.142,.028,iron)
  if chief:
   for i in range(-10,11):
    a=i*.097;d=X*sin(a)+Z*cos(a)
    tube(head+Z*.06+d*.14,head+Z*.06+d*.29,.018,red,.024)
 yaw=Matrix.Rotation(.14*v+.22*strike-.17*guard if fight else .45*sin(t) if chief else .135*v,3,'Z')
 pitch=Matrix.Rotation(.13*wind-.15*back+.11*kneel,3,'Y')
 for idxv in range(starthead,len(verts)):verts[idxv]=head+yaw@pitch@(verts[idxv]-head)
 for j in (-1,1):
  sh=chest+Y*(.213*j)+X*j*(.071*guard-.082*strike)
  egg(sh,.096,.094,.10,iron if roman else cloth)
  if j==1:
   hand=chest+V((.323+.14*guard-.066*strike,.151+.105*strike,.176*guard-.125+.095*v-.213*(mode=="idle" or kneel)))
   if not (kneel or (chief and mode=="idle")):shield(hand+X*.065,roman,v*.22)
  else:
   hand=chest+V((.145+.295*strike,.23*j,-.18+.48*max(0,sin(t))*(fight or run)+.19*strike))
   if fight:hand=chest+V((.233+.195*strike-.225*wind,-.252-.126*wind+.086*strike,-.115+.468*wind+.20*strike+.063*v))
   if kneel:hand=chest+V((.33,-.12,-.36))
   a=1.04-1.14*strike+.96*wind-.61*v if fight else .94+.42*v
   d=X*cos(a)+Z*sin(a);side=Z*cos(a)-X*sin(a)
   if rider or lod:tube(hand-d*.37,hand+d*1.52,.017,hide);tube(hand+d*1.52,hand+d*1.78,.042,iron,0)
   else:
    tube(hand-d*.14,hand+d*.1,.024,hide);tube(hand+d*.09-side*.079,hand+d*.09+side*.079,.022,gold)
    tip=hand+d*(.473 if roman else .536)
    tube(hand+d*.105,tip,.036,0xd2dae0,.027,5);tube(tip,tip+d*.114,.027,0xf9faef,0,5)
  axis=(hand-sh).normalized()
  bend=V((-.22,.54*j,-1))
  el=(sh+hand)*.5+(bend-axis*bend.dot(axis)).normalized()*sqrt(max(.0002,.293**2-.25*(sh-hand).length**2))
  tube(sh,el,.09,skin,.056);tube(sh,(sh+el)*.5,.103,cloth,.092)
  if not lod:
   for pct in (.08,.44):
    tube(hand+(el-hand)*pct,hand+(el-hand)*(pct+.046),.058+.023*pct,gold)
   for jj in range(4):egg(hand+V((.038,.022*j,-.039+.025*jj)),.034,.037,.014,skin,n=6)
  tube(el,hand,.066,skin,.043);tube(hand,(el+hand)*.5,.054,hide,.067);egg(hand,.068,.052,.061,skin)
 return finish('Legion' if roman else 'Gaul')
M.cycles.emission_sampling='NONE'
MIX=node('MixRGB');link(mist,MIX);link(amb,MIX,1);MIX.inputs[2].default_value=(1.7,1.39,1.03,1);link(MIX,glow)
shade=node('MixRGB');link(mist,shade);link(tex,shade,1);shade.inputs[2].default_value=(0,0,0,1);link(shade,diff)
link(both,N['Material Output'])
s.world.cycles.sampling_method='NONE'
s.world.use_nodes=True
bg=s.world.node_tree.nodes.get('Background');bg.inputs[0].default_value=(1.7,1.39,1.03,1)
s.world.node_tree.links.new(s.world.node_tree.nodes.new('ShaderNodeLightPath').outputs[0],bg.inputs[1])
s.cycles.use_light_tree=True
from functools import lru_cache
@lru_cache(None)
def model(rom,mode,chief,detail,phase):
 t=phase*tau/16
 m=warrior(rom,t,mode,chief,not detail)
 if mode!='ride':return m
 # rider and horse share gallop
 start();c=0x633829 if chief else 0x462821
 bob=.09*cos(t*2)
 body=Z*(1.27+bob)
 egg(body,.9,.325,.38,c,16);egg(body-X*.52,.44,.35,.43,c);egg(body+X*.5,.35,.29,.393,c)
 neck=body+X*.858+Z*(.65+.065*sin(t))
 tube(body+X*.48,neck,.312,c,.157,12);tube(body+X*.29+Z*.17,neck-X*.113+Z*.065,.135,0x1b1617,.08)
 egg(neck,.23,.16,.221,c)
 muzzle=neck+X*.345-Z*.25
 tube(neck,muzzle,.172,c,.1);egg(muzzle,.112,.107,.097,dark)
 for j in [-1,1]:
  tube(neck+Y*.094*j+Z*.12,neck+Y*.108*j+Z*.32-X*.054,.057,c,0)
  egg(neck+Y*.153*j+X*.058,.034,.023,.022,dark)
  tube(muzzle+Y*.102*j,neck+Y*.166*j+Z*.108,.018,hide)
  tube(muzzle+Y*.102*j,body+Z*.67+Y*.144*j,.014,dark)
  for l in [-1,1]:
   q=t+(j*.46)+(pi if l<0 else 0)
   a=body+X*(l*.544)+Y*(j*.186);k=a-Z*.586+X*(.326*sin(q)+.075*l)
   b=V((a.x+.55*sin(q+.74),a.y,.125+.361*max(0,cos(q))))
   tube(a,k,.148,c,.067);tube(k,b,.069,c,.047);tube(b-Z*.091,b+Z*.015,.084,dark,.059)
 tube(body-X*.882+Z*.134,body-X*1.46+Z*(.13*sin(t)-.27),.122,dark,.036)
 horse=finish('Equus')
 for v in m.vertices:v.co.z+=.74+bob
 return [m,horse]
def basic():
 start();tube(-Z*.18,O,130,0x957242,n=64)
 rng=random.Random(30);rand=rng.uniform
 for i in range(1050):
  p=V((rand(-24,24),rand(-9,20),0));w=rand(.015,.095)
  tube(p,p+Z*w,.012,0xb2994e,0,3)
 for i in range(70):
  a=tau*i/70;p=V((sin(a),cos(a),0))*rand(32,53)
  tube(p-Z*4,p+Z*rand(5,14),rand(8,21),0x645d47,rand(1,5),9)
 for i in range(160):
  a=rand(0,tau);p=V((sin(a),cos(a),0))*rand(17,27)
  tube(p,p+Z*rand(2,5),rand(.5,1.66),0x343a23,0,8)
 place(finish('Valley',False))
def standard(p,rom=True):
 tube(p,p+4.36*Z,.035,hide)
 tip=p+4.11*Z; tube(tip-X*.386,tip+X*.386,.027,gold)
 egg(tip+Z*.186,.106,.09,.106,gold)
 for i in range(10):
  a=tip+X*(i*.07-.35)+Y*(.045*sin(i*1.45))
  tube(a,a-Z*1.04,.051,red if rom else blue)
  tube(a-Z*.895,a-Z*.95,.052,gold)
 for j in range(3):egg(tip-Z*(.2+j*.232)-Y*.046,.076,.032,.078,gold)
def forts():
 start()
 for i in range(-82,83):
  a=V((i*.267,7,0));tube(a,a+Z*2.4,.152,0x805030 if i%3 else 0x704026,.135,7);tube(a+Z*2.4,a+Z*2.74,.135,0xa27647,0,7)
 for j in range(-2,3):
  p=V((j*9-3,7,0))
  for a in (-1,1):
   for b in (-1,1):
    q=p+X*a+Y*b;tube(q,q+Z*5.34,.115,hide)
   for h in (3.4,4.6,4.9,5.2):
    tube(p+Y*a+Z*h-X*1.17,p+Y*a+Z*h+X*1.17,.151,0x804630)
    tube(p+X*a+Z*h-Y*1.17,p+X*a+Z*h+Y*1.17,.151,0x865439)
   tube(p-X+Y*a+Z*1.2,p+X+Y*a+Z*3.5,.1,hide)
  standard(p+Z*2.42)
 for h in (1.3,2.1):tube(V((-21,6.84,h)),V((21,6.84,h)),.09,hide)
 place(finish('Stockade'))
def mapset():
 start();tube(-Z*2,O,150,0x9a8045,n=64)
 rng=random.Random(8)
 for i in range(260):
  a=rng.uniform(0,tau);p=V((sin(a),cos(a),0))*rng.uniform(28,57)
  tube(p-Z,p+Z*rng.uniform(2,9),rng.uniform(4,10),0x5a6034,.75,10)
 lathe(O,[(-.4,13,10),(1,10,8),(5,7.6,5),(5.1,0,0)],0x887543,48)
 for i in range(59):
  p=V((rng.uniform(-5,5),rng.uniform(-2.8,2.8),5))
  tube(p,p+Z*.82,.48,0xc1935a,n=6);tube(p+Z*.81,p+Z*1.35,.596,0x783622,.02,6)
 for radius in (15,22):
  for i in range(128):
   def ring(k):return V((radius*1.1*cos(k*pi/64),radius*.89*sin(k*pi/64),0))
   a=ring(i);b=ring(i+1)
   for h in (.165,.45,.762):tube(a+Z*h,b+Z*h,.191,0x814826)
   if i%5==0:tube(a,a+Z*1.74,.46,hide,n=4);tube(a+Z*1.74,a+Z*1.82,.58,red,n=4)
 for i in range(600):
  a=rng.uniform(0,tau);p=V((cos(a)*1.1,sin(a)*.89,0))*rng.uniform(16,21)
  tube(p,p+Z*.53,.143,red,.102,6)
 place(finish('Alesia',False))
def frame(f,preview=False):
 t=f/12;idx=next(i for i,b in enumerate(cuts[1:]) if t<b);u=(t-cuts[idx])/(cuts[idx+1]-cuts[idx]);q=tau*t
 global last,agents
 if last!=idx:
  for ob in list(s.objects):
   if ob.type=='MESH':bpy.data.objects.remove(ob,do_unlink=True)
  last=idx;agents=[]
  if idx in [2,3,4,15]:mapset()
  else:
   basic()
   if idx not in (11,12,13):forts()
   start()
   for a in (-8,-4,2,7):standard(V((a,4,0)),a<0)
   place(finish('Standards'))
 rng=random.Random(736);rand=rng.uniform
 slot=0
 def actor(x,y,angle,roman,mode,phase,chief=False,detail=False,size=1):
  nonlocal slot
  z=0
  m=model(roman,mode,chief,detail,int(phase*16/tau)%16)
  for mesh in (m if isinstance(m,list) else [m]):
   if slot==len(agents):agents.append(place(mesh))
   ob=agents[slot];slot+=1
   if ob.data!=mesh:ob.data=mesh
   ob.location=(x,y,z);ob.rotation_euler.z=angle;ob.scale=(size,)*3
 def look(p,target,lens=44):
  cam.location=p;cam.rotation_euler=(V(target)-V(p)).to_track_quat('-Z','Y').to_euler();cam.data.lens=lens
 mist.inputs[2].default_value=89;mist.inputs[1].default_value=2.5
 def ranks(roman,run=False):
  for i in range(48):
   x=i%12*1.26-7.2+rand(-.14,.14);y=2.44+1.03*(i//12)
   actor(x+(u*5-2 if run else 0),y,0 if run else -pi*.48,roman,'run' if run else 'idle',rand(0,6)+q*(1.55 if run else .29),False,False,rand(.907,1.079))
 if idx in (0,1,8,9,10):
  for j in range(6):
   a=q*(.58+.037*j)+j*1.76+.71*sin(t*3)+.22*sin(7*t)+.51*sin(1.1*t)
   for rom in (True,False):
    k=1 if rom else -1
    push=.35*sin(t*2+j)+.17*sin(t*3.4+j)
    turn=.24*sin(t*1.74+j)
    actor(-k*(.831+.058*abs(sin(a)))+push,j*1.36-k*.85*turn,turn if rom else pi+turn,rom,'fight',a+(0 if rom else pi),j==0 and rom,j<2)
  for j in range(32):
   k=1 if j%2 else -1
   actor(k*(2.35+(j//16)*1.24),j%16*.64+.75,pi if k>0 else 0,k<0,'idle',rand(0,6)+q*.38)
  if idx==0:look((-1.76+u*2.7,-3.99,1.06+.4*u),(0,0,1.29),41)
  if idx==1:look((2.18,-2.45-u,1.72),(-.76,0,1.47),53)
  if idx==8:look((4.3-u*2,-5,3.26-u),(0,1.22,1),38)
  if idx==9:look((-2.3,-2.35-u,1.15),(.53,0,1.35),48)
  if idx==10:look((-.32+u*1.9,-5.2,4.65-2*u),(0,1.8,1),40)
  if idx in (0,9,13):cam.location.z+=.028*sin(24*t)*max(0,cos(4*t))
 elif idx in (2,3,4,15):
  mist.inputs[2].default_value=430;mist.inputs[1].default_value=18
  a=.46*t*.3
  rad,h,l={2:(25-7*u,13,41),3:(24,28+13*u,40),4:(28,62,34),15:(24+9*u,17+12*u,36)}[idx]
  look((cos(a)*rad,sin(a)*rad,h),(0,0,3),l)
 elif idx in (5,7,14):
  rom=idx==7;ranks(rom,True)
  for j in range(9):
   actor(j*1.67-6+u*6,.1,0,rom,'run',j+q*1.53,j==2,True)
  if idx==5:look((4+u*2,-6,1.24),(u*5,1,1.02),40)
  if idx==7:look((1+u*5,-3.4,.53),(-1+u*5,0,1.12),34)
  if idx==14:look((-6+u*2,-6,4+3*u),(1,1,.96),37)
 elif idx==13:
  for j in range(21):
   row=j//7
   actor(-10+11*u-row*3.4+rand(-.24,.24),j%7*1.84-2,0,True,'ride',j*1.47+q*1.68,j==1,j<7)
  for j in range(42):
   b=j%7
   surprise=max(0,min(1,(u-.42-.037*b)*4))
   angle=(pi if j%3 else -pi)*surprise if j<14 else rand(-.14,.1)
   actor(1.84+(j//7)*1.19+u*1.35+rand(-.16,.16),b*1.84-2.07+rand(-.3,.28),angle,False,'idle' if j<14 else 'run',j*2.14+q*(.38 if j<14 else 1.25),False,j<14)
  look((5-u*4,-10.8+u*4,6.3-3.9*u),(-2+u*4,.6,1.07),38+u*5)
 elif idx in (11,12):
  for j in range(28):
   actor(10*u-5+(j%7-3)*3.23,j//7*1.83,0,True,'ride',j*1.713+q*1.71,j==3,j<7)
  if idx==11:look((10*u-1,-6.44,.84),(10*u-5,0,1.53),40)
  else:look((8+u*3,-10,6.2-u*2),(0,2,1),38)
 else:
  ranks(True)
  actor(-.94,0,-.4,True,'idle',q*.27,True,True)
  if idx==16:actor(.92,0,pi,False,'kneel',q*.2,False,True)
  if idx==6:look((1.07-u*.75,-1.75,1.62),(-.92,0,1.55),61)
  else:look((.42+u*1.22,-5.39,1.08+u),(.16,0,.96),48)
 if idx in (0,7,8,10,13):
  if len(agents)==slot:
   start();tube(-X*.76,O,.011,dark);tube(-X*.08,X*.065,.031,iron,0);arrow=finish("Volley")
   for j in range(44):agents.append(place(arrow))
  for j,ob in enumerate(agents[slot:]):
   v=(t*.88+rand(0,1))%1;ob.location=(v*21-11,rand(.22,6.22),rand(2.1,5.4)-v*1.75);ob.rotation_euler.y=.15+v*.165
 r.filepath=os.path.abspath(('p' if preview else 'frames/f')+'%04d.png'%f)
 bpy.ops.render.render(write_still=True)
cuts=[0,2.8,5.6,9.8,14.8,18.3,23,26.7,30,33.3,36,39.5,43,46.7,50.3,53.4,56.2,60]
last=-1
args=sys.argv[sys.argv.index('--')+1:]
if args[0]=='preview':
 for f in [2,11,17,31,48,290,305,495,701]:frame(f,True)
elif args[0]=='test':
 for a,b in zip(cuts,cuts[1:]):frame(int((a+b)*6),True)
else:
 for f in range(*map(int,args)):
  if not os.path.exists('frames/f%04d.png'%f):frame(f)
