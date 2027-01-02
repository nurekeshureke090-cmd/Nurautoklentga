import bpy,sys,os,time,random
from mathutils import Vector as V,Matrix
from math import *
bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene
r=s.render;r.engine='CYCLES';s.cycles.samples=1;s.cycles.use_denoising=False;s.cycles.max_bounces=0;r.use_persistent_data=True
r.resolution_x=896;r.resolution_y=504;r.resolution_percentage=100;r.image_settings.file_format='PNG';r.image_settings.compression=2
s.view_settings.view_transform='AgX';s.view_settings.look='AgX - Medium High Contrast'
def add(n,data):
 o=bpy.data.objects.new(n,data);s.collection.objects.link(o);return o
cam=s.camera=add('Lens',bpy.data.cameras.new('Eye'))
sun=add('Dawn',bpy.data.lights.new('Day','SUN'));sun.data.energy=6.4;sun.data.angle=.024;sun.data.color=(1,.86,.70)
sun.rotation_euler=V((-.95,-.13,-.57)).to_track_quat('-Z','Y').to_euler()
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
amb=node('MixRGB');amb.blend_type='MULTIPLY';amb.inputs[0].default_value=1;amb.inputs[2].default_value=(.215,.247,.308,1);link(tex,amb,1)
diff=node('BsdfDiffuse');link(tex,diff)
glow=node('Emission');link(amb,glow)
both=node('AddShader');link(diff,both);link(glow,both,1)
air=node('Emission',Color=(.44,.515,.62,1));mix=node('MixShader')
mist=node('MapRange');mist.inputs[1].default_value=1;mist.inputs[2].default_value=55;mist.inputs[4].default_value=.52;link(node('CameraData'),mist,0,2)
link(mist,mix);link(both,mix,1);link(air,mix,2);link(mix,N['Material Output'])
X=V((1,0,0));Y=V((0,1,0));Z=V((0,0,1));O=V((0,0,0))
iron=0x84643b;dark=0x26222a;gold=0xe0a44f;hide=0x683424;skin=0xc6805b;red=0x731817;blue=0x254047
# Directional sky and ground reflections for bronze, gold and iron.
geom=node('NewGeometry')
inv=node('VectorMath');inv.operation='SCALE';inv.inputs['Scale'].default_value=-1
link(geom,inv,0,4)
refl=node('VectorMath');refl.operation='REFLECT';link(inv,refl);link(geom,refl,1,1)
sep=node('SeparateXYZ');link(refl,sep)
rem=node('MapRange');rem.inputs[1].default_value=-1;link(sep,rem,0,2)
ramp=node('ValToRGB');link(rem,ramp)
cr=ramp.color_ramp;cr.elements[0].color=(.12,.08,.035,1);cr.elements[1].color=(.4,.65,1,1)
for x,c in [(.32,(.55,.34,.18)),(.48,(.047,.034,.029)),(.52,(3.8,3.3,2.6)),(.59,(.58,.74,.97)),(.86,(.16,.23,.41)),(.94,(1.7,1.85,2.2))]:cr.elements.new(x).color=(*c,1)
mult=node('MixRGB');mult.blend_type='MULTIPLY';mult.inputs[0].default_value=1;link(attr,mult,1);link(ramp,mult,2)
shine=node('MixRGB');shine.blend_type='ADD';link(attr,shine,0,1);link(amb,shine,1);link(mult,shine,2)

def start():
 global verts,tris,colors
 verts=[];tris=[];colors=[]
def rings(rows,c,closed=True):
 base=len(verts);n=len(rows[0])
 for j,row in enumerate(rows):
  verts.extend(row);colors.extend(colour(c,1,235 if c in (iron,gold,0xd2dae0,0x8995a1,0x515762,0xf9faef,0x4c4e53,0x49505c) else 0)*n)
  if j:
   for i in range(n if closed else n-1):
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
    for l in range(3-identity):
     a=loc(.15*j,i*(.08+l*.072))+X*.008
     tube(a,loc((.88-l*.13)*j,i*(.24+l*.085))+X*.01,.028,gold,.004)
 else:
  tube(p-X*.04,p,.44,blue,n=28)
  if identity:
   for j in range(25):
    a=j*tau/24;b=(j+1)*tau/24
    tube(p+X*.008+(z*cos(a)+y*sin(a))*.26,p+X*.008+(z*cos(b)+y*sin(b))*.26,.012,0xd8bf85, n=4)
  for i in range(20):
   a=i*pi/10;b=a+pi/10
   tube(p+(y*sin(a)+z*cos(a))*.44,p+(y*sin(b)+z*cos(b))*.44,.016,gold)
   if i%(2+identity)==0:tube(p+(y*sin(a)+z*cos(a))*.11,p+(y*sin(b)+z*cos(b))*.36,.027,gold,.003)
 egg(p,.09,.115,.115,iron);egg(p+X*.064,.04,.064,.064,gold)
# Canonical mesh from MediaPipe, see LICENSE.mediapipe. Modified at runtime.
facepoints=[];faces=[]
for line in open('face.obj'):
 if line.startswith('v '):facepoints.append(tuple(map(float,line.split()[1:])))
 if line.startswith('f '):faces.append(tuple(int(a.split('/')[0])-1 for a in line.split()[1:]))
def colour(rgb,mult=1,met=0):
 return bytes([int(max(0,min(255,((rgb>>b)&255)*mult))) for b in [16,8,0]]+[met])
def portrait(head,roman,chief,lod,mode,t):
 general=chief and mode=='idle'
 hair=0x423027 if roman else 0x5a3421
 c=0xc08265 if roman else 0xd09572
 if general:c=0xb87a5c;hair=0x36271f
 def xyz(u,v,w):
  return head+V((.032+w*.014,u*(.0136 if roman else .0142),v*.013-.023))
 def path(ps,w,c):
  for a,b in zip(ps,ps[1:]):tube(a,b,w,c,n=5)
 base=len(verts)
 for i,(u,v,w) in enumerate(facepoints):
  eye=exp(-((abs(u)-3.18)**2+(v-2.65)**2)*.67)
  lip=abs(u)<2.35 and abs(v+4.31)<(.65-.16*abs(u))
  beard=max(0,min(1,(-v-4+abs(u)*.37)*.48))
  if general:
   u*=.968
   v=v*1.045
   w+=.46*exp(-((u/1.23)**2+((v+.26)/2.74)**2))
   w-=.34*exp(-((abs(u)-2.35-.21*(-v-4))/.25)**2-((v+4)/1.72)**2)
   w+=.38*exp(-((v-3.6)**2)*2)-.21*eye
  verts.append(xyz(u,v,w))
  colors.extend(colour(0x8e4a39 if lip else c,1-.37*eye-beard*(.15 if roman else .59)-.2*max(0,-w*.33)))
 tris.extend(tuple(base+i for i in tri) for tri in faces)
 def pt(i):return verts[base+i]
 # rounded back of cranium, contiguous upright jaw
 egg(head-X*.037+Z*.017,.106,.10,.131,c,16)
 egg(head-X*.043+Z*.073,.115,.102,.077,c if general else hair,28)
 for j in (-1,1):
  def sym(p):return V((p.x,head.y-(p.y-head.y)*j,p.z))
  def side(a):return sym(pt(a))
  ec=xyz(j*3.16,2.625,3.78)
  top=[side(i) for i in (133,173,157,158,159,160,161,246,33)]
  low=[side(i) for i in (133,155,154,153,145,144,163,7,33)]
  for k in range(8):
   a,b,lc,d=top[k],top[k+1],low[k],low[k+1]
   z=len(verts)
   verts.extend([a,b,lc,d]);colors.extend(colour(0xdac8b7)*4)
   tris.extend([(z,z+1,z+2),(z+1,z+3,z+2)])
  iris=(side(159)+side(145))*.5+X*.0009+Y*(j*.002+.002*sin(t))
  egg(iris,.0028,.0058,.0056,0x392a1d)
  egg(iris+X*.002,.0014,.003,.003,0x0e0d0a)
  egg(iris+V((.0033,-.0016,.002)),.0009,.0011,.0011,0xfff6de)
  path([side(i)+X*.001 for i in [33,160,159,158,133]],.0014,0x4d291c)
  path([side(i)+X*.0007-Z*.001 for i in [33,144,145,153,133]],.0012,0x82412e)
  brow=[side(i)+X*.0025-Z*.004 for i in (70,63,105,66,107)]
  for i in range(4):tube(brow[i],brow[i+1],.0015+i*.0004,hair,.002+i*.0003)
  # concha, helix, tragus
  e=head+Y*j*.106-X*.008
  egg(e,.020,.012,.042,c)
  egg(e+Y*j*.009,.014,.005,.027,0x763723)
  path([e+V((.016*cos(k*.36),.013*j,.035*sin(k*.36))) for k in range(15)],.0038,c)
  path([e+V((.008*cos(k*.45),.014*j,.019*sin(k*.45))) for k in range(12)],.0029,0xcd8665)
  egg(e+V((.013,.012*j,-.008)),.007,.005,.009,c)
  egg(xyz(j*.83,-1.81,6.08),.004,.005,.0028,0x46201a)
  if not lod:
   for i in range(7):
    a=e+V((-.005*i,.003*j,.054))
    tube(a,a+V((-.034,.001*j,-.091+i*.004)),.01,hair,.002)
   if not roman:
    for i in range(25):
     a=i*.106;u=.111*sin(a);p=head+V((.135*cos(a)-.022,j*u,.113))
     tube(p,p+V((-.079,j*.014,-.093-.122*sin(a)-.031*sin(i*13))),.018,0x754731 if i%3 else hair,.004)
    for i in range(18):
     a=i*.081
     p=head+V((.103*cos(a),j*.08*sin(a),-.093+.015*sin(a)))
     tube(p,p+V((.006,-.017*j,-.065-.021*sin(i*7))),.011,hair,.001)
    tube(head+V((.114,0,-.068)),head+V((.095,.049*j,-.093)),.009,hair,.004)
   elif not general:
    path([head+V((.048,.105*j,.053)),head+V((.066,.094*j,-.018)),head+V((.076,.074*j,-.091))],.016,iron)
    path([head+V((.062,.115*j,.053)),head+V((.081,.101*j,-.018)),head+V((.089,.079*j,-.091))],.003,gold)
 if general or not roman:
  # swept hair at the temples, broken hairline
  def strand(k,v):
   if general:
    f=pi*.5*k
    az=f*(.88+.12*v)+.09*sin(v*4)
    lat=.96-.87*abs(k)**1.4+.035*sin(31*k)+v*1.67
    return head+V((-.032+.157*cos(lat)*cos(az),.109*sin(az),.049+.111*sin(lat)*cos(az)))
   a=head+V((.101-.076*k*k,.105*k,.070+.009*sin(k*4)**2-.023*k**6+.003*sin(k*90)))
   b=head+V((.111-.094*k*k,.156*k,.173-.084*k*k))
   c=head+V((-.051,.102*k,.148-.085*k*k))
   return a*((1-v)**2)+b*(2*v*(1-v))+c*v*v+Y*(.016*sin(v*pi)*(1-k*k))
  rings([[strand(i/44,h/12) for i in range(-44,45)] for h in range(13)],hair)
  if not lod:
   for i in range(-43,44):
    k=i/44
    tone=[hair,0x594037,0x674c3d,0x35261e,0x352920][i%5]
    ps=[strand(k,h/7) for h in range(8)]
    for a,b in zip(ps,ps[1:]):tube(a,b,.0016,tone,.0014,4)
 egg(xyz(0,-4.26,5.17),.005,.029,.004,0x311815)

import numpy as np,struct,json
b=open('LeePerrySmith.glb','rb').read();l=struct.unpack_from('I',b,12)[0];j=json.loads(b[20:20+l])
def array(i,d):
 a=j['bufferViews'][i];return np.frombuffer(b[28+l+a['byteOffset']:28+l+a['byteOffset']+a['byteLength']],d)
pts=array(1,'f').reshape(-1,3);uv=array(3,'f').reshape(-1,2);tri=array(0,'H').reshape(-1,3)
# Infinite, 3D Head Scan by Lee Perry-Smith, CC BY 3.0. Crop and reshape.
skinmat=bpy.data.materials.new('Portrait | scanned skin')
skinmat.use_nodes=True
nodes=skinmat.node_tree.nodes
def texfile(path):
 im=nodes.new('ShaderNodeTexImage');im.image=bpy.data.images.load(os.path.abspath(path));return im
def attach(a,b,o=0):skinmat.node_tree.links.new(a.outputs[o],b)
albedo=texfile('Map-COL.jpg')
norm=texfile('Infinite-Level_02_Tangent_SmoothUV.jpg')
norm.image.colorspace_settings.name='Non-Color'
nm=nodes.new('ShaderNodeNormalMap');nm.inputs['Strength'].default_value=.56;attach(norm,nm.inputs['Color'])
bs=nodes.get('Principled BSDF')
attach(nm,bs.inputs['Normal']);mixskin=nodes.new('ShaderNodeMixRGB');mixskin.blend_type='MULTIPLY';mixskin.inputs[0].default_value=1;mixskin.inputs[2].default_value=(.63,.49,.403,1);attach(albedo,mixskin.inputs[1]);attach(mixskin,bs.inputs['Base Color'])
bs.inputs['Roughness'].default_value=.58
bs.inputs['Specular IOR Level'].default_value=.22
attach(mixskin,bs.inputs['Emission Color']);bs.inputs['Emission Strength'].default_value=.34
def scanned(head,roman,chief,mode,t):
 global portrait_uv
 general=chief and mode=='idle'
 rng=random.Random(344+identity*723)
 startv=len(verts);startf=len(tris)
 for xx,h,z in pts.tolist():
  x=(xx+.085)*(.94+.06*identity);z+=.137*identity*exp(-((h-1.2)**2*4+x*x*6));h+=.15*(identity-1)*min(0,h-.6)
  if general:z+=.16*exp(-((h-1.13)**2*5+x*x*9))
  verts.append(head+V(((z-.12)*.055,x*(.053 if general else .056),(h-1.7)*.057)))
 colors.extend(colour(0xb87154)*len(pts))
 valid=tri[(pts[tri,1].min(axis=1)>-1.66)]
 tris.extend((valid+startv).tolist())
 portrait_uv=(startf,len(tris),uv[valid].reshape(-1,2))
 # closed lids in the source scan: open narrow inset eyes with catchlights
 from mathutils.bvhtree import BVHTree
 tree=BVHTree.FromPolygons(verts[startv:startv+len(pts)],valid.tolist(),all_triangles=True)
 for side in (-1,1):
  top=[]
  for i in range(33):
   v=(i-16)/16;h=(1-v*v)**.79
   for l in range(11):
    y=side*(.033+.013*v)
    z=-.0027+.001*v+h*(-.003+.007*l/10)
    p=tree.ray_cast(head+V((.24,y,z)),-X,.23)[0]
    if p is None:p=head+V((.095,y,z))
    p+=X*(.00038+.0011*h*sin(pi*l/10))
    rr=hypot(y-side*.033-.0013,z+.0016)
    c=0x17100a if rr<.0027 else 0x4a3420 if rr<.0056 else 0xad9180
    if l==10:c=0x2a1814;top.append(p)
    elif l==0:c=0x744332
    elif abs(y-side*.033)<.0007 and l==8:c=0xe9cbaa
    k=len(verts);verts.append(p);colors.extend(colour(c))
    if i and l:tris.extend([(k-12,k-1,k),(k-12,k,k-11)] if side==1 else [(k,k-1,k-12),(k-11,k,k-12)])
  for a,b in zip(top,top[1:]):tube(a,b,.00055,0x351f18,n=4)
 if not general and roman:return
 # tapered locks follow the scanned scalp. Each lock is a curved, varying-radius ribbon.
 for k in range(4750 if general else 980):
  a=rng.uniform(-pi,pi);h=rng.uniform(.03,1.39)
  if h<-.07+.88*max(0,cos(a))+.073*sin(a*4)+.04*sin(17*a):continue
  colour_h=rng.choice((0x211712,0x35231a,0x594436,0x392920,0x261c18,0x463224) if roman else (0x76462a,0xb88a51,0x4c311f))
  width=rng.uniform(.001,.0027)
  rows=[]
  for l in range(6):
   u=l*.2
   ang=a+u*(.41*sin(a)+.14)
   ph=h+u*(.7*cos(a)-.18)
   radius=1+.093*sin(pi*u)+.023*sin(47*a+h*99)
   p=head+V((-.004+.108*cos(ang)*cos(ph)*radius,.103*sin(ang)*cos(ph)*radius,.030+.106*sin(ph)*radius))
   if not roman:p-=Z*.18*u*u
   w=V((-sin(ang),cos(ang),.27))*width*(1-.96*u)
   rows.append([p-w,p+w])
  rings(rows,colour_h,False)

def texture(m):
 a,b,coord=portrait_uv
 layer=m.uv_layers.new(name='Head')
 data=np.zeros((len(m.loops),2),dtype='f')
 data[3*a:3*b]=coord
 layer.data.foreach_set('uv',data.ravel())
 m.materials.append(skinmat)
 labels=np.zeros(len(m.polygons),dtype='i');labels[a:b]=1
 m.polygons.foreach_set('material_index',labels)

# Pose library. Bake articulated transforms for reuse by all instances of the same phase.
arm=bpy.data.armatures.new('Legionary')
rig=add('Legionary rig',arm)
bpy.context.view_layer.objects.active=rig
rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
def joint(name,p,q,parent=None):
 b=arm.edit_bones.new(name);b.head=p;b.tail=q
 if parent:b.parent=arm.edit_bones[parent]
joint('spine',(0,0,0),(0,0,.36))
joint('neck',(0,0,.36),(0,0,.66),'spine')
for j in (-1,1):
 joint('upper'+str(j),(0,j*.213,.36),(0,j*.213,.08),'spine')
 joint('fore'+str(j),(0,j*.213,.08),(.27,j*.213,.08),'upper'+str(j))
bpy.ops.object.mode_set(mode='OBJECT')
def posebone(name,axis,angle,origin,first):
 b=rig.pose.bones[name]
 b.rotation_mode='QUATERNION'
 rest=b.bone.matrix_local.to_3x3()
 b.rotation_quaternion=Matrix.Rotation(angle,3,rest.inverted()@axis).to_quaternion()
 rot=rest@b.matrix_basis.to_3x3()@rest.inverted()
 for i in range(first,len(verts)):verts[i]=origin+rot@(verts[i]-origin)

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
 lathe(hip,[(-.21,.17,.246),(.02,.129,.168),(.35,.13,.178),(.47,.09,.123)],cloth)
 if not lod:
  for i in range(15):
   d=V((cos(tau*i/15)*.15,sin(tau*i/15)*.211,0))
   tube(hip+d,hip+d*1.18-Z*(.2+.033*sin(i+t)),.03,hide,.028)
 tube(hip,chest,.186,0x4c4e53 if roman else 0x564639,.234,20)
 egg(chest,.173,.256,.137,0x49505c if roman else cloth)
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
 tube(chest,head-Z*.042,.076,skin)
 if chief and mode=='idle':drape(chest,t)
 starthead=len(verts)
 if lod:portrait(head,roman,chief,lod,mode,t)
 else:scanned(head,roman,chief,mode,t)
 if roman and not (chief and mode=='idle'):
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
 yaw=Matrix.Rotation(.14*v+.22*strike-.17*guard if fight else .42*sin(t)-.26 if chief else .135*v,3,'Z')
 pitch=Matrix.Rotation(.13*wind-.15*back+.11*kneel,3,'Y')
 for idxv in range(starthead,len(verts)):verts[idxv]=head+yaw@pitch@(verts[idxv]-head)
 posebone("neck",Y,.066*sin(t+.5),head-Z*.1,starthead)
 for j in (-1,1):
  first=len(verts)
  sh=chest+Y*(.213*j)+X*j*(.071*guard-.082*strike)
  egg(sh,.096,.094,.10,0x49505c if roman else cloth)
  fore=len(verts)
  if j==1:
   hand=chest+V((.323+.14*guard-.066*strike,.151+.105*strike,.176*guard-.125+.095*v-.213*(mode=="idle" or kneel)))
   if not (kneel or (chief and mode=="idle")):shield(hand+X*.065+Z*(.32 if run and roman else 0),roman,v*.22)
  else:
   hand=chest+V((.145+.295*strike,.23*j,-.18+.48*max(0,sin(t))*(fight or run)+.19*strike))
   if fight:hand=chest+V((.233+.195*strike-.225*wind,-.252-.126*wind+.086*strike,-.115+.468*wind+.20*strike+.063*v))
   if chief and mode=="idle": hand=chest+V((.33,-.18,-.36))
   if kneel:hand=chest+V((.33,-.12,-.36))
   a=1.04-1.14*strike+.96*wind-.61*v if fight else .94+.42*v
   if chief and mode=="idle":a=-1.1
   d=X*cos(a)+Z*sin(a);side=Z*cos(a)-X*sin(a)
   if rider or (lod and not fight):tube(hand-d*.37,hand+d*1.52,.017,hide);tube(hand+d*1.52,hand+d*1.78,.042,iron,0)
   else:
    tube(hand-d*.14,hand+d*.1,.024,hide);tube(hand+d*.09-side*.079,hand+d*.09+side*.079,.022,gold)
    tip=hand+d*(.556 if roman else .614)
    tube(hand+d*.105,tip,.036,0xd2dae0,.027,5);tube(tip,tip+d*.114,.027,0xf9faef,0,5)
  axis=(hand-sh).normalized()
  bend=V((-.22,.54*j,-1))
  el=(sh+hand)*.5+(bend-axis*bend.dot(axis)).normalized()*sqrt(max(.0002,.293**2-.25*(sh-hand).length**2))

  if not lod:
   for pct in (.08,.44):
    tube(hand+(el-hand)*pct,hand+(el-hand)*(pct+.046),.058+.023*pct,gold)
   for jj in range(4):egg(hand+V((.038,.022*j,-.039+.025*jj)),.034,.037,.014,skin,n=6)
  tube(el,hand,.066,skin,.043);tube(hand,(el+hand)*.5,.054,hide,.067);egg(hand,.068,.052,.061,skin)
  posebone('fore'+str(j),Y,(.31 if fight else .115)*j*sin(t+.5),el,fore)
  tube(sh,el,.09,skin,.056);tube(sh,(sh+el)*.5,.103,cloth,.092)
  posebone('upper'+str(j),Y,(.22 if fight else .11)*j*sin(t-.6),sh,first)
 m=finish('Legion' if roman else 'Gaul')
 if not lod:texture(m)
 return m
M.cycles.emission_sampling='NONE'
MIX=node('MixRGB');link(mist,MIX);link(shine,MIX,1);MIX.inputs[2].default_value=(.44,.515,.62,1);link(MIX,glow)
shade=node('MixRGB');link(mist,shade);link(tex,shade,1);shade.inputs[2].default_value=(0,0,0,1);link(shade,diff)
link(both,N['Material Output'])
s.world.cycles.sampling_method='NONE'
s.world.use_nodes=True
bg=s.world.node_tree.nodes.get('Background');bg.inputs[0].default_value=(.44,.515,.62,1)
s.world.node_tree.links.new(s.world.node_tree.nodes.new('ShaderNodeLightPath').outputs[0],bg.inputs[1])
s.cycles.use_light_tree=True
from functools import lru_cache
from mathutils.noise import noise,fractal
def drape(p,t):
 for j in [-1,1]:
  for i in range(13):
   q=p+V((.08+i*.018,j*(.185+i*.01),.14-i*.018))
   tube(q-X*.168,q+X*.044,.036,0xc5aa7a,.02)
 # heavy draped wool with an uneven lower edge
 rings([[p+V((.158+.086*cos(a*pi*.5)+.014*sin(v*23+a*1.7)+.009*sin(5*a+t),a*(.237+.024*v),.16-.155*v-(1-a*a)*(.145+.074*v)+.023*a)) for a in [i/26 for i in range(-26,27)]] for v in [i/24 for i in range(25)]],0x781922,False)
 for j in (-1,1):
  q=p+X*.161+Y*.207*j+Z*.092
  tube(q,q+X*.027,.044,gold,n=22);egg(q+X*.026,.014,.034,.034,0x795928)
  egg(q+X*.041,.011,.017,.017,gold)
@lru_cache(None)
def cliffs():
 start()
 for i in range(396):
  a=i*tau/396
  for j in range(41):
   h=j/40
   ns=noise(V((12*cos(a),12*sin(a),h*2)))
   f=fractal(V((88*cos(a),88*sin(a),h*7)),.73,1.93,4)
   seam=(.5+.5*sin(h*41+ns*1.9+.57*sin(8*a)))**6
   rad=6.55+.64*(1-h)+.22*ns+.155*f+.158*seam
   z=.08+h*4.98+.085*f+.098*ns
   verts.append((1.33*rad*cos(a),rad*sin(a),z))
   colors.extend(colour(0x938677,max(.26,.84+.39*f+.13*ns+.26*seam-.32*abs(sin(h*22)))))
 for i in range(396):
  for j in range(40):
   a=i*41+j;b=((i+1)%396)*41+j
   tris.extend([(a,b,a+1),(a+1,b,b+1)])
 return finish('Sedimentary limestone')
def frame_quality(idx):
 s.cycles.samples=hero if idx==6 else quality
 sun.rotation_euler=V((.85,-.28,-.58) if idx==7 else (-.37,.79,-.77) if idx in (8,9) else (-.92,-.11,-.6)).to_track_quat('-Z','Y').to_euler()
 s.cycles.use_denoising=False
 cam.data.dof.use_dof=idx==6 or (quality>1 and idx in (0,1,9,11,16))
 cam.data.dof.aperture_fstop=5.6 if idx==6 else 4.5
 cam.data.dof.focus_distance=(cam.location-(V((-.92,0,1.56)) if idx==6 else V((0,0,1.37)))).length
 if idx==11:cam.data.dof.focus_distance=7.72
 if idx==1:cam.data.dof.focus_distance+=.55
 if idx==9:cam.data.dof.focus_distance+=.24
# Optional high-quality profiles for overnight jobs
profile=os.getenv('ALESIA_PROFILE','balanced')
quality,hero,height={'online':(1,4,1080),'test':(1,3,504),'balanced':(2,7,504),'studio':(16,32,720),'master':(48,96,1080)}[profile]
r.resolution_x=height*16//9;r.resolution_y=height
s.cycles.max_bounces=1 if quality>=16 else 0
if os.getenv('ALESIA_GPU')=='1':
 prefs=bpy.context.preferences.addons['cycles'].preferences
 for backend in ['OPTIX','CUDA','HIP','ONEAPI','METAL']:
  try:prefs.compute_device_type=backend;prefs.refresh_devices()
  except (TypeError,RuntimeError):continue
  for device in prefs.devices:device.use=device.type==backend
  if any(d.use for d in prefs.devices):
   s.cycles.device='GPU';print('Cycles device',backend,[d.name for d in prefs.devices if d.use]);break
 else:raise RuntimeError("GPU requested but none available")
# Atmospheric sky seen by the camera
world=s.world.node_tree
def w(k):return world.nodes.new("ShaderNode"+k)
def wire(a,b,i=0,j=0):world.links.new(a.outputs[j],b.inputs[i])
direction=w('TexCoord');split=w('SeparateXYZ');wire(direction,split,0,0)
alt=w('MapRange');alt.inputs[1].default_value=-.025;alt.inputs[2].default_value=.52;wire(split,alt,0,2)
grad=w('MixRGB');grad.inputs[1].default_value=(1.02,1.12,1.25,1);grad.inputs[2].default_value=(.17,.36,.7,1);wire(alt,grad)
cloud=w('TexNoise');cloud.inputs['Scale'].default_value=10;cloud.inputs['Detail'].default_value=7;wire(direction,cloud)
amount=w('MapRange');amount.inputs[1].default_value=.475;amount.inputs[2].default_value=.571;wire(cloud,amount)
sky=w('MixRGB');wire(amount,sky);wire(grad,sky,1);sky.inputs[2].default_value=(1.74,1.72,1.67,1);wire(sky,bg)

@lru_cache(None)
def model(rom,mode,chief,detail,phase,style):
 global identity,red,blue,skin
 identity=style;red=hues[style];blue=tints[style];skin=tones[style]
 t=phase*tau/(56 if detail else 24)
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
def elevation(x,y,hill):
 base=.157*sin(1.47*x+.48*y)+.132*sin(1.34*y-.55*x)+.038*sin(3.2*x-1.7*y)
 return base+.026*noise(V((x*3,y*3,3)))+(.312*x+.07*y+.19*sin(.8*x+.5*y) if hill else .036*y+.085*sin(x*.71))
def escarpment():
 start()
 for i in range(341):
  x=i*.15-24
  for j in range(113):
   h=j*.114
   n=fractal(V((x*.38,h*.93,3)),.72,2.06,5)
   grain=noise(V((x*3.4,h*.65,4)))
   bed=sin(h*6.4+sin(.92*x)*.62+n*.45)
   crack=(.5+.5*bed)**9
   y=10.3+.32*h+.33*sin(x)+n*.42+grain*.33+.41*crack
   z=elevation(x,10,True)+h-1+sin(x*.29)*h*.11
   verts.append((x,y,z))
   colors.extend(colour(0x817870,max(.28,.92+.15*grain+.29*n-.45*crack)))
   if i and j:
    k=len(verts)-1;tris.extend([(k-114,k-1,k),(k-114,k,k-113)])
 place(finish('Bedded shale',False))
@lru_cache(None)
def landscape(overview,hill=False):

 from mathutils.noise import fractal,noise
 rng=random.Random(988);rand=rng.uniform
 start()
 def field(x,y):
  r=hypot(x,y)
  a=fractal(V((x*.047,y*.044,1.38)),.78,2.1,5)
  b=noise(V((x*.32,y*.32,.8)))
  w=min(1,max(0,(r-25)/24))
  h=(7.1+8*a+1.9*b+2*sin(x*.18+y*.15))*w
  if overview:
   d=hypot(x/1.33,y)+a*.86+b*.4
   h+=5.07*min(1,max(0,(8.44-d)/2.44))+(a*.47+b*.34)*max(0,1-abs(d-8)/2.2)
  else:h+=elevation(x,y,hill)+min(1,max(0,(r-11)/7))*(1.4*a+.29*b)
  return h,a,b
 def axis(i):
  return .119*i if abs(i)<=96 else copysign(11.424+.27*(abs(i)-96)+.012*(abs(i)-96)**2,i)
 n=290 if overview else 272
 for j in range(n+1):
  for i in range(n+1):
   x=axis(i-n//2);y=axis(j-n//2)
   z,a,b=field(x,y);v=len(verts);verts.append((x,y,z))
   steep=False
   if i and j:
    o=v-n-1
    tris.extend([(o-1,o,v),(o-1,v,v-1)])
    steep=abs(z-verts[o][2])>.54*(y-verts[o][1]) or abs(z-verts[v-1][2])>.54*(x-verts[v-1][0])
   rgb=(0x877e6e if steep else (0x576036 if b*.44+a>.18 else 0x818040 if a>-.19 else 0x9b884f)) if overview or hypot(x,y)>10 else (0x887656 if b>.09 else 0x605740 if a<-.09 else 0x786048)
   colors.extend(colour(rgb,rand(.87,1.12)*(1+.27*b+.09*a)))
 for i in range(1650 if overview else 530):
  a=rand(0,tau);r=rand(25.8,50) if overview else rand(18,31)
  x,y=r*cos(a),r*sin(a);h,m,b=field(x,y)
  if b+m<-.09:continue
  p=V((x,y,h-.21));size=rand(.4,1.32) if overview else rand(1.5,3.2)
  tube(p,p+Z*size,.071*size,0x47321d,.036,5)
  for j in range(4):
   q=p+V((sin(j*2.2)*.18,cos(j*2.2)*.18,.67+.13*j))*size
   egg(q,size*.34,size*.32,size*.31,rng.choice([0x3b5127,0x52602a,0x32441b,0x696530]),6)
 if not overview:
  for i in range(14500):
   x,y=rand(-14,14),rand(-8,12);p=V((x,y,field(x,y)[0]))
   if i%4==0:
    w=.022+rand(0,1)**4*(.20 if hill else .109);base=len(verts)
    egg(p,w,w*rand(.46,.96),w*rand(.46,.94),rng.choice((0x726355,0x817669,0x978e81,0x5b5245)),6)
    for k in range(base,len(verts)):verts[k]=p+(verts[k]-p)*rand(.72,1.23)
   else:
    for j in range(5):
     d=V((rand(-.05,.05),rand(-.03,.03),rand(.085,.31)))
     tube(p,p+d,.006,rng.choice((0x837332,0xad9652,0xb1a551,0x535124)),0,3)
 return finish('Alesia highlands',True)
def basic():place(landscape(False))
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
 place(landscape(True));place(cliffs());start();rng=random.Random(8)
 for i in range(-5,6):
  for j in range(-4,5):
   x=i*1.19+rng.uniform(-.09,.09);y=j*1.06+rng.uniform(-.09,.09)
   if hypot(x/1.33,y)>5.33 or i==1 or j==-1:continue
   p=V((x,y,5));a=rng.uniform(-.36,.36);h=rng.uniform(.56,.91)
   ax=V((cos(a),sin(a),0));ay=V((-sin(a),cos(a),0))
   def rect(w,b,z):
    return [p+ax*(w*m)+ay*(b*l)+Z*z for m,l in [(1,1),(-1,1),(-1,-1),(1,-1)]]
   rings([rect(.45,.33,0),rect(.45,.33,h)],rng.choice([0xb59a75,0xb09872,0xd3b283]))
   rings([rect(.52,.43,h-.04),rect(.52,0,h+.34)],rng.choice([0x754336,0x714e37,0x5e4833,0x91623c]))
   for k in (-1,1):
    tube(p+ay*.332*k,p+ay*.332*k+Z*.39,.105,0x372014,n=4)
    tube(p+ax*.45*k+Z*.29,p+ax*.45*k+Z*.49,.077,0x382418,n=4)
 for i in range(240):
  a=i*tau/240;p=V((7.2*cos(a),5.38*sin(a),4.67));tube(p,p+Z*.94,.115,hide,.082,5)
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
# Persistent identity per slot, independent of the walk cycle.
tints=(0x1d4753,0x803930,0x314665,0x365642,0x9c7029,0x5a3930,0x4e3450,0x857555)
hues=(0x7e221a,0x5d1515,0x813729,0x76221b,0x95261c,0x551916,0x8d3522,0x732015)
tones=(0x975437,0xc38b67,0xca8864,0xb67450,0xbd8059,0xac6541,0xd09a78,0xb47452)
def block(x,y,z,a,b,h,c):
 def layer(q):return [(x+i*a,y+j*b,q) for i,j in ((-1,-1),(1,-1),(1,1),(-1,1))]
 k=len(verts);rings([layer(z),layer(z+h)],c)
 tris.extend([(k+4,k+5,k+6),(k+4,k+6,k+7),(k+2,k+1,k),(k+3,k+2,k)])
def town(roof):
 start();rng=random.Random(81);r=rng.uniform
 for side in (-1,1):
  for i in range(12):
   y=4.5*i-1
   x=side*(4.25 if roof else 5.35+r(-.36,.54))
   h=2.74 if i==0 and roof else r(2.6,5.35)
   c=rng.choice((0xc29f73,0xb59371,0xd0b791,0x947555))
   block(x,y,-.6,2.15,2.12,h+.6,c)
   block(x,y,h-.1,2.26,2.19,.1,0x674029)
   for j in (-1,1):
    block(x+j*2.08,y,h,.1,2.12,.46,c)
    block(x,y+j*2.07,h,2.11,.11,.49,c)
   for j in (-1,0,1):
    xx=x-side*2.17
    block(xx,y+j*1.28,.08 if not j else 1.06,.045,.42 if not j else .29,1.86 if not j else .66,0x30231c)
    block(xx,y+j*1.28,1.89,.105,.53,.11,0x624129)
   if h>3.9:
    for j in (-1,1):
     block(xx,y+j,2.84,.06,.37,.78,0x30231c)
     block(xx,y+j,2.72,.44,.61,.14,hide)
   for j in (-1,1):block(xx,y+j*1.98,-.32,.075,.074,h+.29,0x674433)
 if roof:
  for j in range(7):block(0,-.71+j*.24,3.185,2.65,.112,.146,rng.choice((0x906540,0x805a3a,0x634328)))
  for j in (-1,1):
   for i in range(12):
    block(j*(2.32+i*.31),0,3.08-i*.037,.17,.75,.21,hide)
 else:
  for side in (-1,1):
   for i in range(10):
    x=side*r(2.03,2.74);y=i*3.1+r(0,.6)
    block(x,y,elevation(x,y,False)-.13,.29,.35,.69,hide)
    for z in (.08,.49):block(x,y,elevation(x,y,False)+z,.32,.38,.05,iron)
 place(finish('Oppidum passage',False))
def houses():
 start();rng=random.Random(38)
 for row in range(9):
  for col in range(15):
   if col in (3,7,11):continue
   x=(col-7)*2.05;y=8.6+row*1.76;z=elevation(x,y,False)-.15
   h=rng.uniform(.75,1.17)
   block(x,y,z,.75,.56,h,rng.choice((0xc3aa82,0x86634b,0xa58262)))
   block(x,y-.58,z,.17,.03,.63,dark)
   rings([[(x+i*.89,y+j*w,z+h+dz) for i,j in ((-1,-1),(1,-1),(1,1),(-1,1))] for w,dz in ((.71,-.07),(.006,.55))],rng.choice((0x69402d,0x71523a,0x886445)))
 place(finish('Camp houses',False))
@lru_cache(None)
def levy(roman,style,step,attack):
 start();t=step*tau/16;v=sin(t);c=hues[style] if roman else tints[style];f=tones[style]
 hip=Z*(.91+.065*abs(v));p=hip+X*.095+Z*.39
 for j in (-1,1):
  a=hip+Y*.12*j;k=a-Z*.425+X*(.12+.16*j*v);foot=V((j*.32*v,.134*j,.057+.18*max(0,j*cos(t))))
  tube(a,k,.105,c,.074,4);tube(k,foot,.075,hide,.043,4)
 lathe(hip,[(-.23,.215,.255),(.05,.17,.19),(.42,.204,.26),(.55,.105,.145)],0x4c4c49 if roman else c,6)
 h=p+Z*.31
 lathe(h,[(-.164,.071,.061),(.015,.122,.111),(.11,.106,.106)],f,6)
 lathe(h,[(.039,.15,.15),(.12,.142,.13),(.191,.031,.035)],iron if roman else (0x593822,0x996231,0x412c23)[style%3],7)
 a=p-Y*.23;b=a+X*.26+Z*(v*.19-.09)
 tube(a,b,.074,f,.058,5)
 d=X*(.75+.23*v)+Z*(.43-.6*v) if attack else Z+X*(.11+.19*v)
 tube(b-d*.33,b+d*(.8 if attack else 1.7),.021,0xc7bab0 if attack else hide,n=4)
 a=p+X*.27+Y*.18-Z*(.15+.08*v)
 tube(a,a+X*.058,.405,c,n=9);tube(a+X*.058,a+X*.11,.083,gold,n=6)
 for j in (-1,1):tube(a+X*.06,a+X*.06+(Z+Y*((style%4)-2)*.32)*.337*j,.031,0xe0b865,.008,4)
 return finish('Reserve')

def frame(f,preview=False):
 t=f/int(os.getenv('ALESIA_FPS','24'));idx=next(i for i,b in enumerate(cuts[1:]) if t<b);u=(t-cuts[idx])/(cuts[idx+1]-cuts[idx]);q=tau*t
 global last,agents
 if last!=idx:
  for ob in list(s.objects):
   if ob.type=='MESH':bpy.data.objects.remove(ob,do_unlink=True)
  last=idx;agents=[]
  model.cache_clear()
  for mesh in list(bpy.data.meshes):
   if mesh.users==0 and mesh.name.split('.')[0] in ('Legion','Gaul','Equus','Volley'):bpy.data.meshes.remove(mesh)
  if idx in [2,3,4,15]:mapset()
  else:
   place(landscape(False,idx==7))
   if idx==7:escarpment()
   if idx not in (5,6,7,8,9,11,12,13):forts()
   if idx in (8,9):town(idx==8)
   if idx==5:houses()
   start()
   for a in (() if idx in (8,9) else (-8,-4,2,7)):standard(V((a,4,0)),a<0)
   place(finish('Standards'))
 rng=random.Random(736);rand=rng.uniform
 slot=0
 queue=[]
 def actor(x,y,angle,roman,mode,phase,chief=False,detail=False,size=1,base=None):
  z=elevation(x,y,idx==7)-.014 if base is None else base
  queue.append((x,y,angle,roman,mode,phase,chief,detail,size,z))
 def look(p,target,lens=44):
  cam.location=p;cam.rotation_euler=(V(target)-V(p)).to_track_quat('-Z','Y').to_euler();cam.data.lens=lens
 mist.inputs[2].default_value=61;mist.inputs[1].default_value=6.5
 def ranks(roman,run=False):
  for i in range(48):
   x=i%12*1.26-7.2+rand(-.14,.14);y=2.44+1.03*(i//12)
   actor(x+(u*5-2 if run else 0),y,0 if run else -pi*.48,roman,'run' if run else 'idle',rand(0,6)+q*(1.55 if run else .29),False,False,rand(.907,1.079))
 if idx in (0,1,10):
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
 elif idx in (8,9):pass
 elif idx in (2,3,4,15):
  mist.inputs[2].default_value=430;mist.inputs[1].default_value=18
  a=.46*t*.3
  rad,h,l={2:(25-7*u,13,41),3:(24,28+13*u,40),4:(28,62,34),15:(24+9*u,17+12*u,36)}[idx]
  if idx==2:
   a=-1.28+u*.43
   look((cos(a)*16,sin(a)*13,2.55+u*4.15),(cos(a+.54)*8,sin(a+.54)*5,4.12),28)
  else:look((cos(a)*rad,sin(a)*rad,h),(0,0,3),l)
 elif idx in (5,7,14):
  rom=idx==7;ranks(rom,True)
  for j in range(9):
   actor(j*1.67-6+u*6,.1,0,rom,'run',j+q*1.53,j==2,True)
  if idx==5:look((4+u*2,-6,1.24),(u*5,1,1.02),40)
  if idx==7:
   for j in range(44):
    actor(7+(j%11)*1.41+6*u,.38+j//11*1.82,0,True,'run',j*.84+q*1.51,False,False)
   x=u*5-4.3
   look((x,-3.62,elevation(x,-3.62,True)+.83),(x+4.8,1.45,elevation(x+4.8,1.45,True)+1.41),29)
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
  if idx==6:look((.29-u*.79,-2.23,1.66+.08*u),(-.92,0,1.46),67)
  else:look((.42+u*1.22,-5.39,1.08+u),(.16,0,.96),48)
 # Assemble the visible formations before resolving detail from the actual camera.
 if idx in (8,9):
  for row in range(14):
   for j in (-1,1):
    for line in range(3):
     x=j*(.73+line*.79+.12*sin(q*.38+row));y=1.97+row*1.32+rand(-.17,.17)
     actor(x,y,pi if j==1 else 0,j<0,'fight',row*2.4+j*1.35+q*(.62+.021*line),False,False,.94)
  if idx==8:
   for j in (-1,1):
    for k in range(3):
     actor(2.8*j,k*.95-1.2,pi if j==1 else 0,j<0,'fight',q*.79+k*1.1,False,False,1,3.22)
   for j in (-1,1):
    x=j*(.791+.056*sin(q*.81))+.115*sin(q*.68)
    actor(x,.013*j,pi if j==1 else 0,j<0,'fight',q*.81+(pi*.82 if j==1 else 0),False,True,1,3.33)
   look((.92-u*1.64,-6.65+u*1.45,6.4-.94*u),(0,.13,4.18),38)
  else:
   for j in (-1,1):
    actor(j*(.78+.121*sin(q*.85)),0,pi if j==1 else 0,j<0,'fight',q*.86+j*1.46,False,True)
   look((1.36-2.4*u,-5.46+1.96*u,1.12+.33*u),(0,1.1,1.32),34)
 if idx in (0,1,10):
  for j in range(16):
   for k in (-1,1):
    for row in range(7):
     actor(k*(1.77+.99*j),.39+.83*row+rand(-.15,.15),pi if k>0 else 0,k<0,'fight',q*.65+rand(0,tau),False,False,.94)
 if idx in (5,7,14,6,16,12,13):
  roman=idx not in (5,14)
  for row in range(1 if idx==5 else 13 if idx!=7 else 4):
   for col in range(33):
    x=(col-16)*1.17+(5*u if idx not in (6,16) else 0)
    y=(7.02 if idx not in (12,13) else 9.3)+row*.93+rand(-.07,.07)
    actor(x,y,-pi/2 if idx in (6,16) else 0,roman,'idle' if idx in (6,16) else 'run',q*(.23 if idx in (6,16) else 1.56)+row*.38+rand(-.2,.2),False,False,rand(.89,1.045))
 if idx==7:
  for row in range(6):
   for col in range(32):
    x=2.5+col*.99+u*5.3;y=-.8-row*.94
    actor(x,y,0,True,'run',q*1.55+rand(-.32,.32)+row*.13,False,False,.96)
 if idx==5:
  look((-10+5*u,-11+5*u,13-5*u),(2+u*3,8.2,1.12),29)
  for col in (3,7,11):
   for row in range(27):
    for lane in (-1,1):
     actor((col-7)*2.05+.396*lane,8+row*.62-u*2,-pi/2,False,'run',q*1.4+rand(-.15,.15),False,False,.77)
 if idx in (2,3,4,15):
  for i in range(610):
   a=i*tau/610+t*.022;r0=16.3+(i%4)*1.1
   actor(1.1*r0*cos(a),.89*r0*sin(a),a+pi/2,True,'run',q*1.4+i*.65,False,False,.24,0)
 # Screen-space budget: nearest tones have scanned skin, medium figures get
 # separate facial geometry, distant figures share low-poly silhouette meshes.
 scores=[]
 for i,(x,y,angle,roman,mode,phase,chief,detail,size,z) in enumerate(queue):
  rel=V((x,y,z+1.5*size))-cam.location
  depth=-(cam.rotation_euler.to_matrix().transposed()@rel).z
  scores.append((rel.length/size+(0 if depth>0 else 500),i))
 near={i for d,i in sorted(scores)[:4] if d<6.2}
 mid={i for d,i in sorted(scores)[:22] if d<10.5}
 for i,(x,y,angle,roman,mode,phase,chief,detail,size,z) in enumerate(queue):
  style=(i*17+i//3+idx)%8
  close=detail or (i in near and mode!="ride")
  if mode=='ride' or i in mid or close or chief:
   steps=56 if close else 24
   m=model(roman,mode,chief,close,round(phase*steps/tau)%steps,style%3)
  else:
   m=levy(roman,style,round(phase*16/tau)%16,mode=='fight')
  for mesh in (m if isinstance(m,list) else [m]):
   if slot==len(agents):agents.append(place(mesh))
   ob=agents[slot];slot+=1
   if ob.data!=mesh:ob.data=mesh
   ob.location=(x,y,z);ob.rotation_euler.z=angle;ob.scale=(size,)*3
 if idx in (0,1,7,10,13,14):
  if len(agents)==slot:
   start();tube(-X*.76,O,.009,0x37241b,n=4);tube(-X*.06,X*.065,.024,iron,0,n=4);arrow=finish("Volley")
   for j in range(560):agents.append(place(arrow))
  for j,ob in enumerate(agents[slot:]):
   v=(t*(.39+.08*(j%4))+rand(0,1))%1
   x=v*36-18;y=rand(.4,18);z=rand(1.4,6.8)+v*3.5-6*v*v
   ob.location=(x,y,z+(.31*x if idx==7 else 0));ob.rotation_euler.y=atan2(12*v-3.5,36)
 if f%24==0 or preview:print('Crowd',idx,f,len(queue),len(near),len(mid))
 frame_quality(idx)
 import json
 from bpy_extras.object_utils import world_to_camera_view
 bpy.context.view_layer.update()
 emit=[]
 for sx,sy,sz in ([(-5,1,5),(2,3,5),(5,2,5),(-6,-3,5)] if idx in (2,3,4,15) else [(-11,9,0),(-7,7,0),(-2.7,8,0),(3.3,7.6,0),(7.6,7,0),(11,11,0),(1,14,0),(-5,18,0)]):
  if idx in (7,8,9):continue
  origin=V((sx,sy,sz))
  a=world_to_camera_view(s,cam,origin);b=world_to_camera_view(s,cam,origin+Z*6+X*1.74)
  if min(a.z,b.z)>1:emit.append([a.x,1-a.y,b.x,1-b.y])
 with open(('preview' if preview else 'frames/')+'%04d.json'%f,'w') as fh:json.dump(emit,fh)

 r.filepath=os.path.abspath(('p' if preview else 'frames/f')+'%04d.png'%f)
 bpy.ops.render.render(write_still=True)
 if not preview:
  open(r.filepath+'.done','w').close()
  if os.getenv('ALESIA_PIPE'):
   while len(os.listdir('frames'))>210:time.sleep(.3)
cuts=[0,2.8,5.6,9.8,14.8,18.3,23,26.7,30,33.3,36,39.5,43,46.7,50.3,53.4,56.2,60]
last=-1
args=sys.argv[sys.argv.index('--')+1:]
if args[0]=='preview':
 for f in [750,824,480,590]:frame(f,True)
elif args[0]=='test':
 for a,b in zip(cuts,cuts[1:]):frame(int((a+b)*12),True)
else:
 for f in ([i for a in map(int,args[1:]) for i in range(a,a+48)] if args[0]=="chunks" else range(*map(int,args))):
  if not os.path.exists('frames/f%04d.png.done'%f):frame(f)

