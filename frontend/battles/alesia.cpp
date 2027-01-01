// NurAuto miniature theatre. Right-handed world, Y up. Metres are illustrative.
#include <cmath>
#include <cstdio>
#include <algorithm>
#include <cstdlib>
using namespace std;
constexpr int W=1280,H=720;
struct V{
 float x,y,z;
 V operator+(V b)const{return{x+b.x,y+b.y,z+b.z};}
 V operator-(V b)const{return{x-b.x,y-b.y,z-b.z};}
 V operator*(float b)const{return{x*b,y*b,z*b};}
};
float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
V cross(V a,V b){return {a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
V unit(V a){return a*(1/sqrtf(.0000001f+dot(a,a)));}
float sat(float a){return clamp(a,0.f,1.f);}
float unitNoise(unsigned n){n=(n^61)^(n>>16);n*=9;n^=n>>4;n*=0x27d4eb2d;n^=n>>15;return (n&65535)/65535.f;}
V mix(V a,V b,float t){return a+(b-a)*sat(t);}
V col(int c){return {float(c>>16),float(c>>8&255),float(c&255)};}
V up={0,1,0},X={1,0,0},Z={0,0,1},eye,R,U,F,haze,sun;
unsigned char pic[H*W*3],titles[12][118][1100];
float depth[W*H],T,u,focal;
int s;
struct P{float x,y,z;};
P proj(V a){V v=a-eye;float z=dot(F,v);float k=focal/max(.05f,z);return {640+k*dot(R,v),336-k*dot(U,v),1/max(.01f,z)};}
void pixel(int i,V c){auto p=pic+i*3;p[0]=clamp(c.x,0.f,255.f);p[1]=clamp(c.y,0.f,255.f);p[2]=clamp(c.z,0.f,255.f);}
void tri(P a,P b,P c,V color){
 if(max({a.z,b.z,c.z})>4)return;
 int l=max(0,(int)ceilf(min({a.x,b.x,c.x}))),r=min(W-1,(int)max({a.x,b.x,c.x}));
 int d=max(0,(int)ceilf(min({a.y,b.y,c.y}))),e=min(H-1,(int)max({a.y,b.y,c.y}));
 if(l>r||d>e)return;
 float x=b.x-a.x,y=b.y-a.y,v=c.x-a.x,w=c.y-a.y,D=x*w-y*v;
 if(fabsf(D)<.01f)return;
 x/=D;y/=D;v/=D;w/=D;
 color=mix(color,haze,1-expf(-.005f/max(.0001f,(a.z+b.z+c.z)/3)));
 for(int j=d;j<=e;j++){
 float m=(l-a.x)*w-(j-a.y)*v,n=(j-a.y)*x-(l-a.x)*y;
 for(int i=j*W+l;i<=j*W+r;i++,m+=w,n-=y){
 if(m<-.00001f||n<-.00001f||m+n>1.00001f)continue;
 float z=a.z+m*(b.z-a.z)+n*(c.z-a.z);
 if(z>depth[i]){depth[i]=z;pixel(i,color);}
 }}
}
void face(V a,V b,V c,V d,V color){
 V n=unit(cross(b-a,c-a));if(n.y<0)n=n*(-1);
 float bright=.56f+.53f*max(0.f,dot(n,sun))+.09f*n.y;
 P A=proj(a),B=proj(b),C=proj(c),D=proj(d);tri(A,B,C,color*bright);tri(A,C,D,color*bright);
}
void box(V o,V a,V b,V c,V k){
 V p=o-a-b-c,q=o+a-b-c,r=o+a-b+c,t=o-a-b+c,h=b*2;
 face(p+h,t+h,r+h,q+h,k);face(p,q,q+h,p+h,k);face(q,r,r+h,q+h,k);face(r,t,t+h,r+h,k);face(t,p,p+h,t+h,k);
}
void cube(V o,float a,float b,float c,int k){box(o,X*a,up*b,Z*c,col(k));}
void rod(V a,V b,float w,int c){
 V n=unit(b-a),m=unit(cross(n,fabsf(n.y)>.95?Z:up));box((a+b)*.5,m*w,(b-a)*.5,cross(n,m)*w,col(c));
}
float ground(float x,float z){
 float r=sqrtf(x*x+z*z);
 return 11*sat((30-r)*.105f)+.33f*sinf(.19*x)*cosf(.15*z)+sat((r-55)/55)*(8+6*sinf(.09*x+.03*z)+5*cosf(.087*z))+max(0.f,r-122)*(.16f+.068f*cosf(x*.08f+z*.059f));
}
V g(float x,float z){return{x,ground(x,z),z};}
V radial(float a){return {sinf(a),0,cosf(a)};}
void flag(V a,float size,int k){
 rod(a,a+up*size,.042*size/3,0x493021);
 for(int i=0;i<9;i++){
 auto wave=[&](int j){float q=j/9.f;return a+(X*(q*.55)+Z*(q*.10*sinf(q*8-T*5+a.x))+up*(1-.065f*q))*size;};
 V p=wave(i),b=wave(i+1),h=up*(size*.30f);
 face(p,b,b-h,p-h,col(k));face(p-h*.82f,b-h*.82f,b-h*.9f,p-h*.9f,col(0xffcd61));
 }}
void terrain(){
 for(int j=-210;j<210;j+=3)for(int i=-210;i<210;i+=3){
 auto point=[](int x,int z){int n=(x+250)*700+z;return g(x+unitNoise(n)-.5f,z+unitNoise(n+7)-.5f);};
 V a=point(i,j),b=point(i+3,j),c=point(i+3,j+3),d=point(i,j+3);
 if(dot(a-eye,F)<-5)continue;
 if(fabsf(dot(a-eye,R))>dot(a-eye,F)*.83f+9)continue;float h=unitNoise((i+215)*456+j);
 V k=mix(col(0x686638),col(0xc5a461),.5f+.28f*sinf(i*.16f+j*.086f)+h*.29f);
 if(a.y>1&&a.y<10&&i*i+j*j<950)k=col(0x92816a)*(.76f+.3f*h);
 face(a,d,c,c,k);face(a,c,b,b,k*(.91f+h*.13f));
 if(i*i+j*j>9900&&h>.68&&i*i+j*j<24000){
 float w=.75f+unitNoise(i+300*j)*1.65f;
 V p=a+up*(w*2.4f);
 for(int t=0;t<5;t++)face(a+radial(t*1.25664)*w,a+radial((t+1)*1.25664)*w,p,p,col(0x334837)*(.8f+h*.4f));}
 }
 for(int i=0;i<110;i++){
 V v=radial(i*2.4f)*(sqrtf(i)*1.55f);v=g(v.x,v.z);
 float h=.7f+unitNoise(i)*1.6f;
 cube(v+up*(h*.5),.95,h*.5,1.2,0xe3c193);
 box(v+up*h,X*1.13,up*.18,Z*1.42,col(0x994429));
 }
 flag(g(0,0),8,0x126b76);
}
void wall(float radius,int count,float progress){
 for(int i=0;i<count*progress;i++){
 float a=i*6.283185f/count;V f=radial(a),x=cross(up,f),p=f*radius;p=g(p.x,p.z);
 float width=3.18f*radius/count;
 box(p+up*.97,x*width,up*1.45,f*.25,col(i%2?0x925833:0x7e4a2c));
 for(int j=-1;j<2;j++)box(p+x*(j*width*.68)+up*1.39,x*(width*.28),up*(1.27f+.15f*unitNoise(i+j)),f*.31,col(0xac7446));
 if(i%12==0){
 for(int j:{-1,1})for(int k:{-1,1})box(p+x*(1.17*j)+f*(1.17*k)+up*2.5,x*.15,up*2.8,f*.15,col(0x593420));
 for(float y:{3.7f,4.6f,5.05f})box(p+up*y,x*1.6,up*.19,f*1.6,col(0x965833));
 flag(p+up*5,3.1,0xd11e19);
 }
 if(s==2||s==3)box(p+up*3.1,x*width,up*.085,f*.15,{390,277,85});
 }}
void man(V p,float angle,int id,bool rome,bool horse=false,float speed=1){
 V f=radial(angle),x=cross(up,f);
 float dist=dot(p-eye,F);if(dist<2.0f||fabsf(dot(p-eye,R))>dist*.91f+3)return;
 float phase=unitNoise(id)*6.28f+T*speed*9,leg=sinf(phase)*.32f*speed;
 V red=col(rome?0xcd2217:0x187080)*(.8f+unitNoise(id+33)*.43f);
 V metal=col(rome?0xe7b361:0xb7c4bf);
 face(p-x*.32,p+x*.32,p+x*.24+X*.83-Z*.45,p-x*.24+X*.83-Z*.45,col(0x443023));
 if(horse){
 V b=p+up*(1.12+.08f*sinf(phase));V k=col(id%3?0x673821:0xceb696);
 box(b,x*.31,up*.35,f*.84,k);box(b+f*.78+up*.38,x*.21,up*.48,f*.24,k);
 box(b+f*1.04+up*.75,x*.19,up*.22,f*.42,k);
 for(int j:{-1,1})for(int l:{-1,1}){
 V a=b+x*(j*.21f)+f*(l*.56f);rod(a,a-up*1.05f+f*(leg*j*l),.085,0x45291e);}
 p=p+up*.86;}
 V b=p+up*(1.01f+.06f*fabsf(leg)*3);
 if(dist<54){
 for(int j:{-1,1}){
 V a=b+x*(j*.125);rod(a,a-up*.95f+f*(horse?.13f:j*leg),.086,0x40291f);}
 box(b-up*.23,x*.26,up*.16,f*.19,red);
 box(b+up*.47,x*.156,up*.17,f*.15,col(0xd89360));}
 box(b+up*.14,x*.245,up*.26,f*.16,col(rome?0x575151:0x504132));
 box(b+up*.65,x*.189,up*.117,f*.186,metal);
 if(rome&&dist<40)box(b+up*.81,x*.045,up*.09,f*.21,red);
 V shield=b+x*.18+f*.30;
 box(shield,x*.33,up*.51,f*.056,red);
 if(dist<65){
 box(shield+f*.069,x*.033,up*.456,f*.014,metal);
 box(shield+f*.075,x*.275,up*.029,f*.02,metal);
 box(shield+f*.093,x*.081,up*.086,f*.036,metal);}
 V arm=b-x*.33;
 rod(arm-up*.59,arm+up*(1.71f+leg)+f*(.28f+leg+(s==9?1.4f:0)),.023,0x3d2918);
 if(id%49==0)flag(b,2.76,rome?0xdc1713:0x166f7b);
}
void action(){
 for(int i=0;i<480;i++){
 int j=i%48,l=i/48;float a=(j-24)*.023f+((s==7)?u*.3f:0);
 float r=42+l*.99f+(s==7?u*3:0);V p=radial(a)*r;
 man(g(p.x,p.z),a,i,true,false,s==7?1:.08);
 }
 if(s==0||s>=4&&s<=10){
 for(int i=0;i<840;i++){
 float a=(i%60-30)*.015f+.004f*unitNoise(i),r=58+i/60*1.25f+unitNoise(i);
 if(s==4)r+=16-14*u;if(s==0||s==6)r+=6*(1-u);
 if(s==10)r+=u*(9+unitNoise(i)*8);
 V p=radial(a)*r;
 man(g(p.x,p.z),a+(s==10?0:3.14159f),i+500,false,false,s==5?.16:1);
 }}
 if(s==8||s==9||s==10)for(int i=0;i<108;i++){
 float a=(s==8?-1.1f:-.48f)+u*.63f-(i/6)*.037f+(s==10?.6f:0);
 V p=radial(a)*(79+i%6*1.64f-(s==9?4*u:0));man(g(p.x,p.z),a+1.61,i+13,true,true,1.21);
 }
 if(s==0||s==6||s==7||s==9){
 for(int i=0;i<360;i++){
 float t=fmodf(unitNoise(i)+T*.68f,1.f),x=(unitNoise(i+40)-.5f)*65;
 V a={x,2+34*t*(1-t),49+28*t};rod(a,a+V{0,1.3f-2.6f*t,1},.029,0x251818);
 }}
}
void camera(){
 switch(s){
 case 0:eye={-13+18*u,14+7*u,77};F={0,3,53};break;
 case 1:eye=radial(-.72+u*.58)*(82-20*u)+up*32;F={0,8,0};break;
 case 2:eye={-12+u*30,88,57-16*u};F={0,0,0};break;
 case 3:eye={18+u*25,123,35};F={0,0,0};break;
 case 4:eye={-22+u*15,9,53};F={0,5,74};break;
 case 5:eye={-28+u*20,17,38};F={14,2,52};break;
 case 6:eye={-11+u*13,6.8f+u,64};F={5,3,54};break;
 case 7:eye={11,3.5f,54};F={-10+u*10,1,46};break;
 case 8:eye={-94+15*u,49,112};F={-54+30*u,0,55};break;
 case 9:eye={-32+46*u,15,96};F={-21+41*u,4,73};break;
 case 10:eye={38,36+u*11,96};F={-4,2,58};break;
 default:eye=radial(.26f+u*.44f)*(50+64*u)+up*(22+31*u);F={0,8,0};
 }
 F=unit(F-eye);R=unit(cross(F,up));U=cross(R,F);focal=817;
 sun=unit({-.72f,.68f,.42f});haze=col(s>=9?0xffc483:0xf1d7ad);
}
void render(int frame){
 T=frame/24.f;s=frame/120;u=frame%120/120.f;camera();
 fill(depth,depth+W*H,0.f);
 for(int y=0;y<H;y++){
 V sky=mix(col(0x466580),haze,(y+65)/351.f);
 for(int x=0;x<W;x++)pixel(y*W+x,sky);}
 terrain();wall(38,108,s==2?.18f+.82f*sat(u*1.3f):1);
 if(s!=1&&s!=2)wall(56,156,s==3?.08f+.92f*sat(u*1.24f):1);
 if(s!=1&&s!=2&&s!=3)action();
 float fade=sat(T*3)*sat((60-T)*1.55f);
 for(int y=0;y<H;y++)for(int x=0;x<W;x++){
 int i=y*W+x;auto p=pic+3*i;
 float dx=(x-640)*.001f,dy=(y-360)*.0017f;
 float k=(1-.48f*(dx*dx+dy*dy))*(1-.84f*sat((y-438)/192.f));
 V c={p[0]*k+5,p[1]*k+7,p[2]*k+10};
 if(y>=548&&y<666&&x>=78&&x<1178)c=mix(c,col(y<581?0xffc671:0xfff5df),titles[s][y-548][x-78]/255.f*sat((1-u)*14)*sat(u*14));
 if(x>=56&&x<60&&y>=551&&y<632)c=col(0xfabb58);
 if(y>=680&&y<683&&x>=56&&x<1224)c=x<56+1168*T/60?col(0xfabb58):c*.48;
 pixel(i,c*fade);}
 fwrite(pic,1,sizeof(pic),stdout);
}
int main(int argc,char** argv){
 FILE *in=fopen("titles.raw","rb");if(!in||fread(titles,1,sizeof titles,in)!=sizeof titles)return 2;
 if(argc==2)render(atoi(argv[1]));else for(int i=0;i<1440;i++)render(i);
}
