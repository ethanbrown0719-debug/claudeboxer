// Shared GLSL: math, light rig, shadows, skin + surface shading
export const HEAD = /*glsl*/ `
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;
#define PI 3.14159265
#define sat(x) clamp(x,0.,1.)
float sq(float x){return x*x;}
float hash11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float hash12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 hash22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float hash13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
vec3 hash33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float vnoise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(hash13(i),hash13(i+vec3(1,0,0)),f.x),mix(hash13(i+vec3(0,1,0)),hash13(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash13(i+vec3(0,0,1)),hash13(i+vec3(1,0,1)),f.x),mix(hash13(i+vec3(0,1,1)),hash13(i+vec3(1,1,1)),f.x),f.y),f.z);}
float vnoise2(vec2 x){vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(hash12(i),hash12(i+vec2(1,0)),f.x),mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),f.x),f.y);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vnoise(p);p=p*2.03+17.1;a*=.5;}return s;}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
vec3 toLin(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));}
vec3 toSrgb(vec3 c){return mix(c*12.92,1.055*pow(max(c,vec3(1e-6)),vec3(1./2.4))-.055,step(.0031308,c));}
`;
// skinning with centers of rotation, expression morphs and rotating eyelids
export const SKIN_V = /*glsl*/ `
uniform vec4 uBone[96]; uniform float uScale;
vec4 qmulA(vec4 a,vec4 b,float w){return a+b*(w*(dot(a,b)<0.?-1.:1.));}
vec3 qrot(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
void skinCor(in vec3 p,in vec3 n,in vec3 t,out vec3 P,out vec3 N,out vec3 T){
  vec4 w=aSkw; ivec4 b=ivec4(aSki)*4;
  vec4 r0=uBone[b.x]*w.x+uBone[b.y]*w.y+uBone[b.z]*w.z+uBone[b.w]*w.w,r1=uBone[b.x+1]*w.x+uBone[b.y+1]*w.y+uBone[b.z+1]*w.z+uBone[b.w+1]*w.w,r2=uBone[b.x+2]*w.x+uBone[b.y+2]*w.y+uBone[b.z+2]*w.z+uBone[b.w+2]*w.w;
  vec4 q=uBone[b.x+3]*w.x;q=qmulA(q,uBone[b.y+3],w.y);q=qmulA(q,uBone[b.z+3],w.z);q=qmulA(q,uBone[b.w+3],w.w);q=normalize(q);
  vec4 h=vec4(p,1.),c=vec4(aCor.xyz,1.); vec3 lbs=vec3(dot(r0,h),dot(r1,h),dot(r2,h)),cr=vec3(dot(r0,c),dot(r1,c),dot(r2,c))+qrot(q,p-aCor.xyz)*uScale;
  P=mix(lbs,cr,aCor.w); N=qrot(q,n); T=qrot(q,t);
}
`;
export const LIGHT = /*glsl*/ `
uniform sampler2D tRig,tEnv,tFloorAO; uniform vec4 uRig;            // height, 1/size, texels per metre, gain
uniform sampler2DShadow tShA,tShB; uniform mat4 uShA,uShB; uniform vec4 uShP; // texel A, texel B, on/off
uniform vec3 uKeyD,uKeyC,uFilD,uFilC,uRimD,uRimC,uAmbT,uAmbB,uCanvasC; uniform float uEnvG;
float shadowTex(sampler2DShadow t,vec3 c,float tx){ // 9-tap bilinear tent = smooth 5x5
  if(c.x<0.||c.y<0.||c.x>1.||c.y>1.||c.z>1.)return 1.;
  float s=0.; vec2 d=vec2(tx*1.35); 
  s+=texture(t,c)*4.; s+=(texture(t,c+vec3(d.x,0,0))+texture(t,c-vec3(d.x,0,0))+texture(t,c+vec3(0,d.y,0))+texture(t,c-vec3(0,d.y,0)))*2.;
  s+=texture(t,c+vec3(d.x,d.y,0))+texture(t,c+vec3(-d.x,d.y,0))+texture(t,c+vec3(d.x,-d.y,0))+texture(t,c+vec3(-d.x,-d.y,0)); return s/16.;}
float shKey(vec3 P,vec3 N){ if(uShP.z<.5)return 1.; vec4 c=uShA*vec4(P+N*.006,1.); return shadowTex(tShA,c.xyz/c.w,uShP.x);}
float shFil(vec3 P,vec3 N){ if(uShP.z<.5)return 1.; vec4 c=uShB*vec4(P+N*.008,1.); return shadowTex(tShB,c.xyz/c.w,uShP.y);}
// radiance arriving from direction R at point P, blurred for roughness a (perceptual^2)
vec3 envMap(vec3 R,float a){ vec2 u=vec2(atan(R.x,R.z)/(2.*PI)+.5,acos(clamp(R.y,-1.,1.))/PI); return textureLod(tEnv,u,clamp(log2(max(a,.002)*512./PI*1.3),0.,7.)).rgb*uEnvG;}
vec3 rigRad(vec3 P,vec3 R,float a){
  vec3 e=envMap(R,a); float up=smoothstep(.03,.22,R.y);
  if(up>0.){ float t=(uRig.x-P.y)/max(R.y,.05); vec2 h=P.xz+R.xz*t; float foot=t*a*1.9/max(sqrt(R.y),.3); float ex=max(abs(h.x),abs(h.y)); e+=textureLod(tRig,h*uRig.y+.5,max(log2(foot*uRig.z+1e-4),0.)).rgb*uRig.w*up*smoothstep(5.2+foot*1.1,5.2-foot*.7,ex); }
  float dn=smoothstep(.0,-.25,R.y); if(dn>0.){ float t=P.y/max(-R.y,.05); vec2 h=P.xz+R.xz*t; float w=.12+t*a; float in_=smoothstep(3.7+w,3.7-w,max(abs(h.x),abs(h.y))); float ao=textureLod(tFloorAO,h/7.6+.5,clamp(a*6.,0.,5.)).r; e=mix(e,uCanvasC*(.25+.75*ao),dn*in_); }
  return e; }
float D_ggx(float nh,float a){float a2=a*a,d=(nh*a2-nh)*nh+1.;return a2/(PI*d*d+1e-7);}
float V_sm(float nl,float nv,float a){float a2=a*a;return .5/(nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2)+1e-5);}
vec3 F_s(vec3 f0,float u){return f0+(1.-f0)*pow(1.-u,5.);}
float F_s1(float f0,float u){return f0+(1.-f0)*pow(1.-u,5.);}
vec2 envBRDF(float nv,float r){vec4 c0=vec4(-1.,-.0275,-.572,.022),c1=vec4(1.,.0425,1.04,-.04),q=r*c0+c1;float a=min(q.x*q.x,exp2(-9.28*nv))*q.x+q.y;return vec2(-1.04,1.04)*a+q.zw;}
float specAO(float nv,float ao,float a){return sat(pow(nv+ao,exp2(-16.*a-1.))-1.+ao);}
vec3 floorBounce(vec3 P,vec3 N,float ao){ float e=smoothstep(4.6,2.6,max(abs(P.x),abs(P.z))); float f=textureLod(tFloorAO,P.xz/7.6+.5,3.5).r; float h=1./(1.+P.y*P.y*.16); return uCanvasC*(.5-.5*N.y)*ao*e*h*(.35+.65*f); }
float aaRough(vec3 n,float r){ vec3 x=dFdx(n),y=dFdy(n); float v=min(.55*(dot(x,x)+dot(y,y)),.22); return sqrt(sqrt(clamp(r*r*r*r+v,0.,1.))); }
float gSa=-1.,gSb=-1.; // shadow terms a surface has already worked out for itself
// generic dielectric/metal surface
struct Surf{vec3 P,N,Ng,V,alb,f0;float rough,ao,cloth;};
vec3 shadeStd(Surf s){
  s.rough=aaRough(s.N,s.rough); float nv=max(dot(s.N,s.V),.02),a=s.rough*s.rough; vec3 col=vec3(0);
  float sa=gSa<0.?shKey(s.P,s.Ng):gSa,sb=gSb<0.?shFil(s.P,s.Ng):gSb; vec3 L=uKeyD,H=normalize(L+s.V); float nl=sat(dot(s.N,L)),nh=sat(dot(s.N,H)),vh=sat(dot(s.V,H)); vec3 c=uKeyC*sa;
  col+=c*nl*(s.alb/PI*(1.-s.f0)+D_ggx(nh,max(a,.01))*V_sm(nl,nv,a)*F_s(s.f0,vh));
  L=uFilD;H=normalize(L+s.V);nl=sat(dot(s.N,L));nh=sat(dot(s.N,H));vh=sat(dot(s.V,H));c=uFilC*sb; col+=c*nl*(s.alb/PI*(1.-s.f0)+D_ggx(nh,max(a,.01))*V_sm(nl,nv,a)*F_s(s.f0,vh));
  L=uRimD;H=normalize(L+s.V);nl=sat(dot(s.N,L));nh=sat(dot(s.N,H));vh=sat(dot(s.V,H));c=uRimC*s.ao; col+=c*nl*(s.alb/PI*(1.-s.f0)+D_ggx(nh,max(a,.01))*V_sm(nl,nv,a)*F_s(s.f0,vh));
  float up=.5+.5*s.N.y; col+=s.alb/PI*(mix(uAmbB,uAmbT,up*up)*s.ao+floorBounce(s.P,s.N,s.ao));
  vec2 br=envBRDF(nv,s.rough); vec3 R=reflect(-s.V,s.N); col+=rigRad(s.P,R,a)*(s.f0*br.x+br.y)*specAO(nv,s.ao,a);
  if(s.cloth>0.){ float f=pow(1.-nv,3.); col+=s.alb/PI*f*s.cloth*(uKeyC*sa*sat(dot(s.N,uKeyD)*.5+.5)*.5+uAmbT*.6); }
  return col; }
`;
export const FOG = /*glsl*/ `
uniform vec4 uFog; uniform vec3 uFogC; // density, height falloff, start, max
vec3 haze(vec3 c,vec3 P,vec3 cam){ float d=max(length(P-cam)-uFog.z,0.); float f=min(1.-exp(-d*uFog.x),uFog.w); return mix(c,uFogC,f); }
`;
